/**
 * Deduplication and atomicity of notification outbox processing and of
 * administrator alerts. Each case runs on the in-memory stores and, when
 * NOTIFICATION_TEST_DATABASE_URL points at a loopback test database, on
 * PostgreSQL through a real pool, where the concurrent cases genuinely overlap
 * on separate connections.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, it } from "node:test";
import { Pool } from "pg";
import { createNotificationTestSchema } from "../support/notification-pg-schema";
import { closePgPool } from "../../src/product/missed-call/postgres-store";
import { createNotificationService } from "../../src/product/notifications/service";
import {
  createMemoryNotificationStore,
  type NotificationStore,
} from "../../src/product/notifications/store";
import { createPostgresNotificationStore } from "../../src/product/notifications/postgres-store";
import { defaultPreferences } from "../../src/product/notifications/templates";
import type {
  ContractorNotification,
  OutboxEvent,
} from "../../src/product/notifications/types";
import { deliverDueAlerts, type AlertPayload } from "../../src/product/reliability/alerts";
import { createIncidentEngine } from "../../src/product/reliability/incidents";
import { createPostgresReliabilityStore } from "../../src/product/reliability/postgres-store";
import {
  createMemoryReliabilityStore,
  type ReliabilityStore,
} from "../../src/product/reliability/store";
import { DEFAULT_THRESHOLDS } from "../../src/product/reliability/thresholds";

const T0 = Date.parse("2026-12-01T15:00:00.000Z");
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
let sequence = 0;

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

function outboxEvent(
  organizationId: string,
  key: string,
  over: Partial<OutboxEvent> = {},
): OutboxEvent {
  return {
    id: "outbox_" + randomUUID(),
    organizationId,
    idempotencyKey: key,
    type: "lead_created",
    payload: { customer: "John", consolidateKey: "call-1", simulated: true },
    status: "pending",
    attempts: 0,
    createdAt: iso(T0),
    updatedAt: iso(T0),
    ...over,
  };
}

function noteFor(event: OutboxEvent, text: string): ContractorNotification {
  return {
    id: "notif_" + randomUUID(),
    organizationId: event.organizationId,
    type: event.type,
    title: text,
    message: text,
    content: [{ type: event.type, payload: event.payload }],
    priority: "normal",
    consolidateKey: event.payload.consolidateKey,
    idempotencyKey: event.idempotencyKey,
    simulated: true,
    createdAt: iso(T0),
    updatedAt: iso(T0),
  };
}

function apply(store: NotificationStore, event: OutboxEvent, text: string, nowMs = T0) {
  return store.applyOutboxEvent({
    event,
    create: noteFor(event, text),
    groupSinceIso: iso(nowMs - 15 * MIN),
    nowIso: iso(nowMs),
    merge(group) {
      group.message = `${group.message} ${text}`;
      group.content = [
        ...(group.content ?? []),
        { type: event.type, payload: event.payload },
      ];
      group.updatedAt = iso(nowMs);
      return group;
    },
  });
}

function notificationCases(factory: () => NotificationStore) {
  let store: NotificationStore;
  let org: string;
  beforeEach(() => {
    store = factory();
    org = "atomicity_org_" + ++sequence;
  });

  const claimed = async (nowMs = T0) =>
    (await store.claimOutbox(25, iso(nowMs))).filter(
      (row) => row.organizationId === org,
    );

  it("two events sharing a consolidate key, applied at once, make one notification holding both", async () => {
    await store.insertOutbox(outboxEvent(org, "evt-1"));
    await store.insertOutbox(outboxEvent(org, "evt-2"));
    const [first, second] = await claimed();
    const results = await Promise.all([
      apply(store, first, "first"),
      apply(store, second, "second"),
    ]);
    assert.deepEqual(
      results.map((r) => r.outcome).sort(),
      ["created", "grouped"],
    );
    const notes = await store.listNotifications(org);
    assert.equal(notes.length, 1);
    assert.equal(notes[0].content?.length, 2);
    assert.match(notes[0].message, /first/);
    assert.match(notes[0].message, /second/);
  });

  it("a grouped event is completed with its group, so it is never appended twice", async () => {
    await store.insertOutbox(outboxEvent(org, "evt-1"));
    const [first] = await claimed();
    assert.equal((await apply(store, first, "first")).outcome, "created");
    await store.saveOutbox({ ...first, status: "done", updatedAt: iso(T0) });

    await store.insertOutbox(outboxEvent(org, "evt-2"));
    const [second] = await claimed(T0 + MIN);
    assert.equal((await apply(store, second, "second", T0 + MIN)).outcome, "grouped");
    // The same claim again (a worker retrying after a crash) and a later sweep.
    assert.equal((await apply(store, second, "second", T0 + MIN)).outcome, "stale");
    assert.equal((await claimed(T0 + 20 * MIN)).length, 0);
    const [note] = await store.listNotifications(org);
    assert.equal(note.content?.length, 2);
    assert.equal(note.message.match(/second/g)?.length, 1);
  });

  it("a worker whose lease expired and was reclaimed changes nothing", async () => {
    await store.insertOutbox(outboxEvent(org, "evt-1", { payload: { simulated: true } }));
    const [slow] = await claimed(T0);
    const [fresh] = await claimed(T0 + 11 * MIN);
    assert.equal(fresh.id, slow.id);
    assert.equal((await apply(store, slow, "slow", T0 + 11 * MIN)).outcome, "stale");
    assert.equal((await apply(store, fresh, "fresh", T0 + 11 * MIN)).outcome, "created");
    const notes = await store.listNotifications(org);
    assert.equal(notes.length, 1);
    assert.equal(notes[0].message, "fresh");
  });

  it("a retry after the notification was stored finds it by key instead of storing another", async () => {
    await store.insertOutbox(outboxEvent(org, "evt-1", { payload: { simulated: true } }));
    const [first] = await claimed(T0);
    assert.equal((await apply(store, first, "first")).outcome, "created");
    // The worker stopped before completing the event; the lease expires.
    const [again] = await claimed(T0 + 11 * MIN);
    const retry = await apply(store, again, "again", T0 + 11 * MIN);
    assert.equal(retry.outcome, "existing");
    assert.equal((await store.listNotifications(org)).length, 1);
  });

  it("a text rewrite never overwrites a notification that was grouped after it was read", async () => {
    await store.insertOutbox(outboxEvent(org, "evt-1"));
    const [first] = await claimed();
    const created = await apply(store, first, "first");
    const stale = structuredClone(created.notification!);
    await store.saveOutbox({ ...first, status: "done", updatedAt: iso(T0) });
    await store.insertOutbox(outboxEvent(org, "evt-2"));
    const [second] = await claimed(T0 + MIN);
    await apply(store, second, "second", T0 + MIN);

    const rewritten = { ...stale, message: "rewritten", updatedAt: iso(T0 + 2 * MIN) };
    assert.equal(await store.updateNotificationText(rewritten, stale.updatedAt), false);
    const [note] = await store.listNotifications(org);
    assert.match(note.message, /second/);
    assert.equal(note.content?.length, 2);
  });

  it("records a failed critical SMS once, as critical", async () => {
    const organizationId = org;
    const service = createNotificationService({
      store,
      now: () => new Date(T0),
      listMembers: async (id) =>
        id === organizationId
          ? [
              {
                userId: "owner",
                role: "owner",
                email: "owner@example.test",
                phoneE164: "+15005550007",
                phoneVerifiedAt: iso(T0),
                locale: "en",
              },
            ]
          : [],
      loadOrg: async (id) =>
        id === organizationId
          ? {
              id,
              name: "Atomicity fixture",
              status: "active",
              timezone: "America/Toronto",
              localeDefault: "en",
              phoneE164: "+15005550006",
              accountType: "production",
            }
          : null,
      sendSms: async () => ({ sent: false, temporary: false, reason: "rejected" }),
      sendEmail: async () => ({ sent: true }),
    });
    const prefs = defaultPreferences(organizationId, "owner", "en", iso(T0));
    prefs.quietEnabled = false;
    prefs.categories.urgent = { inApp: false, email: false, sms: true };
    await service.savePreferences(prefs);
    await service.enqueue({ organizationId, type: "urgent_request", idempotencyKey: "urgent" });
    await service.processDue();
    const sms = (await store.listDeliveries(organizationId)).find((r) => r.channel === "sms")!;
    assert.equal(sms.status, "failed");
    const alerts = (await service.listAlerts()).filter((a) => a.correlationId === sms.id);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].severity, "critical");
  });
}

describe("notification outbox atomicity (memory)", () =>
  notificationCases(createMemoryNotificationStore));

describe(
  "notification outbox atomicity (PostgreSQL)",
  { skip: !process.env.NOTIFICATION_TEST_DATABASE_URL },
  () => {
    let schema: Awaited<ReturnType<typeof createNotificationTestSchema>>;
    before(async () => {
      schema = await createNotificationTestSchema(
        process.env.NOTIFICATION_TEST_DATABASE_URL!,
      );
    });
    after(async () => {
      await closePgPool();
      await schema?.drop();
    });
    notificationCases(() => createPostgresNotificationStore(schema.connectionString));
  },
);

/* ------------------------------------------------------------------ */
/* Administrator alerts                                                */
/* ------------------------------------------------------------------ */

function alertCases(factory: () => ReliabilityStore) {
  let store: ReliabilityStore;
  let clock = T0;
  let fingerprint = "";
  beforeEach(() => {
    store = factory();
    clock = T0;
    fingerprint = "stripe:webhook_failures:" + ++sequence;
  });
  const engine = () =>
    createIncidentEngine({ store, thresholds: DEFAULT_THRESHOLDS, now: () => new Date(clock) });
  const report = () =>
    engine().report({
      fingerprint,
      service: "stripe",
      category: "webhook_failures",
      priority: "high",
      title: "Stripe webhooks are failing",
      quietMs: 15 * MIN,
      correlationId: "req_1",
      simulated: false,
    });

  it("queues the alert and marks the incident alerted in the same write", async () => {
    const outcome = await report();
    assert.equal(outcome.alert, "opened");
    const incident = (await store.getIncident(outcome.incident.id))!;
    assert.equal(incident.lastAlertedAt, iso(T0));
    assert.equal(incident.alertedPriority, "high");
    assert.equal((await store.listAlertDeliveries({ incidentId: incident.id })).length, 1);
  });

  it("repairs an incident whose alert was queued but never marked, and still announces its recovery", async () => {
    // The state the two separate writes left after a crash between them.
    const { incident } = await store.touchIncident({
      fingerprint,
      service: "stripe",
      category: "webhook_failures",
      priority: "high",
      title: "Stripe webhooks are failing",
      quietMs: 15 * MIN,
      correlationId: "req_1",
      simulated: false,
      now: iso(T0),
      reopenWithinMs: DEFAULT_THRESHOLDS.alerts.reopenWithinMs,
    });
    await store.enqueueAlert({
      id: "alert_orphan_" + sequence,
      incidentId: incident.id,
      kind: "opened",
      priority: "high",
      status: "pending",
      attempts: 0,
      nextAttemptAt: iso(T0),
      idempotencyKey: `${incident.id}:opened:0`,
      createdAt: iso(T0),
    });
    clock = T0 + MIN;
    const next = await report();
    assert.equal(next.alert, null);
    const repaired = (await store.getIncident(incident.id))!;
    assert.equal(repaired.lastAlertedAt, iso(T0));
    assert.equal(repaired.alertedPriority, "high");
    assert.equal((await store.listAlertDeliveries({ incidentId: incident.id })).length, 1);

    clock = T0 + 2 * MIN;
    await engine().resolve(incident.id, "admin");
    const kinds = (await store.listAlertDeliveries({ incidentId: incident.id })).map((a) => a.kind);
    assert.deepEqual(kinds.sort(), ["opened", "recovered"]);
  });

  it("a recovery alert does not move the incident's alerted mark", async () => {
    const opened = await report();
    clock = T0 + 5 * MIN;
    await engine().resolve(opened.incident.id, "admin");
    const incident = (await store.getIncident(opened.incident.id))!;
    assert.equal(incident.lastAlertedAt, iso(T0));
  });

  it("an alert that was sent but not recorded is retried under the same key, and its history entry is written with the status", async () => {
    const opened = await report();
    const [queued] = await store.listAlertDeliveries({ incidentId: opened.incident.id });
    let failSentOnce = true;
    const flaky: ReliabilityStore = {
      ...store,
      finishAlert: async (id, patch, event) => {
        if (id === queued.id && patch.status === "sent" && failSentOnce) {
          failSentOnce = false;
          throw new Error("connection lost");
        }
        return store.finishAlert(id, patch, event);
      },
    };
    const sent: AlertPayload[] = [];
    const deliver = () =>
      deliverDueAlerts({
        store: flaky,
        notify: async (payload) => {
          // The PostgreSQL schema is shared by these cases: other incidents' alerts are due too.
          if (payload.incidentId === opened.incident.id) sent.push(payload);
        },
        now: () => new Date(clock),
        thresholds: DEFAULT_THRESHOLDS,
      });
    const first = await deliver();
    assert.equal(sent.length, 1);
    assert.equal(first.failed, 0);
    const [pending] = await store.listAlertDeliveries({ incidentId: opened.incident.id });
    assert.equal(pending.status, "pending");
    assert.equal(pending.attempts, 0);

    clock = T0 + 10 * MIN;
    await deliver();
    assert.equal(sent.length, 2);
    assert.equal(sent[1].idempotencyKey, sent[0].idempotencyKey);
    const [done] = await store.listAlertDeliveries({ incidentId: opened.incident.id });
    assert.equal(done.status, "sent");
    const events = await store.listIncidentEvents(opened.incident.id);
    assert.equal(events.filter((e) => e.kind === "admin_notified").length, 1);
  });
}

describe("administrator alert atomicity (memory)", () =>
  alertCases(createMemoryReliabilityStore));

describe(
  "administrator alert atomicity (PostgreSQL)",
  { skip: !process.env.NOTIFICATION_TEST_DATABASE_URL },
  () => {
    let admin: Pool;
    let pool: Pool;
    const schema = "rel_" + randomUUID().replace(/-/g, "").slice(0, 12);
    before(async () => {
      const url = new URL(process.env.NOTIFICATION_TEST_DATABASE_URL!);
      assert.equal(url.hostname, "127.0.0.1");
      admin = new Pool({ connectionString: url.toString() });
      await admin.query(`CREATE SCHEMA ${schema}`);
      pool = new Pool({
        connectionString: `${url}?options=-c%20search_path%3D${schema}`,
      });
      await pool.query(
        `CREATE TABLE mc_schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now());
         CREATE TABLE mc_ops_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());`,
      );
      for (const file of ["schema.sql", "monitoring.sql"])
        await pool.query(readFileSync("src/product/reliability/" + file, "utf8"));
    });
    after(async () => {
      await pool?.end();
      await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin?.end();
    });
    alertCases(() => createPostgresReliabilityStore(pool));
  },
);
