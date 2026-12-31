/**
 * What the owner is owed survives a server that stops halfway, a line that is not
 * loaded, and a plan change. Each test is one way a call used to be lost.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { POST as twilioStep } from "../../src/app/api/twilio/voice/receptionist/[step]/route";
import { POST as draftRoute } from "../../src/app/api/receptionist/agent/draft/route";
import { POST as reportRoute } from "../../src/app/api/receptionist/agent/report/route";
import { demoClientAccount } from "../../src/product/missed-call/fixtures";
import { getMissedCallReadStore } from "../../src/product/missed-call/runtime";
import { createMemorySmsPort } from "../../src/product/missed-call/twilio";
import { createAgentCallService } from "../../src/product/receptionist/agent-calls";
import { setPrivacyStoreForTests } from "../../src/product/privacy/runtime";
import { createMemoryPrivacyStore } from "../../src/product/privacy/store";
import {
  VOICEMAIL_WAIT_MS,
  waitForVoicemail,
} from "../../src/product/receptionist/status-recorder";
import { createRuleBrain } from "../../src/product/receptionist/brain-rules";
import { parseReceptionistConfig } from "../../src/product/receptionist/config";
import {
  createReceptionistEngine,
  type ReceptionistFailure,
  type UnloadedLine,
} from "../../src/product/receptionist/engine";
import { createReceptionistNotifier } from "../../src/product/receptionist/notifications";
import { voiceCapabilitiesForOrganization } from "../../src/product/receptionist/plan-limits";
import {
  loadableProfileConfig,
  profileSettingsSchema,
  validateProfile,
} from "../../src/product/receptionist/profile";
import { loadProfileConfigs } from "../../src/product/receptionist/profile-loader";
import { createMemoryProfileStore } from "../../src/product/receptionist/profile-store";
import {
  getReceptionistRuntime,
  resetReceptionistRuntimeForTests,
} from "../../src/product/receptionist/runtime";
import { createMemoryReceptionistStore } from "../../src/product/receptionist/store";
import type { ReceptionistConfig } from "../../src/product/receptionist/types";
import type { PlanId } from "../../src/product/saas/entitlements";
import { getSaasStore } from "../../src/product/saas/runtime";

const CALLER = "+15145559876";
const MINUTE = 60_000;

function makeConfig(over: Record<string, unknown> = {}): ReceptionistConfig {
  return parseReceptionistConfig({
    id: "rc_recovery",
    clientAccountId: "client_recovery",
    phoneNumberE164: "+15145550000",
    businessName: "Nord Plomberie",
    languages: ["fr", "en"],
    notifications: [{ type: "sms", toE164: "+15145550304" }],
    ...over,
  });
}

/** An engine whose steps can be made to fail, on a clock the test moves. */
function rig(opts: { config?: ReceptionistConfig; line?: () => Promise<UnloadedLine> } = {}) {
  const config = opts.config ?? makeConfig();
  const store = createMemoryReceptionistStore();
  const sms = createMemorySmsPort();
  const emails: string[] = [];
  const failures: ReceptionistFailure[] = [];
  const hooks: boolean[] = [];
  const state = {
    now: Date.parse("2026-12-31T15:00:00Z"),
    configs: [config] as ReceptionistConfig[],
    break: null as null | "save" | "notify" | "hooks",
  };
  const clock = { now: () => new Date(state.now) };
  const real = createReceptionistNotifier({
    sms,
    sendEmail: async (input) => {
      emails.push(input.idempotencyKey ?? "");
      return { sent: true };
    },
  });
  const wrapped = {
    ...store,
    async saveSession(session: Parameters<typeof store.saveSession>[0]) {
      // Everything after the claim fails: the database went away.
      if (state.break === "save" && (await store.getSession(session.id))?.finalizedAt) {
        throw new Error("connection terminated");
      }
      return store.saveSession(session);
    },
  };
  const engine = createReceptionistEngine({
    store: wrapped,
    configs: () => state.configs,
    brain: createRuleBrain(),
    clock,
    notifier: {
      ...real,
      async deliverSummary(...args: Parameters<typeof real.deliverSummary>) {
        if (state.break === "notify") throw new Error("isolate stopped");
        return real.deliverSummary(...args);
      },
    },
    async onFinalized(_session, _config, run) {
      hooks.push(run.firstRun);
      if (state.break === "hooks") throw new Error("crm unavailable");
    },
    ...(opts.line ? { lookupUnloadedLine: opts.line } : {}),
    onFailure: (f) => void failures.push(f),
  });
  const service = createAgentCallService({
    store: wrapped,
    finalize: engine.finalizeSession,
    notifyTransferFailed: async () => {},
    clock,
  });
  return { config, store, sms, emails, failures, hooks, state, engine, service };
}

const REPORT = {
  callId: "call-recovery-1",
  fromE164: CALLER,
  language: "fr" as const,
  durationSeconds: 90,
  endReason: "completed" as const,
  slots: { callerName: "Marie", issue: "Dégât d'eau au sous-sol" },
  transcript: [
    { speaker: "agent" as const, text: "Bonjour, ici Nord Plomberie." },
    { speaker: "caller" as const, text: "J'ai un dégât d'eau au sous-sol" },
  ],
};

describe("a call's follow-up survives a server that stops halfway (REC-04)", () => {
  for (const where of ["save", "notify", "hooks"] as const) {
    it(`is finished by the scheduled tick after a failure at: ${where}`, async () => {
      const r = rig();
      r.state.break = where;
      const first = await r.service.report(r.config, REPORT);
      assert.ok(first?.finalizedAt, "the call itself is saved, so the agent need not repeat it");
      assert.equal((await r.store.getSession(first!.id))?.followUp?.status, "pending");

      r.state.break = null;
      // A lease of 5 minutes, or a pause of 1: both are over.
      r.state.now += 6 * MINUTE;
      const tick = await r.engine.tick();
      assert.equal(tick.resumed, 1);
      const done = await r.store.getSession(first!.id);
      assert.equal(done?.followUp?.status, "done");
      assert.match(done?.summary?.issue ?? "", /Dégât d'eau/);
      assert.ok(r.sms.sent.length >= 1, "the owner is told");
      assert.ok(done!.notifications.some((n) => n.ok));
      if (where !== "save") assert.equal(r.sms.sent.length, 1, "and told once");

      r.state.now += 60 * MINUTE;
      assert.equal((await r.engine.tick()).resumed, 0, "nothing is left to do");
    });
  }

  it("lets a side effect that is not repeat-safe run on the first attempt only", async () => {
    const r = rig();
    r.state.break = "hooks";
    await r.service.report(r.config, REPORT);
    r.state.break = null;
    r.state.now += 2 * MINUTE;
    await r.engine.tick();
    assert.deepEqual(r.hooks, [true, false]);
  });

  it("does not start work someone else is doing", async () => {
    const r = rig();
    const reports = await Promise.all([1, 2, 3].map(() => r.service.report(r.config, REPORT).catch(() => null)));
    assert.ok(reports.some((s) => s?.finalizedAt));
    await r.service.report(r.config, REPORT);
    assert.equal(r.sms.sent.length, 1, "one text, however often the report is repeated");
    assert.deepEqual(r.hooks, [true]);
  });

  it("waits for a line that is not loaded instead of losing the call", async () => {
    const r = rig();
    r.state.configs = [];
    const saved = await r.service.report(r.config, REPORT);
    assert.equal(r.sms.sent.length, 0);
    r.state.configs = [r.config];
    r.state.now += 2 * MINUTE;
    await r.engine.tick();
    assert.equal(r.sms.sent.length, 1);
    assert.equal((await r.store.getSession(saved!.id))?.followUp?.status, "done");
  });

  it("gives up after its attempts, with one incident that does not call the receptionist offline", async () => {
    const r = rig();
    r.state.break = "notify";
    const saved = await r.service.report(r.config, REPORT);
    for (let i = 0; i < 40; i += 1) {
      r.state.now += 60 * MINUTE;
      await r.engine.tick();
    }
    assert.equal((await r.store.getSession(saved!.id))?.followUp?.status, "failed");
    const incidents = r.failures.filter((f) => f.errorCode === "CALL_FOLLOW_UP_FAILED");
    assert.equal(incidents.length, 1);
    assert.equal(incidents[0].clientAccountId, undefined);
  });

  it("one call that cannot be finished never blocks the others", async () => {
    const r = rig();
    for (const n of [1, 2]) await r.service.recordDraft(r.config, { ...REPORT, callId: `call-stale-${n}` });
    const [bad] = await r.store.listStaleUnfinalized("2099-01-01T00:00:00Z", 10);
    const get = r.store.getSession;
    let blocked = 0;
    const engine = createReceptionistEngine({
      store: {
        ...r.store,
        getSession: async (id) => {
          if (id === bad.id) {
            blocked += 1;
            throw new Error("bad row");
          }
          return get(id);
        },
      },
      configs: () => [r.config],
      brain: createRuleBrain(),
      notifier: createReceptionistNotifier({ sms: r.sms }),
      clock: { now: () => new Date(r.state.now + 45 * MINUTE) },
    });
    assert.equal((await engine.tick()).finalized, 1);
    assert.ok(blocked > 0);
  });
});

describe("a call whose agent died is closed from its last draft (VOICE-006)", () => {
  it("saves the call without telling anyone, then the sweep sends the message", async () => {
    const r = rig();
    assert.equal(await r.service.recordDraft(r.config, { ...REPORT, endReason: undefined }), true);
    let call = (await r.store.listSessions({}))[0];
    assert.equal(call.finalizedAt, undefined);
    assert.equal(r.sms.sent.length, 0);

    r.state.now += 45 * MINUTE;
    await r.engine.tick();
    call = (await r.store.listSessions({}))[0];
    assert.equal(call.outcome, "message_taken", "not a hang-up: the request was taken");
    assert.equal(r.sms.sent.length, 1);
    assert.equal(call.endedAt, "2026-12-31T15:00:00.000Z", "ended when it was last heard of");
  });

  it("the final report replaces the draft, and a late draft cannot undo it", async () => {
    const r = rig();
    await r.service.recordDraft(r.config, { ...REPORT, transcript: REPORT.transcript.slice(0, 1), durationSeconds: 12 });
    const done = await r.service.report(r.config, REPORT);
    assert.equal(done?.turns.length, 2);
    assert.equal(done?.durationSeconds, 90);
    assert.equal(done?.activity?.draft, undefined);
    assert.equal(await r.service.recordDraft(r.config, { ...REPORT, slots: { issue: "autre" } }), false);
    assert.match((await r.store.getSession(done!.id))?.slots.issue ?? "", /Dégât d'eau/);
  });

  it("completes a call the sweep already closed from a draft, without a second alert", async () => {
    const r = rig();
    await r.service.recordDraft(r.config, { ...REPORT, transcript: REPORT.transcript.slice(0, 1), durationSeconds: 12 });
    r.state.now += 45 * MINUTE;
    await r.engine.tick();
    const late = await r.service.report(r.config, REPORT);
    assert.equal(late?.turns.length, 2);
    assert.equal(late?.durationSeconds, 90);
    assert.equal(r.sms.sent.length, 1);
  });

  it("keeps no transcript for a business that saves none", async () => {
    const r = rig({ config: { ...makeConfig(), saveCallTranscripts: false } });
    await r.service.recordDraft(r.config, REPORT);
    const call = (await r.store.listSessions({}))[0];
    assert.deepEqual(call.turns, []);
    assert.match(call.slots.issue ?? "", /Dégât/);
  });
});

describe("a voicemail always reaches the business it was left for (REC-01)", () => {
  const TO = "+15145550000";
  const call = { callSid: "CA_vm_1", fromE164: CALLER, toE164: TO };
  const recording = { ...call, recordingUrl: "https://rec.example/RE1", durationSeconds: 42 };
  const found = (off: boolean) => async (): Promise<UnloadedLine> => ({ kind: "found", config: makeConfig(), off });

  for (const off of [true, false]) {
    it(`is saved and sent when the line is ${off ? "switched off" : "not loaded"}`, async () => {
      const r = rig({ line: found(off) });
      r.state.configs = [];
      const plan = await r.engine.startCall(call);
      assert.ok(plan.verbs.some((v) => v.verb === "record"));
      assert.equal(plan.sessionId, null);
      const thanks = await r.engine.handleUnlinkedVoicemail(recording);
      assert.ok(thanks.verbs.some((v) => v.verb === "say"));
      const [saved, ...rest] = await r.store.listSessions({});
      assert.equal(rest.length, 0, "one call, one record");
      assert.equal(saved.recordingUrl, recording.recordingUrl);
      assert.equal(saved.outcome, "voicemail");
      assert.equal(r.sms.sent.length, 1, "one call, one alert");
      await r.engine.handleUnlinkedVoicemail(recording);
      await r.engine.handleCallStatus({ callSid: call.callSid, callStatus: "completed" });
      assert.equal(r.sms.sent.length, 1, "a repeated webhook or the call's end sends nothing");
      assert.equal(r.failures.length, 0);
    });

    it(`announces a call with no message once, at its end (${off ? "off" : "not loaded"})`, async () => {
      const r = rig({ line: found(off) });
      r.state.configs = [];
      await r.engine.startCall(call);
      assert.equal(r.sms.sent.length, 0, "not before the caller has had their say");
      assert.equal(await r.engine.mayStillGetVoicemail(call.callSid), true);
      await r.engine.handleCallStatus({ callSid: call.callSid, callStatus: "completed" });
      assert.equal(r.sms.sent.length, 1);
      await r.engine.handleUnlinkedVoicemail(recording);
      await r.engine.handleCallStatus({ callSid: call.callSid, callStatus: "completed" });
      assert.equal(r.sms.sent.length, 1);
    });

    it(`still announces a call whose end is never reported (${off ? "off" : "not loaded"})`, async () => {
      const r = rig({ line: found(off) });
      r.state.configs = [];
      await r.engine.startCall(call);
      await r.engine.tick();
      assert.equal(r.sms.sent.length, 0);
      r.state.now += 31 * 60_000;
      await r.engine.tick();
      await r.engine.tick();
      assert.equal(r.sms.sent.length, 1);
    });
  }

  it("is linked afterwards when the database was down as the call came in", async () => {
    let up = false;
    const r = rig({
      line: async () => {
        if (!up) throw new Error("connect ECONNREFUSED");
        return { kind: "found", config: makeConfig(), off: false };
      },
    });
    r.state.configs = [];
    const plan = await r.engine.startCall(call);
    assert.ok(plan.verbs.some((v) => v.verb === "record"));
    assert.equal((await r.store.listSessions({})).length, 0);
    up = true;
    await r.engine.handleUnlinkedVoicemail(recording);
    const [saved] = await r.store.listSessions({});
    assert.equal(saved.outcome, "voicemail");
    assert.equal(saved.fromE164, CALLER);
    assert.equal(r.sms.sent.length, 1);
  });

  it("opens an incident when no business can be found for a recording", async () => {
    const r = rig({ line: async () => { throw new Error("down"); } });
    r.state.configs = [];
    await r.engine.handleUnlinkedVoicemail(recording);
    assert.deepEqual(r.failures.map((f) => f.errorCode), ["VOICEMAIL_NOT_LINKED"]);
  });

  it("invites no message nobody would hear", async () => {
    for (const kind of ["unknown", "inactive"] as const) {
      const r = rig({ line: async () => ({ kind }) });
      r.state.configs = [];
      const plan = await r.engine.startCall(call);
      assert.ok(!plan.verbs.some((v) => v.verb === "record"), kind);
      assert.equal(plan.verbs.at(-1)?.verb, "hangup");
      assert.deepEqual(
        r.failures.map((f) => f.errorCode),
        kind === "unknown" ? ["UNKNOWN_DIALED_NUMBER"] : [],
      );
    }
  });

  it("records nothing for a business that switched recording off", async () => {
    const config = { ...makeConfig(), callRecordingEnabled: false };
    const r = rig({ line: async () => ({ kind: "found", config, off: true }) });
    r.state.configs = [];
    const plan = await r.engine.startCall(call);
    assert.ok(!plan.verbs.some((v) => v.verb === "record"));
    assert.equal((await r.store.listSessions({})).length, 1, "the call is still on record");
  });

  it("never sends a second alert for a message that arrives after the first", async () => {
    const r = rig({ config: makeConfig({ notifications: [{ type: "email", to: "o@example.com" }] }) });
    const plan = await r.engine.startCall(call);
    await r.engine.handleCallStatus({ callSid: call.callSid, callStatus: "completed", durationSeconds: 30 });
    await r.engine.handleVoicemail({ sessionId: plan.sessionId!, callSid: call.callSid, recordingUrl: "https://rec.example/RE2" });
    const [saved] = await r.store.listSessions({});
    assert.equal(saved.outcome, "voicemail");
    assert.equal(saved.recordingUrl, "https://rec.example/RE2");
    assert.equal(r.emails.length, 1, "one call, one alert");
  });

  it("puts a message that arrives during the wait into the one alert", async () => {
    const r = rig({ config: makeConfig({ notifications: [{ type: "email", to: "o@example.com" }] }) });
    const plan = await r.engine.startCall(call);
    let pauses = 0;
    await waitForVoicemail(r.engine, call.callSid, async () => {
      pauses += 1;
      await r.engine.handleVoicemail({ sessionId: plan.sessionId!, callSid: call.callSid, recordingUrl: "https://rec.example/RE3" });
    });
    assert.equal(pauses, 1, "it stops waiting once the message is there");
    await r.engine.handleCallStatus({ callSid: call.callSid, callStatus: "completed", durationSeconds: 30 });
    const [saved] = await r.store.listSessions({});
    assert.equal(saved.summary?.outcome, "voicemail");
    assert.equal(r.emails.length, 1);
  });

  it("does not wait for a message the business never records, and gives up in time", async () => {
    const off = rig({ config: { ...makeConfig(), callRecordingEnabled: false } });
    await off.engine.startCall(call);
    let pauses = 0;
    const pause = async () => { pauses += 1; };
    await waitForVoicemail(off.engine, call.callSid, pause);
    assert.equal(pauses, 0);
    const on = rig({});
    await on.engine.startCall(call);
    await waitForVoicemail(on.engine, call.callSid, pause);
    assert.equal(pauses, VOICEMAIL_WAIT_MS / 1000);
  });
});

const client = {
  ...demoClientAccount({ id: "client_a", contractorDisplayName: "Nord Plomberie", smsFromNumber: "+14385597100" }),
  humanReviewPhone: undefined,
};
client.technicianRoster = client.technicianRoster.map((t, i) => ({ ...t, phone: `+1438559701${i}` }));
const PROD = { NODE_ENV: "production" } as NodeJS.ProcessEnv;
const NUMBER = "+14385597100";

function savedSettings(over: Record<string, unknown> = {}) {
  return profileSettingsSchema.parse({
    emergencyTransferE164: "+14385597003",
    fallbackTransferE164: "+14385597004",
    notifySmsE164: "+14385597005",
    ...over,
  });
}
const profileOf = (settings: ReturnType<typeof savedSettings>) => ({
  organizationId: "org_a",
  phoneNumberE164: NUMBER,
  activated: true,
  settings,
  updatedAt: "2026-12-31T00:00:00Z",
});

describe("a plan or settings change never stops a live line (REC-02)", () => {
  const long = {
    notifyEmail: "o@example.com",
    businessFacts: "mot ".repeat(490),
    knowledge: { additionalInstructions: "regle ".repeat(330), services: ["Plomberie"] },
  };
  const variants: [string, Record<string, unknown>][] = [
    ["text alerts only", {}],
    ["longest notes and rules", long],
    ["longest notes, text alerts only", { ...long, notifyEmail: undefined }],
    ["the line's own number as a transfer target", { fallbackTransferE164: NUMBER }],
  ];
  const plans: PlanId[] = ["receptionist", "professional", "essential"].filter(
    (plan) => voiceCapabilitiesForOrganization({ plan: plan as PlanId }).voice,
  ) as PlanId[];
  const switches = [{}, { callTransfer: false }, { appointmentBooking: false }];

  it("has at least two plans with voice to check", () => assert.ok(plans.length >= 2, String(plans)));

  for (const [name, over] of variants) {
    for (const plan of plans) {
      it(`${plan}: ${name}`, () => {
        for (const features of switches) {
          const result = loadableProfileConfig(profileOf(savedSettings(over)), {
            client,
            env: PROD,
            capabilities: voiceCapabilitiesForOrganization({ plan, features }),
          });
          assert.ok(result.ok, JSON.stringify(result));
          const { config } = result;
          assert.equal(config.enabled, true);
          assert.ok(config.notifications.length > 0, "somebody is still told about calls");
          assert.ok((config.businessFacts?.length ?? 0) <= 4000);
          assert.match(config.businessFacts ?? "", /Never invent services[^\n]*\.$/, "the closing rule survives");
          assert.notEqual(config.fallbackTransferE164, NUMBER, "never rings itself");
        }
      });
    }
  }

  it("changes nothing for settings that still fit, and still refuses them at save time otherwise", () => {
    const good = profileOf(savedSettings({ notifyEmail: "o@example.com" }));
    const ctx = { client, env: PROD, capabilities: voiceCapabilitiesForOrganization({ plan: "professional" }) };
    const loaded = loadableProfileConfig(good, ctx);
    const saved = validateProfile(good, ctx);
    assert.ok(loaded.ok && saved.ok);
    assert.equal(loaded.degraded, undefined);
    assert.deepEqual(loaded.config, saved.config);
    assert.equal(validateProfile(profileOf(savedSettings({ fallbackTransferE164: NUMBER })), ctx).ok, false);
  });

  it("reports the reduced line once loaded, and answers it", async () => {
    const profiles = createMemoryProfileStore();
    await profiles.saveSettings("org_a", savedSettings({ fallbackTransferE164: NUMBER }), "t");
    await profiles.setActivation("org_a", { phoneNumberE164: NUMBER, activated: true }, "t");
    const degraded: string[] = [];
    const skipped: string[] = [];
    const configs = await loadProfileConfigs({
      profiles,
      getOrganization: async () => ({ id: "org_a", status: "active", plan: "professional", missedCallClientId: "client_a" }),
      getClient: async () => client,
      env: PROD,
      onSkip: (_id, reason) => void skipped.push(reason),
      onDegraded: (_id, issues) => void degraded.push(issues[0].message),
    });
    assert.equal(configs.length, 1);
    assert.deepEqual(skipped, []);
    assert.match(degraded[0], /transfer loop/);
  });
});

describe("a server that has just started (REC-03, REC-01) — real routes", () => {
  const SECRET = "s3cret-s3cret";
  const saved = { ...process.env };
  const undo: (() => void)[] = [];
  beforeEach(async () => {
    process.env.MISSED_CALL_OPS_SECRET = SECRET;
    delete process.env.RECEPTIONIST_CONFIG_JSON;
    resetReceptionistRuntimeForTests();
    const saas = getSaasStore();
    const missed = getMissedCallReadStore();
    const { getOrganization } = saas;
    const { getClient } = missed;
    saas.getOrganization = (async () => ({ id: "org_a", status: "active", plan: "professional", missedCallClientId: "client_a", features: {} })) as never;
    missed.getClient = async () => client;
    undo.push(() => {
      saas.getOrganization = getOrganization;
      missed.getClient = getClient;
    });
    const { profileStore } = getReceptionistRuntime();
    await profileStore.saveSettings("org_a", savedSettings(), "t");
    await profileStore.setActivation("org_a", { phoneNumberE164: NUMBER, activated: true }, "t");
  });
  afterEach(() => {
    while (undo.length) undo.pop()!();
    setPrivacyStoreForTests(undefined);
    process.env = { ...saved };
    resetReceptionistRuntimeForTests();
  });

  const agent = (handler: typeof reportRoute, body: unknown) =>
    handler(
      new NextRequest("http://localhost/api/receptionist/agent/x", {
        method: "POST",
        headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  const twilio = (step: string, form: Record<string, string>) =>
    twilioStep(
      new NextRequest(`http://localhost/api/twilio/voice/receptionist/${step}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(form).toString(),
      }),
      { params: Promise.resolve({ step }) },
    );
  const body = { number: NUMBER, callId: "call-cold-1", language: "fr", from: CALLER, slots: { issue: "fuite" } };
  const form = { CallSid: "CA0123456789abcdef0123456789abcdef", From: CALLER, To: NUMBER };

  /** Another request is in the middle of loading the profiles. */
  function slowFirstLoad() {
    const { profileStore } = getReceptionistRuntime();
    const real = profileStore.listActivatedProfiles.bind(profileStore);
    let first = true;
    profileStore.listActivatedProfiles = async () => {
      if (first) {
        first = false;
        await new Promise((r) => setTimeout(r, 400));
      }
      return real();
    };
    return getReceptionistRuntime().refresh(false);
  }

  it("accepts a report while another request is still loading the lines", async () => {
    const loading = slowFirstLoad();
    assert.equal((await agent(reportRoute, body)).status, 200);
    await loading;
  });

  it("answers a call while another request is still loading the lines", async () => {
    const loading = slowFirstLoad();
    const xml = await (await twilio("incoming", form)).text();
    assert.match(xml, /Nord Plomberie/);
    assert.doesNotMatch(xml, /problème technique/);
    await loading;
  });

  it("says 503, not 404, when the lines cannot be read: the agent then tries again", async () => {
    getReceptionistRuntime().profileStore.listActivatedProfiles = async () => {
      throw Object.assign(new Error("down"), { code: "ECONNREFUSED" });
    };
    const res = await agent(reportRoute, body);
    assert.equal(res.status, 503);
    assert.equal(res.headers.get("retry-after"), "5");
  });

  it("stores a draft, and still answers 404 for a number nobody owns", async () => {
    const res = await agent(draftRoute, body);
    assert.deepEqual(await res.json(), { ok: true, saved: true });
    assert.equal((await agent(draftRoute, { ...body, number: "+14165550199" })).status, 404);
    const [call] = await getReceptionistRuntime().store.listSessions({});
    assert.equal(call.finalizedAt, undefined);
  });

  it("keeps the voicemail left on a line its owner switched off", async () => {
    const privacy = createMemoryPrivacyStore();
    await privacy.update({
      organizationId: "org_a",
      actorUserId: "t",
      expectedVersion: 0,
      patch: { callRecordingEnabled: true },
      at: new Date().toISOString(),
      auditId: "aud_t",
    });
    setPrivacyStoreForTests(privacy);
    const runtime = getReceptionistRuntime();
    await runtime.profileStore.deactivate("org_a", "t");
    const xml = await (await twilio("incoming", form)).text();
    assert.match(xml, /<Record /);
    await twilio("voicemail", { ...form, RecordingUrl: "https://rec.example/RE1", RecordingDuration: "12" });
    const [call, ...rest] = await runtime.store.listSessions({});
    assert.equal(rest.length, 0);
    assert.equal(call.configId, "rc_org_org_a");
    assert.equal(call.outcome, "voicemail");
    assert.equal(call.recordingUrl, "https://rec.example/RE1");
  });

  it("never records on such a line when the owner has recording off, but logs the call", async () => {
    const runtime = getReceptionistRuntime();
    await runtime.profileStore.deactivate("org_a", "t");
    const xml = await (await twilio("incoming", form)).text();
    assert.doesNotMatch(xml, /<Record /);
    assert.match(xml, /<Say/);
    const calls = await runtime.store.listSessions({});
    assert.deepEqual(calls.map((c) => c.configId), ["rc_org_org_a"]);
  });
});
