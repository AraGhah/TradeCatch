/**
 * The 2026-12-07 database incident (dbdown-1996295, CONNECT_TIMEOUT): outages,
 * stalled connections, retries, and the full alert -> persistence -> recovery
 * lifecycle.
 *
 * What happened: scheduled runs that landed in one Cloudflare location (SIN)
 * stalled on their database sockets for ~260 s. `pg` waited forever (no
 * connect limit on most pools, no query limit on any), so 10 of 11 such runs
 * hung before the monitor could alert, and the one that did alert was never
 * recorded or resolved, because the next healthy run came one minute later,
 * inside the 4-minute heartbeat gap.
 *
 * DBO-01 pools fail a stalled socket with CONNECT_TIMEOUT / QUERY_TIMEOUT (real sockets)
 * DBO-02 failure codes are classified (connectivity / authentication / overload / provider / configuration)
 * DBO-03 exponential backoff with full jitter, and the probe retries with it
 * DBO-04 a hung or briefly failing storage read neither hangs the run nor alerts too early
 * DBO-05 a one-minute outage is preserved outside the database, recorded with its
 *        original start once the database is back, never twice, with one resolution email
 * DBO-06 long outages, ledger failures and email failures still end in exactly one incident
 * DBO-07 the Durable Object ledger: validation, merge, acknowledge, nothing sensitive stored
 */
import assert from "node:assert/strict";
import net from "node:net";
import { describe, it } from "node:test";
import {
  classifyDatabaseFailure,
  createPostgresPool,
  databaseFailureCode,
  DEFAULT_CONNECT_TIMEOUT_MS,
  DEFAULT_QUERY_TIMEOUT_MS,
  withPoolDefaults,
} from "../../src/lib/postgres-pool";
import { type AlertPayload, deliverDueAlerts } from "../../src/product/reliability/alerts";
import { backoffDelayMs } from "../../src/product/reliability/backoff";
import { probeDatabase } from "../../src/product/reliability/collectors";
import { createIncidentEngine } from "../../src/product/reliability/incidents";
import {
  applyObservation,
  createDurableObjectOutageLedger,
  createMemoryOutageLedger,
  parseObservation,
  type OutageLedger,
  type OutageLedgerNamespace,
} from "../../src/product/reliability/outage-ledger";
import { handleLedgerRequest, type LedgerStorage } from "../../src/product/reliability/outage-ledger-object";
import { DATABASE_UNAVAILABLE_FINGERPRINT } from "../../src/product/reliability/rules";
import { assertAlertSafe } from "../../src/product/reliability/sanitize";
import { createMemoryReliabilityStore, type ReliabilityStore } from "../../src/product/reliability/store";
import { DEFAULT_THRESHOLDS as T, type MonitorThresholds } from "../../src/product/reliability/thresholds";
import { incidentState, type ProbeRecord } from "../../src/product/reliability/types";
import { coloFromRay, runMonitor } from "../../src/product/reliability/watch";

const MIN = 60_000;
/** The incident's alert time: 2026-12-07T17:56:38.508Z is in window 1996295. */
const INCIDENT_AT = Date.parse("2026-12-07T17:56:38.508Z");

// ---------------------------------------------------------------------------
// A PostgreSQL server that stalls, on a real local socket.

/** Accepts TCP and never answers: the connect phase stalls. */
async function silentServer() {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as net.AddressInfo;
  return {
    port,
    close: () => {
      for (const socket of sockets) socket.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/**
 * Speaks just enough of the protocol to log a client in (AuthenticationOk,
 * ReadyForQuery), then never answers a query: the socket is open and stalls.
 */
async function stallingPostgres() {
  const sockets = new Set<net.Socket>();
  let queries = 0;
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    let startup = true;
    socket.on("data", (chunk) => {
      if (startup) {
        startup = false;
        const auth = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0]); // 'R' AuthenticationOk
        const ready = Buffer.from([0x5a, 0, 0, 0, 5, 0x49]); // 'Z' ReadyForQuery, idle
        socket.write(Buffer.concat([auth, ready]));
        return;
      }
      if (chunk[0] === 0x51) queries += 1; // 'Q': swallowed, never answered
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as net.AddressInfo;
  return {
    port,
    queries: () => queries,
    close: () => {
      for (const socket of sockets) socket.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

describe("DBO-01 pools bound stalled sockets instead of waiting forever", () => {
  it("every pool gets a connect and a query limit unless it sets its own", () => {
    const filled = withPoolDefaults({ max: 5 });
    assert.equal(filled.connectionTimeoutMillis, DEFAULT_CONNECT_TIMEOUT_MS);
    assert.equal(filled.query_timeout, DEFAULT_QUERY_TIMEOUT_MS);
    assert.equal(filled.max, 5);
    const explicit = withPoolDefaults({ connectionTimeoutMillis: 2_000, query_timeout: 9_000 });
    assert.equal(explicit.connectionTimeoutMillis, 2_000, "an explicit setting is kept, not raised");
    assert.equal(explicit.query_timeout, 9_000);
    assert.ok(DEFAULT_QUERY_TIMEOUT_MS < 120_000, "below the database's own statement_timeout");
  });

  it("a server that accepts TCP but never answers fails the connect with CONNECT_TIMEOUT", async () => {
    const server = await silentServer();
    const pool = createPostgresPool({
      host: "127.0.0.1",
      port: server.port,
      user: "monitor",
      database: "app",
      connectionTimeoutMillis: 300,
    });
    const started = Date.now();
    try {
      const error = await pool.query("SELECT 1").then(
        () => assert.fail("a silent server cannot answer"),
        (e: unknown) => e,
      );
      assert.equal(databaseFailureCode(error), "CONNECT_TIMEOUT");
      assert.ok(Date.now() - started < 5_000, "bounded, not the ~260 s of 2026-12-07");
    } finally {
      await pool.end().catch(() => {});
      await server.close();
    }
  });

  it("a connection that stalls after login fails the query with QUERY_TIMEOUT, and the pool recovers", async () => {
    const server = await stallingPostgres();
    const pool = createPostgresPool({
      host: "127.0.0.1",
      port: server.port,
      user: "monitor",
      database: "app",
      query_timeout: 300,
    });
    const started = Date.now();
    try {
      const error = await pool.query("SELECT 1").then(
        () => assert.fail("a stalled server cannot answer"),
        (e: unknown) => e,
      );
      assert.equal(server.queries(), 1, "the query really was sent on an open socket");
      assert.equal(databaseFailureCode(error), "QUERY_TIMEOUT");
      assert.ok(Date.now() - started < 5_000);
      // The stalled client is discarded: a second query gets a fresh one.
      const again = await pool.query("SELECT 1").then(
        () => undefined,
        (e: unknown) => e,
      );
      assert.equal(databaseFailureCode(again), "QUERY_TIMEOUT");
      assert.equal(server.queries(), 2);
    } finally {
      await pool.end().catch(() => {});
      await server.close();
    }
  });
});

describe("DBO-02 failure classification", () => {
  it("tells connectivity, authentication, overload, provider and configuration apart", () => {
    const cases: [string, string][] = [
      ["CONNECT_TIMEOUT", "connectivity"],
      ["QUERY_TIMEOUT", "connectivity"],
      ["ECONNRESET", "connectivity"],
      ["ENOTFOUND", "connectivity"],
      ["CONNECTION_CLOSED", "connectivity"],
      ["08006", "connectivity"],
      ["28P01", "authentication"],
      ["28000", "authentication"],
      ["53300", "overload"],
      ["53400", "overload"],
      ["57014", "overload"],
      ["57P01", "provider"],
      ["57P03", "provider"],
      ["XX000", "provider"],
      ["NOT_CONFIGURED", "configuration"],
      ["3D000", "configuration"],
      ["UNKNOWN", "unknown"],
    ];
    for (const [code, kind] of cases) assert.equal(classifyDatabaseFailure(code), kind, code);
  });

  it("names pg's query read timeout", () => {
    assert.equal(databaseFailureCode(new Error("Query read timeout")), "QUERY_TIMEOUT");
  });

  it("reads the Cloudflare location from a cf-ray only when it is well formed", () => {
    assert.equal(coloFromRay("a665d53fac3ee407-SIN"), "SIN");
    assert.equal(coloFromRay("a665d53fac3ee407-sin"), undefined);
    assert.equal(coloFromRay("nonsense"), undefined);
    assert.equal(coloFromRay(undefined), undefined);
  });
});

describe("DBO-03 exponential backoff with full jitter", () => {
  const policy = { retryBaseMs: 500, retryMaxMs: 2_000 };
  it("grows per attempt, is capped, and stays inside [0, ceiling)", () => {
    assert.equal(backoffDelayMs(0, policy, () => 0.999), 499);
    assert.equal(backoffDelayMs(1, policy, () => 0.999), 999);
    assert.equal(backoffDelayMs(2, policy, () => 0.999), 1_998);
    assert.equal(backoffDelayMs(6, policy, () => 0.999), 1_998, "capped at retryMaxMs");
    assert.equal(backoffDelayMs(3, policy, () => 0), 0);
    assert.equal(backoffDelayMs(1, policy, () => 7), 1_000, "a bad random source is clamped");
  });

  it("the probe waits with backoff between attempts and succeeds once the database answers", async () => {
    let calls = 0;
    const flaky = {
      query: async () => {
        calls += 1;
        if (calls <= 2) throw Object.assign(new Error("connect"), { code: "ECONNRESET" });
        return { rows: [] };
      },
    };
    const waits: number[] = [];
    const probe = await probeDatabase(flaky as never, T, Date.now, {
      sleep: async (ms) => {
        waits.push(ms);
      },
      random: () => 0.5,
    });
    assert.equal(probe.ok, true);
    assert.deepEqual(waits, [250, 500], "base * 2^n with jitter 0.5");
  });

  it("does not wait after the last failed attempt", async () => {
    const dead = { query: async () => Promise.reject(Object.assign(new Error("x"), { code: "ECONNREFUSED" })) };
    const waits: number[] = [];
    const probe = await probeDatabase(dead as never, T, Date.now, { sleep: async (ms) => void waits.push(ms) });
    assert.equal(probe.ok, false);
    assert.equal(probe.failureCode, "ECONNREFUSED");
    assert.equal(waits.length, T.database.probeAttempts - 1);
  });
});

// ---------------------------------------------------------------------------
// The monitor, over the real incident engine, outbox and memory store.

type Scenario = {
  /** Every store call fails while set (the database is down for this run). */
  storeError?: Error;
  /** getMeta never settles (a stalled socket with no client-side limit). */
  hangStorage?: boolean;
  /** Fail only this many getMeta calls, then answer. */
  failGetMetaTimes?: number;
  probeCode?: string;
  colo?: string;
};

function harness(opts: { ledger?: OutageLedger | null; thresholds?: MonitorThresholds; emailFails?: boolean } = {}) {
  const real = createMemoryReliabilityStore();
  let clock = INCIDENT_AT - 5 * MIN;
  const world: Scenario & { getMetaCalls: number } = { getMetaCalls: 0 };
  const store = new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (prop === "getMeta") {
          world.getMetaCalls += 1;
          if (world.hangStorage) return new Promise(() => {});
          if (world.failGetMetaTimes && world.failGetMetaTimes > 0) {
            world.failGetMetaTimes -= 1;
            return Promise.reject(new Error("timeout exceeded when trying to connect"));
          }
        }
        if (world.storeError) return Promise.reject(world.storeError);
        return value.apply(target, args);
      };
    },
  }) as ReliabilityStore;
  const now = () => new Date(clock);
  const thresholds = opts.thresholds ?? T;
  const engine = createIncidentEngine({ store, thresholds, now });
  const ledger = opts.ledger === null ? undefined : (opts.ledger ?? createMemoryOutageLedger());
  const sent: AlertPayload[] = [];
  const emergency: AlertPayload[] = [];
  const waits: number[] = [];
  const run = () =>
    runMonitor({
      store,
      engine,
      thresholds,
      now,
      siteUrl: "https://example.test",
      outageLedger: ledger,
      sleep: async (ms) => {
        waits.push(ms);
      },
      random: () => 0.5,
      deliverAlerts: () =>
        deliverDueAlerts({
          store,
          notify: async (payload) => {
            sent.push(payload);
          },
          now,
          thresholds,
          siteUrl: "https://example.test",
        }),
      checkWebsite: async () =>
        ["page", "api"].map<ProbeRecord>((target) => ({
          at: now().toISOString(),
          target,
          ok: true,
          statusCode: 200,
          durationMs: 120,
          requestId: `a665d53fac3ee40${target === "page" ? "7" : "8"}-${world.colo ?? "EWR"}`,
        })),
      checkDatabase: async () =>
        world.storeError || world.hangStorage
          ? {
              ok: false,
              readOk: false,
              writeOk: false,
              durationMs: thresholds.database.probeTimeoutMs,
              failureCode: world.probeCode ?? "QUERY_TIMEOUT",
            }
          : { ok: true, readOk: true, writeOk: true, durationMs: 900 },
      collectSignals: async () => ({ signals: (await import("../../src/product/reliability/rules")).emptySignals(), degraded: [] }),
      emergencyNotify: async (payload) => {
        if (opts.emailFails) throw new Error("smtp down");
        emergency.push(payload);
      },
    });
  async function at(ms: number) {
    clock = ms;
    return run();
  }
  const incidents = async () =>
    (await real.listIncidents()).filter((incident) => incident.fingerprint === DATABASE_UNAVAILABLE_FINGERPRINT);
  return { real, world, at, run, sent, emergency, waits, incidents, ledger };
}

const connectTimeout = () => new Error("Connection terminated due to connection timeout");
const line = (payload: AlertPayload, label: string) => payload.lines.find((l) => l.label === label)?.value;

describe("DBO-04 storage failures are retried, bounded, and never hang the run", () => {
  it("one failed heartbeat read is retried with backoff and is not an outage", async () => {
    const h = harness();
    await h.at(INCIDENT_AT - MIN);
    h.world.failGetMetaTimes = 1;
    const run = await h.at(INCIDENT_AT);
    assert.equal(run.storageFailure, undefined);
    assert.equal(h.emergency.length, 0, "no CRITICAL email for a blip the retry absorbed");
    assert.deepEqual(h.waits, [250]);
    assert.equal(run.checks.database, "ok");
  });

  it("a heartbeat read that never settles is cut off and alerted (it used to hang ~260 s and say nothing)", async () => {
    const quick: MonitorThresholds = {
      ...T,
      database: { ...T.database, storageTimeoutMs: 40, storageAttempts: 2 },
    };
    const h = harness({ thresholds: quick });
    await h.at(INCIDENT_AT - MIN);
    h.world.hangStorage = true;
    h.world.colo = "SIN";
    const started = Date.now();
    const run = await h.at(INCIDENT_AT);
    assert.ok(Date.now() - started < 3_000, "bounded by storageTimeoutMs per attempt");
    assert.equal(h.world.getMetaCalls, 1 + 2, "both attempts were made");
    assert.equal(run.storageFailure, "QUERY_TIMEOUT");
    assert.equal(run.emergency, "sent");
    assert.equal(line(h.emergency[0], "Checked from"), "Cloudflare SIN");
  });

  it("a refused login is not retried: the alert goes out at once", async () => {
    const h = harness();
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = Object.assign(new Error("password authentication failed"), { code: "28P01" });
    h.world.probeCode = "28P01";
    const before = h.world.getMetaCalls;
    const run = await h.at(INCIDENT_AT);
    assert.equal(h.world.getMetaCalls - before, 1);
    assert.equal(run.storageFailure, "28P01");
    assert.match(line(h.emergency[0], "Failure type") ?? "", /^Authentication/);
  });
});

describe("DBO-05 the 2026-12-07 incident: a one-minute outage, end to end", () => {
  async function reproduce(h: ReturnType<typeof harness>) {
    await h.at(INCIDENT_AT - MIN); // 17:55:38, healthy
    h.world.storeError = connectTimeout();
    h.world.probeCode = "CONNECT_TIMEOUT";
    h.world.colo = "SIN";
    const failed = await h.at(INCIDENT_AT); // 17:56:38, from SIN
    h.world.storeError = undefined;
    h.world.colo = "EWR";
    const recovered = await h.at(INCIDENT_AT + MIN); // 17:57:38, healthy again
    return { failed, recovered };
  }

  it("emails the emergency with its class and location, and preserves the outage outside the database", async () => {
    const ledger = createMemoryOutageLedger();
    const h = harness({ ledger });
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = connectTimeout();
    h.world.probeCode = "CONNECT_TIMEOUT";
    h.world.colo = "SIN";
    const failed = await h.at(INCIDENT_AT);
    assert.equal(failed.storageFailure, "CONNECT_TIMEOUT");
    assert.equal(failed.emergency, "sent");
    assert.equal(failed.ledger, "recorded");
    const [payload] = h.emergency;
    assert.equal(line(payload, "Diagnostic reference"), "dbdown-1996295");
    assert.equal(line(payload, "Failure code"), "CONNECT_TIMEOUT");
    assert.match(line(payload, "Failure type") ?? "", /^Connectivity/);
    assert.equal(line(payload, "Database check"), "read failed, write failed");
    assert.equal(line(payload, "Checked from"), "Cloudflare SIN");
    assert.doesNotThrow(() => assertAlertSafe({ subject: payload.subject, lines: payload.lines }));
    const [kept] = ledger.snapshot();
    assert.equal(kept.startedAt, new Date(INCIDENT_AT).toISOString());
    assert.deepEqual(kept.checkedFrom, ["SIN"]);
    assert.equal(kept.firstWindow, 1996295);
    assert.equal(kept.emergencySent, 1);
  });

  it("the next healthy run records ONE incident with the original start, resolves it and emails once", async () => {
    const ledger = createMemoryOutageLedger();
    const h = harness({ ledger });
    const { recovered } = await reproduce(h);
    assert.equal(recovered.outagesRecovered, 1);
    assert.equal(recovered.pastOutageRecorded, true);

    const [incident, ...others] = await h.incidents();
    assert.equal(others.length, 0);
    assert.equal(incident.firstSeenAt, new Date(INCIDENT_AT).toISOString(), "original start time");
    assert.equal(incidentState(incident.status), "resolved");
    assert.equal(incident.priority, "critical");
    assert.equal(incident.correlationId?.startsWith("dbo_"), true);

    const recoveries = h.sent.filter((p) => p.kind === "recovered");
    assert.equal(recoveries.length, 1);
    assert.match(recoveries[0].subject, /^\[TradeCatch RESOLVED\]/);
    const happened = line(recoveries[0], "What happened") ?? "";
    assert.match(happened, /between dbdown-1996295 and dbdown-1996295/);
    assert.match(happened, /Failed runs: 1, CONNECT_TIMEOUT \(Connectivity\), from Cloudflare SIN\./);
    assert.match(happened, /^Database unreachable for the monitor from 2026-12-07T17:56:38\.508Z until/);
    assert.doesNotThrow(() => assertAlertSafe({ lines: recoveries[0].lines }));
    assert.equal(ledger.snapshot().length, 0, "acknowledged once recorded");
  });

  it("further runs neither duplicate the incident nor resend the resolution", async () => {
    const h = harness();
    await reproduce(h);
    for (let i = 2; i < 8; i += 1) await h.at(INCIDENT_AT + i * MIN);
    assert.equal((await h.incidents()).length, 1);
    assert.equal(h.sent.filter((p) => p.kind === "recovered").length, 1);
  });

  it("before this fix the same minute left nothing behind (no ledger): proves what the ledger adds", async () => {
    const h = harness({ ledger: null });
    await reproduce(h);
    assert.equal(h.emergency.length, 1);
    assert.equal((await h.incidents()).length, 0, "the heartbeat gap (2 min) is under monitor.gapMs");
    assert.equal(h.sent.filter((p) => p.kind === "recovered").length, 0);
  });

  it("an acknowledgement that fails does not lead to a second incident or email", async () => {
    const inner = createMemoryOutageLedger();
    let ackFails = true;
    const ledger: OutageLedger = {
      record: inner.record,
      pending: inner.pending,
      acknowledge: async (id, lastSeenAt) => {
        if (ackFails) throw new Error("ledger unavailable");
        return inner.acknowledge(id, lastSeenAt);
      },
    };
    const h = harness({ ledger });
    await reproduce(h);
    assert.equal((await inner.pending()).length, 1, "still pending: the ack failed");
    ackFails = false;
    await h.at(INCIDENT_AT + 2 * MIN);
    assert.equal((await h.incidents()).length, 1);
    assert.equal(h.sent.filter((p) => p.kind === "recovered").length, 1);
    assert.equal((await inner.pending()).length, 0);
  });
});

describe("DBO-06 long outages and partial failures", () => {
  it("a 40-minute outage is one incident from its first failure, not a ledger one plus a gap one", async () => {
    const h = harness();
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = connectTimeout();
    for (let i = 0; i < 40; i += 1) await h.at(INCIDENT_AT + i * MIN);
    h.world.storeError = undefined;
    const recovered = await h.at(INCIDENT_AT + 40 * MIN);
    assert.equal(recovered.outagesRecovered, 1);
    const incidents = await h.incidents();
    assert.equal(incidents.length, 1);
    assert.equal(incidents[0].firstSeenAt, new Date(INCIDENT_AT).toISOString());
    const references = h.emergency.map((p) => Number(line(p, "Diagnostic reference")!.replace("dbdown-", "")));
    assert.ok(new Set(references).size >= 3, "one email per 15-minute window");
    const happened = line(h.sent.find((p) => p.kind === "recovered")!, "What happened") ?? "";
    const [, first, last] = happened.match(/between dbdown-(\d+) and dbdown-(\d+)/) ?? [];
    for (const reference of references) assert.ok(reference >= Number(first) && reference <= Number(last));
    assert.match(happened, /Failed runs: 40, CONNECT_TIMEOUT \(Connectivity\)/);
  });

  it("when the ledger itself is unreachable the alert still goes out and the heartbeat gap still records the outage", async () => {
    const broken: OutageLedger = {
      record: async () => {
        throw new Error("ledger down");
      },
      pending: async () => {
        throw new Error("ledger down");
      },
      acknowledge: async () => false,
    };
    const h = harness({ ledger: broken });
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = connectTimeout();
    let failed;
    for (let i = 0; i < 10; i += 1) failed = await h.at(INCIDENT_AT + i * MIN);
    assert.equal(failed!.ledger, "failed");
    assert.equal(failed!.emergency, "sent");
    h.world.storeError = undefined;
    await h.at(INCIDENT_AT + 10 * MIN);
    const incidents = await h.incidents();
    assert.equal(incidents.length, 1, "the gap fallback recorded it");
    assert.equal(h.sent.filter((p) => p.kind === "recovered").length, 1);
  });

  it("when the emergency email fails the outage is still preserved and resolved afterwards", async () => {
    const h = harness({ emailFails: true });
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = connectTimeout();
    const failed = await h.at(INCIDENT_AT);
    assert.equal(failed.emergency, "failed");
    assert.equal(failed.ledger, "recorded");
    h.world.storeError = undefined;
    await h.at(INCIDENT_AT + MIN);
    assert.equal((await h.incidents()).length, 1);
    assert.equal(h.sent.filter((p) => p.kind === "recovered").length, 1);
  });

  it("two separate outages an hour apart become two incidents", async () => {
    const h = harness();
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = connectTimeout();
    await h.at(INCIDENT_AT);
    h.world.storeError = undefined;
    await h.at(INCIDENT_AT + MIN);
    h.world.storeError = connectTimeout();
    await h.at(INCIDENT_AT + 60 * MIN);
    h.world.storeError = undefined;
    await h.at(INCIDENT_AT + 61 * MIN);
    assert.equal((await h.incidents()).length, 2);
    assert.equal(h.sent.filter((p) => p.kind === "recovered").length, 2);
  });

  it("the ledger is not drained while the database probe still fails", async () => {
    const ledger = createMemoryOutageLedger();
    const h = harness({ ledger });
    await h.at(INCIDENT_AT - MIN);
    h.world.storeError = connectTimeout();
    await h.at(INCIDENT_AT);
    assert.equal(ledger.snapshot().length, 1);
  });
});

describe("DBO-07 the Durable Object ledger", () => {
  function memoryStorage(): LedgerStorage & { raw: Map<string, unknown> } {
    const raw = new Map<string, unknown>();
    return {
      raw,
      async get<V>(key: string) {
        return structuredClone(raw.get(key)) as V | undefined;
      },
      async put<V>(key: string, value: V) {
        raw.set(key, structuredClone(value));
      },
    };
  }
  const namespace = (storage: LedgerStorage): OutageLedgerNamespace => ({
    idFromName: (name) => name,
    get: () => ({
      fetch: (input, init) => handleLedgerRequest(storage, new Request(input, init)),
    }),
  });
  const observation = (at: number, extra: Record<string, unknown> = {}) => ({
    at: new Date(at).toISOString(),
    failureCode: "CONNECT_TIMEOUT",
    failureClass: "connectivity",
    checkedFrom: "SIN",
    window: Math.floor(at / T.monitor.emergencyWindowMs),
    emergency: "sent",
    ...extra,
  });

  it("records, merges, lists and acknowledges through the binding", async () => {
    const storage = memoryStorage();
    const ledger = createDurableObjectOutageLedger(namespace(storage));
    await ledger.record(observation(INCIDENT_AT) as never);
    await ledger.record(observation(INCIDENT_AT + MIN, { checkedFrom: "HKG", failureCode: "QUERY_TIMEOUT" }) as never);
    const [outage, ...rest] = await ledger.pending();
    assert.equal(rest.length, 0, "a minute apart: the same outage");
    assert.equal(outage.failures, 2);
    assert.equal(outage.startedAt, new Date(INCIDENT_AT).toISOString());
    assert.deepEqual(outage.checkedFrom, ["SIN", "HKG"]);
    assert.deepEqual(outage.failureCodes, ["CONNECT_TIMEOUT", "QUERY_TIMEOUT"]);
    assert.equal(await ledger.acknowledge(outage.id, "2026-01-01T00:00:00.000Z"), false, "stale: kept");
    assert.equal(await ledger.acknowledge(outage.id, outage.lastSeenAt), true);
    assert.deepEqual(await ledger.pending(), []);
  });

  it("stores only validated facts: no messages, URLs or free text", async () => {
    const storage = memoryStorage();
    const response = await handleLedgerRequest(
      storage,
      new Request("https://x/record", {
        method: "POST",
        body: JSON.stringify(
          observation(INCIDENT_AT, {
            failureCode: "postgres://user:hunter2@db/app", // secret-scan: allow
            checkedFrom: "Singapore <script>",
            failureClass: "whatever",
            message: "password authentication failed for user postgres",
          }),
        ),
      }),
    );
    assert.equal(response.status, 200);
    const stored = JSON.stringify([...storage.raw.values()]);
    assert.doesNotMatch(stored, /hunter2|postgres:|script|password|message/);
    assert.match(stored, /"UNKNOWN"/);
  });

  it("rejects malformed requests without storing anything", async () => {
    const storage = memoryStorage();
    const bad = [
      new Request("https://x/record", { method: "POST", body: "not json" }),
      new Request("https://x/record", { method: "POST", body: JSON.stringify({ at: "yesterday", window: 1 }) }),
      new Request("https://x/acknowledge", { method: "POST", body: JSON.stringify({ id: 5 }) }),
      new Request("https://x/elsewhere", { method: "POST", body: "{}" }),
      new Request("https://x/record", { method: "DELETE" }),
    ];
    for (const request of bad) assert.ok((await handleLedgerRequest(storage, request)).status >= 400);
    assert.equal(storage.raw.size, 0);
  });

  it("parses and merges with the time window rule", () => {
    assert.equal(parseObservation({ at: "x", window: 1 }), null);
    const one = applyObservation([], parseObservation(observation(INCIDENT_AT))!);
    const merged = applyObservation(one, parseObservation(observation(INCIDENT_AT + 20 * MIN))!);
    assert.equal(merged.length, 1);
    const separate = applyObservation(merged, parseObservation(observation(INCIDENT_AT + 60 * MIN))!);
    assert.equal(separate.length, 2);
  });

  it("a ledger that does not answer is cut off instead of holding the monitor", async () => {
    const stuck: OutageLedgerNamespace = {
      idFromName: (name) => name,
      get: () => ({ fetch: () => new Promise<Response>(() => {}) }),
    };
    const ledger = createDurableObjectOutageLedger(stuck);
    const started = Date.now();
    await assert.rejects(ledger.pending());
    assert.ok(Date.now() - started < 7_000);
  });
});
