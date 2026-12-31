/**
 * Automatic forwarding checks. The provider is a fake: no real call is placed.
 * The store runs in memory, on PGlite when installed, and on real PostgreSQL
 * when PHONE_SETUP_TEST_DATABASE_URL names a disposable local server (CI).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it, mock } from "node:test";
import { Pool } from "pg";
import { createPglite, pgliteAvailable, poolOf, type PgliteDb } from "../support/pglite-pool";
import {
  createTwilioForwardingCaller,
  isForwardingCheckCaller,
  nextCheckAt,
  outcomeOf,
  type CallState,
} from "../../src/product/phone-setup/forwarding-call";
import {
  loadForwardingCheckView,
  runForwardingChecks,
  setWeeklyCheck,
  startForwardingCheck,
  takeForwardingCheckCall,
  type ForwardingCheckDeps,
} from "../../src/product/phone-setup/forwarding-check";
import {
  createMemoryForwardingCheckStore,
  createPostgresForwardingCheckStore,
  type ForwardingCheck,
  type ForwardingCheckStore,
} from "../../src/product/phone-setup/forwarding-check-store";
import { createPostgresPhoneSetupStore } from "../../src/product/phone-setup/store";
import type { SetupOrganization } from "../../src/product/phone-setup/service";
import { defaultProfileSettings } from "../../src/product/receptionist/profile";
import { createMemoryProfileStore } from "../../src/product/receptionist/profile-store";
import { observeTestCall } from "../../src/product/telephony/ai-call-handling-service";
import { defaultPhoneSettings, parsePhoneSettings } from "../../src/product/telephony/phone-settings";
import type { PhoneSettings } from "../../src/product/telephony/types";
import type { CallSession } from "../../src/product/receptionist/types";

const CHECK = "+14382010111";
const SHOP = "+15142010100";
const TC = "+14382010188";
const ENV = { FORWARDING_CHECK_FROM_E164: CHECK } as unknown as NodeJS.ProcessEnv;
const MANUAL = { trigger: "manual", actor: "owner" } as const;
const ORG: SetupOrganization = {
  id: "org_1",
  name: "Bea's Plumbing",
  plan: "essential",
  timezone: "America/Toronto",
  phoneE164: null,
  missedCallClientId: null,
};

async function harness(phone: Partial<PhoneSettings> = {}) {
  // Monday 2026-12-28, 11:00 in Toronto.
  let clock = Date.parse("2026-12-28T16:00:00Z");
  const placed: { to: string; from: string }[] = [];
  const emails: { toEmail: string; subject: string }[] = [];
  const state: { call: CallState; placeFails: boolean; emailWorks: boolean } = {
    call: { status: "ringing", answeredBy: null },
    placeFails: false,
    emailWorks: true,
  };
  const profiles = createMemoryProfileStore();
  await profiles.saveSettings(
    ORG.id,
    {
      ...defaultProfileSettings(),
      phoneSettings: {
        ...defaultPhoneSettings(),
        routingMethod: "carrier_forwarding",
        aiCallMode: "missed_calls_only",
        businessPhoneE164: SHOP,
        ...phone,
      },
    },
    "seed",
  );
  await profiles.setActivation(ORG.id, { phoneNumberE164: TC, activated: true }, "seed");
  const deps: ForwardingCheckDeps = {
    checks: createMemoryForwardingCheckStore(),
    profiles,
    refresh: async () => undefined,
    getOrganization: async (id) => (id === ORG.id ? ORG : null),
    orgSettings: async () => ({ notifyEmail: "owner@example.test", localeDefault: "fr" }),
    checkNumber: CHECK,
    caller: {
      async place(input) {
        if (state.placeFails) throw new Error("refused");
        placed.push(input);
        return `CA${placed.length}`;
      },
      read: async () => state.call,
    },
    sendEmail: async (input) => {
      emails.push(input);
      return { sent: state.emailWorks };
    },
    operatorEmail: "ops@example.test",
    settingsUrl: () => "https://tradecatch.test/fr/app/calls/settings",
    now: () => new Date(clock),
  };
  const phoneNow = async () =>
    parsePhoneSettings((await profiles.getProfile(ORG.id))?.settings.phoneSettings);
  const arrive = (from = CHECK, to = TC) => takeForwardingCheckCall(() => deps, { from, to }, ENV);
  return { deps, placed, emails, state, phoneNow, arrive, advance: (ms: number) => (clock += ms) };
}
const HOUR = 3_600_000;

describe("forwarding check", () => {
  it("passes only when our own call comes back, and then verifies the line", async () => {
    const h = await harness();
    assert.deepEqual(await startForwardingCheck(h.deps, ORG, MANUAL), { ok: true });
    assert.deepEqual(h.placed, [{ to: SHOP, from: CHECK }]);
    assert.equal(await h.arrive("+15149990000"), false, "a customer is answered as usual");
    assert.equal(await h.arrive(CHECK, "+14382010177"), true, "ours, but on another line");
    assert.equal((await h.phoneNow()).routingVerification, undefined);
    assert.equal(await h.arrive("4382010111"), true);
    assert.equal((await h.phoneNow()).routingVerification?.path, "forwarded_by_carrier");
    assert.equal((await loadForwardingCheckView(h.deps, ORG.id)).latest?.status, "passed");
  });

  it("dials nothing until it is switched on, and never treats a caller as its own", async () => {
    const h = await harness();
    const off = { ...h.deps, checkNumber: null };
    const result = await startForwardingCheck(off, ORG, MANUAL);
    assert.ok(!result.ok && result.code === "check_not_configured");
    assert.equal((await loadForwardingCheckView(off, ORG.id)).available, false);
    assert.deepEqual(await runForwardingChecks(off), { skipped: "not_configured" });
    assert.equal(isForwardingCheckCaller(CHECK, {} as NodeJS.ProcessEnv), false);
    assert.equal(isForwardingCheckCaller("anonymous", ENV), false);
    assert.equal(h.placed.length, 0);
  });

  it("refuses a second call at once, and too many in an hour", async () => {
    const h = await harness();
    const [a, b] = await Promise.all([
      startForwardingCheck(h.deps, ORG, MANUAL),
      startForwardingCheck(h.deps, ORG, MANUAL),
    ]);
    assert.equal([a, b].filter((r) => r.ok).length, 1);
    assert.equal(h.placed.length, 1);
    for (let i = 0; i < 2; i += 1) {
      await h.arrive();
      h.advance(60_000);
      assert.ok((await startForwardingCheck(h.deps, ORG, MANUAL)).ok);
    }
    await h.arrive();
    const fourth = await startForwardingCheck(h.deps, ORG, MANUAL);
    assert.ok(!fourth.ok && fourth.code === "too_many_checks");
  });

  it("does not dial a line that is off, dedicated, or missing its number", async () => {
    for (const phone of [{ routingMethod: "tradecatch_number" }, { businessPhoneE164: undefined }]) {
      const h = await harness(phone as Partial<PhoneSettings>);
      const result = await startForwardingCheck(h.deps, ORG, MANUAL);
      assert.ok(!result.ok && result.code === "not_forwarding");
    }
    const h = await harness();
    await h.deps.profiles.deactivate(ORG.id, "owner");
    assert.ok(!(await startForwardingCheck(h.deps, ORG, MANUAL)).ok);
    assert.equal(h.placed.length, 0);
  });

  it("reads how a call that never came back ended", async () => {
    const cases: [CallState, string][] = [
      [{ status: "no-answer", answeredBy: null }, "not_forwarded"],
      [{ status: "completed", answeredBy: "machine_start" }, "not_forwarded"],
      [{ status: "completed", answeredBy: "human" }, "answered"],
      [{ status: "busy", answeredBy: null }, "busy"],
      [{ status: "failed", answeredBy: null }, "failed"],
    ];
    for (const [call, expected] of cases) {
      const h = await harness();
      await startForwardingCheck(h.deps, ORG, MANUAL);
      assert.equal((await loadForwardingCheckView(h.deps, ORG.id)).latest?.status, "pending");
      h.state.call = call;
      assert.equal((await loadForwardingCheckView(h.deps, ORG.id)).latest?.status, expected);
      assert.equal((await h.phoneNow()).routingVerification, undefined);
    }
    assert.equal(outcomeOf({ status: "in-progress", answeredBy: null }), null);
  });

  it("a call the provider refused, or never reported on, does not block the next one", async () => {
    const h = await harness();
    h.state.placeFails = true;
    mock.method(console, "error", () => undefined);
    const refused = await startForwardingCheck(h.deps, ORG, MANUAL);
    assert.ok(!refused.ok && refused.code === "provider_failed");
    h.state.placeFails = false;
    assert.ok((await startForwardingCheck(h.deps, ORG, MANUAL)).ok);
    h.advance(6 * 60_000);
    assert.equal((await loadForwardingCheckView(h.deps, ORG.id)).latest?.status, "failed");
    mock.restoreAll();
  });

  it("a pass for a setup that changed meanwhile verifies nothing", async () => {
    const h = await harness();
    await startForwardingCheck(h.deps, ORG, MANUAL);
    const profile = (await h.deps.profiles.getProfile(ORG.id))!;
    await h.deps.profiles.saveSettings(
      ORG.id,
      { ...profile.settings, phoneSettings: { ...(await h.phoneNow()), aiCallMode: "ai_answers_all" } },
      "owner",
    );
    await h.arrive();
    assert.equal((await h.phoneNow()).routingVerification, undefined);
    assert.equal((await loadForwardingCheckView(h.deps, ORG.id)).canEnableWeekly, false);
  });
});

describe("weekly forwarding check", () => {
  async function watched() {
    const h = await harness();
    const early = await setWeeklyCheck(h.deps, ORG, { enabled: true, actor: "owner" });
    assert.ok(!early.ok && early.code === "check_first");
    await startForwardingCheck(h.deps, ORG, MANUAL);
    await h.arrive();
    assert.ok((await setWeeklyCheck(h.deps, ORG, { enabled: true, actor: "owner" })).ok);
    return h;
  }

  it("calls once when due, and stays quiet while forwarding works", async () => {
    const h = await watched();
    assert.equal((await runForwardingChecks(h.deps)).started, 0, "not due yet");
    h.advance(7 * 24 * HOUR);
    const runs = await Promise.all([runForwardingChecks(h.deps), runForwardingChecks(h.deps)]);
    assert.equal(runs.reduce((n, r) => n + (r.started ?? 0), 0), 1);
    await h.arrive();
    assert.equal(h.placed.length, 2);
    assert.equal(h.emails.length, 0);
  });

  it("tries again before telling anyone, then tells the customer and staff once", async () => {
    const h = await watched();
    const missed = async () => {
      h.state.call = { status: "ringing", answeredBy: null };
      assert.equal((await runForwardingChecks(h.deps)).started, 1);
      h.state.call = { status: "no-answer", answeredBy: null };
      h.advance(2 * 60_000);
      await runForwardingChecks(h.deps);
    };
    h.advance(7 * 24 * HOUR);
    await missed();
    assert.equal(h.emails.length, 0);
    assert.ok((await h.phoneNow()).routingVerification, "one bad call changes nothing");
    h.advance(3 * HOUR);
    await missed();
    assert.deepEqual(h.emails.map((e) => e.toEmail).sort(), ["ops@example.test", "owner@example.test"]);
    assert.match(h.emails.find((e) => e.toEmail.startsWith("owner"))!.subject, /ne sont plus renvoyés/);
    assert.equal((await h.phoneNow()).routingVerification, undefined, "no longer shown as active");
    h.advance(7 * 24 * HOUR);
    await missed();
    assert.equal(h.emails.length, 2, "told once");
    h.advance(HOUR);
    await startForwardingCheck(h.deps, ORG, MANUAL);
    await h.arrive();
    assert.equal((await h.deps.checks.getMonitor(ORG.id))?.failures, 0);
    assert.ok((await h.phoneNow()).routingVerification);
  });

  it("stops watching a business that no longer forwards", async () => {
    const h = await watched();
    await h.deps.profiles.deactivate(ORG.id, "owner");
    h.advance(7 * 24 * HOUR);
    await runForwardingChecks(h.deps);
    assert.equal(h.placed.length, 1);
    assert.equal((await h.deps.checks.getMonitor(ORG.id))?.enabled, false);
  });

  it("never rings in the evening or at the weekend", async () => {
    const zone = "America/Toronto";
    // Friday 18:00 → Monday 10:00.
    assert.equal(nextCheckAt(new Date("2027-01-08T23:00:00Z"), 0, zone), "2027-01-11T15:00:00.000Z");
    const h = await watched();
    h.advance(7 * 24 * HOUR + 8 * HOUR); // 19:00
    assert.equal((await runForwardingChecks(h.deps)).started, 0);
    assert.equal(h.placed.length, 1);
  });
});

describe("a direct test call is no longer proof of forwarding", () => {
  const phone = parsePhoneSettings({
    ...defaultPhoneSettings(),
    routingMethod: "carrier_forwarding",
    businessPhoneE164: SHOP,
    routingTestStartedAt: "2026-12-28T15:50:00.000Z",
  });
  const session = (callSid: string, forwardedFrom?: string) =>
    ({
      callSid,
      startedAt: "2026-12-28T15:55:00.000Z",
      transfers: [],
      routing: forwardedFrom ? { forwardedFrom } : {},
    }) as unknown as CallSession;
  const observe = (s: CallSession, requireForwardingProof: boolean) =>
    observeTestCall({
      phone,
      mode: "missed_calls_only",
      sessions: [s],
      now: new Date("2026-12-28T16:00:00Z"),
      requireForwardingProof,
    }).status;
  it("counts only a call the carrier marked as forwarded", () => {
    assert.equal(observe(session("lk_1"), true), "unproven");
    assert.equal(observe(session("CA1"), true), "unproven");
    assert.equal(observe(session("CA1", SHOP), true), "verified");
    assert.equal(observe(session("CA1"), false), "verified", "unchanged while the check is off");
  });
});

describe("the provider request", () => {
  it("calls the business from the checking number and hides provider errors", async () => {
    const caller = createTwilioForwardingCaller({
      TWILIO_ACCOUNT_SID: "AC_test",
      TWILIO_AUTH_TOKEN: "t",
    } as unknown as NodeJS.ProcessEnv)!;
    let body = new URLSearchParams();
    mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
      body = init?.body as URLSearchParams;
      return Response.json({ sid: "CA9" });
    });
    assert.equal(await caller.place({ to: SHOP, from: CHECK }), "CA9");
    assert.equal(body.get("To"), SHOP);
    assert.equal(body.get("From"), CHECK);
    mock.method(globalThis, "fetch", async () => new Response("secret detail", { status: 401 }));
    await assert.rejects(caller.place({ to: SHOP, from: CHECK }), /^Error: Twilio call request failed: 401$/);
    mock.restoreAll();
    assert.equal(createTwilioForwardingCaller({} as NodeJS.ProcessEnv), null);
  });
});

const row = (id: string, organizationId = "org_a"): ForwardingCheck => ({
  id,
  organizationId,
  trigger: "manual",
  status: "pending",
  mode: "missed_calls_only",
  businessE164: SHOP,
  tradecatchE164: TC,
  callSid: null,
  startedAt: "2026-12-28T16:00:00.000Z",
  finishedAt: null,
  startedBy: "owner",
});

async function storeContract(store: ForwardingCheckStore) {
  const starts = await Promise.all([store.start(row("a")), store.start(row("b"))]);
  assert.equal(starts.filter(Boolean).length, 1);
  assert.ok(await store.start(row("c", "org_b")));
  const open = (await store.latest("org_a"))!;
  await store.setCallSid(open.id, "CA1");
  assert.equal((await store.pending(10)).length, 2);
  assert.ok(await store.pendingForNumber(TC));
  const settled = await Promise.all([
    store.settle(open.id, "passed", "2026-12-28T16:01:00.000Z"),
    store.settle(open.id, "failed", "2026-12-28T16:01:00.000Z"),
  ]);
  assert.equal(settled.filter(Boolean).length, 1);
  assert.equal((await store.latest("org_a"))?.callSid, "CA1");
  assert.equal(await store.countSince("org_a", "2026-12-28T15:00:00.000Z"), 1);
  const monitor = {
    organizationId: "org_a",
    enabled: true,
    nextDueAt: "2026-12-28T16:00:00.000Z",
    failures: 1,
    alertedAt: null,
  };
  await store.saveMonitor(monitor, "owner", "2026-12-28T16:00:00.000Z");
  assert.deepEqual(await store.getMonitor("org_a"), monitor);
  const now = "2026-12-28T16:05:00.000Z";
  const claims = await Promise.all([
    store.claimDue(now, "2027-01-04T16:00:00.000Z", 5),
    store.claimDue(now, "2027-01-04T16:00:00.000Z", 5),
  ]);
  assert.equal(claims.flat().length, 1);
}

describe("forwarding check store", () => {
  it("in memory", () => storeContract(createMemoryForwardingCheckStore()));

  describe("PGlite", { skip: !pgliteAvailable() }, () => {
    let db: PgliteDb;
    before(async () => {
      db = await createPglite();
      await db.exec("CREATE TABLE tc_organizations (id TEXT PRIMARY KEY)");
      await db.exec("INSERT INTO tc_organizations VALUES ('org_a'), ('org_b')");
      const sql = readFileSync("src/product/phone-setup/forwarding-checks.sql", "utf8");
      await db.exec(sql);
      await db.exec(sql);
    });
    after(() => db.close());
    it("keeps the same rules", () => storeContract(createPostgresForwardingCheckStore(poolOf(db))));
  });

  const url = process.env.PHONE_SETUP_TEST_DATABASE_URL?.trim();
  describe("real PostgreSQL", { skip: !url }, () => {
    let pool: Pool;
    const clean = () => pool.query("DELETE FROM tc_organizations WHERE id IN ('org_a', 'org_b')");
    before(async () => {
      assert.ok(["127.0.0.1", "localhost"].includes(new URL(url!).hostname), "disposable local server only");
      pool = new Pool({ connectionString: url, max: 5 });
      await clean();
      await pool.query("INSERT INTO tc_organizations (id, name, slug) VALUES ('org_a', 'A', 'org-a'), ('org_b', 'B', 'org-b')");
    });
    after(async () => {
      await clean();
      await pool.end();
    });
    it("keeps the same rules on separate connections", () =>
      storeContract(createPostgresForwardingCheckStore(pool)));
    it("lets only one of several purchases start", async () => {
      const setups = createPostgresPhoneSetupStore(pool);
      const at = "2026-12-28T16:00:00.000Z";
      const claims = await Promise.all([1, 2, 3, 4].map(() => setups.claimPurchase("org_a", "staff", at)));
      assert.equal(claims.filter(Boolean).length, 1);
    });
  });
});
