import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  transferDraft,
  transferPatch,
} from "../../src/components/app/transfer-draft";
import { demoClientAccount } from "../../src/product/missed-call/fixtures";
import { createMemorySmsPort } from "../../src/product/missed-call/twilio";
import { reportSchema } from "../../src/product/receptionist/agent-api";
import { createAgentCallService } from "../../src/product/receptionist/agent-calls";
import { buildAgentConfig } from "../../src/product/receptionist/agent-config";
import { patchAiReceptionistSettings } from "../../src/product/receptionist/ai-receptionist-service";
import { createRuleBrain } from "../../src/product/receptionist/brain-rules";
import { toCallRow } from "../../src/product/receptionist/call-history-view";
import { createReceptionistEngine } from "../../src/product/receptionist/engine";
import { createReceptionistNotifier } from "../../src/product/receptionist/notifications";
import { ownerCallEmail } from "../../src/product/receptionist/owner-call-alert";
import {
  applyVoicePlanLimits,
  lockedVoiceSettingChanges,
  voiceCapabilitiesForPlan,
} from "../../src/product/receptionist/plan-limits";
import {
  buildProfileConfig,
  defaultProfileSettings,
  profileSettingsSchema,
  validateProfile,
} from "../../src/product/receptionist/profile";
import { createMemoryProfileStore } from "../../src/product/receptionist/profile-store";
import { createMemoryReceptionistStore } from "../../src/product/receptionist/store";

/** Human call transfer: the owner's settings, what the agent gets, what it reports. */

const ORG = "org_transfer";
const OWN = "+14385597100";
const [MAIN, B1, B2, B3] = ["+14389957350", "+14389957351", "+14389957352", "+14389957353"];
const OPEN = new Date("2026-10-28T15:00:00Z"); // Wednesday, 11:00 in Toronto
const client = demoClientAccount({ id: "client_transfer", contractorDisplayName: "Nord Plomberie" });

const settings = (transferSettings: Record<string, unknown> = {}, rest = {}) =>
  profileSettingsSchema.parse({ transferSettings, notifyEmail: "owner@example.com", ...rest });

function configFor(transferSettings: Record<string, unknown>) {
  return buildProfileConfig(
    {
      organizationId: ORG,
      phoneNumberE164: OWN,
      activated: true,
      settings: settings(transferSettings),
      updatedAt: "2026-12-17T00:00:00Z",
    },
    { client },
  );
}

let flag: string | undefined;
beforeEach(() => {
  flag = process.env.LAUNCH_ENABLE_CALL_TRANSFER;
  process.env.LAUNCH_ENABLE_CALL_TRANSFER = "1";
});
afterEach(() => {
  if (flag === undefined) delete process.env.LAUNCH_ENABLE_CALL_TRANSFER;
  else process.env.LAUNCH_ENABLE_CALL_TRANSFER = flag;
});

describe("transfer settings reach the voice agent", () => {
  it("is warm unless the owner chose cold", () => {
    assert.equal(defaultProfileSettings().transferSettings.mode, "warm");
    assert.equal(buildAgentConfig(configFor({ primaryTransferE164: MAIN }), OPEN).transferMode, "warm");
    const cold = buildAgentConfig(
      configFor({ primaryTransferE164: MAIN, mode: "cold", confirmSeconds: 60, timeoutSeconds: 20 }),
      OPEN,
    );
    assert.equal(cold.transferMode, "cold");
    assert.equal(cold.transferConfirmSeconds, 60);
    assert.equal(cold.transferRingSeconds, 20);
  });

  it("sends every backup number once, in order, never the main one again", () => {
    const out = buildAgentConfig(
      configFor({
        primaryTransferE164: MAIN,
        secondaryTransferE164: B1,
        additionalTransferE164s: [B1, B2],
      }),
      OPEN,
    );
    assert.equal(out.backupTransferE164, B1);
    assert.deepEqual(out.backupTransferE164s, [B1, B2]);
  });

  it("refuses bad numbers and too many backups", () => {
    for (const additionalTransferE164s of [["911"], ["+19005551234"], [B1, B2, B3]]) {
      assert.equal(
        profileSettingsSchema.safeParse({ transferSettings: { additionalTransferE164s } }).success,
        false,
      );
    }
  });

  it("gives a plan without transfers no number at all", () => {
    const limited = applyVoicePlanLimits(
      configFor({ primaryTransferE164: MAIN, secondaryTransferE164: B1, additionalTransferE164s: [B2] }),
      { ...voiceCapabilitiesForPlan("growth"), transfer: false, emergencyRouting: false },
    );
    const out = buildAgentConfig(limited, OPEN);
    assert.equal(out.transferE164, null);
    assert.equal(out.emergencyTransferE164, null);
    assert.deepEqual(out.backupTransferE164s, []);
  });

  it("tells the agent, per plan and launch flag, whether a person may be reached", () => {
    // Saved numbers stay in an Essential owner's settings after a downgrade (legacy
    // data): the plan, never the saved settings, decides what the agent may ring.
    const saved = { primaryTransferE164: MAIN, secondaryTransferE164: B1 };
    const agentFor = (plan: "essential" | "professional") =>
      buildAgentConfig(
        buildProfileConfig(
          {
            organizationId: ORG,
            phoneNumberE164: OWN,
            activated: true,
            settings: settings(saved, { emergencyTransferE164: B2 }),
            updatedAt: "2026-12-17T00:00:00Z",
          },
          { client, capabilities: voiceCapabilitiesForPlan(plan) },
        ),
        OPEN,
      );
    const cases = [
      { flagOn: true, plan: "professional", allowed: true },
      { flagOn: true, plan: "essential", allowed: false },
      { flagOn: false, plan: "professional", allowed: false },
      { flagOn: false, plan: "essential", allowed: false },
    ] as const;
    for (const { flagOn, plan, allowed } of cases) {
      if (flagOn) process.env.LAUNCH_ENABLE_CALL_TRANSFER = "1";
      else delete process.env.LAUNCH_ENABLE_CALL_TRANSFER;
      const out = agentFor(plan);
      const label = `${plan}, flag ${flagOn ? "on" : "off"}`;
      assert.equal(out.transferAllowed, allowed, label);
      assert.equal(out.transferE164, allowed ? MAIN : null, label);
      assert.equal(out.emergencyTransferE164, allowed ? B2 : null, label);
      assert.deepEqual(out.backupTransferE164s, allowed ? [B1] : [], label);
      assert.match(
        out.instructions,
        allowed ? /transfer_to_human/ : /Never offer to transfer/,
        label,
      );
    }
  });

  it("sends no transferAllowed for a config built without a plan (agent keeps its old behaviour)", () => {
    const out = buildAgentConfig(configFor({ primaryTransferE164: MAIN }), OPEN);
    assert.equal("transferAllowed" in out, false);
  });

  it("cannot be granted by saved settings or config JSON", () => {
    const sneaky = profileSettingsSchema.parse({
      transferSettings: { primaryTransferE164: MAIN },
      transferEntitled: true,
      transferAllowed: true,
    } as Record<string, unknown>);
    const limited = buildProfileConfig(
      {
        organizationId: ORG,
        phoneNumberE164: OWN,
        activated: true,
        settings: sneaky,
        updatedAt: "2026-12-17T00:00:00Z",
      },
      { client, capabilities: voiceCapabilitiesForPlan("essential") },
    );
    assert.equal(buildAgentConfig(limited, OPEN).transferAllowed, false);
  });

  it("stays off while transfers are not launched, and a backup number cannot be added", () => {
    delete process.env.LAUNCH_ENABLE_CALL_TRANSFER;
    assert.deepEqual(
      lockedVoiceSettingChanges("professional", settings(), settings({ additionalTransferE164s: [B2] })),
      ["AI_CALL_TRANSFER"],
    );
  });

  it("refuses a backup number that is the receptionist's own line", () => {
    const checked = validateProfile(
      {
        organizationId: ORG,
        phoneNumberE164: OWN,
        activated: true,
        settings: settings({ primaryTransferE164: MAIN, additionalTransferE164s: [OWN] }),
        updatedAt: "2026-12-17T00:00:00Z",
      },
      { client },
    );
    assert.equal(checked.ok, false);
    assert.equal(!checked.ok && checked.issues[0].field, "transferSettings.additionalTransferE164s.0");
  });
});

describe("the settings form", () => {
  const all = { transfer: true, emergencyRouting: true };

  it("round-trips what the owner saved", async () => {
    const saved = settings({ primaryTransferE164: MAIN, secondaryTransferE164: B1 });
    const draft = transferDraft(saved);
    assert.deepEqual([draft.mode, draft.primary, draft.backups], ["warm", MAIN, [B1]]);
    const patch = transferPatch(
      { ...draft, mode: "cold", backups: ["", ` ${B2} `, B1, MAIN], hours: "business_hours" },
      saved,
      all,
    );
    assert.equal(patch.transferSettings.secondaryTransferE164, B2);
    assert.deepEqual(patch.transferSettings.additionalTransferE164s, [B1]);

    const profiles = createMemoryProfileStore();
    const result = await patchAiReceptionistSettings(profiles, {
      organizationId: ORG,
      client,
      role: "owner",
      plan: "professional",
      userEmail: "owner@example.com",
      body: patch,
    });
    assert.ok(result.ok, JSON.stringify(result));
    assert.deepEqual(transferDraft(result.profile.settings).backups, [B2, B1]);
    assert.equal(result.profile.settings.transferSettings.mode, "cold");
    assert.equal(result.profile.settings.transferSettings.transferHours, "business_hours");
  });

  it("changes nothing the plan does not include", () => {
    const saved = settings(
      { primaryTransferE164: MAIN, mode: "cold", additionalTransferE164s: [B2] },
      { emergencyTransferE164: B3 },
    );
    const draft = { ...transferDraft(saved), primary: B1, emergency: B1, backups: [], mode: "warm" as const };
    const patch = transferPatch(draft, saved, { transfer: false, emergencyRouting: false });
    const after = profileSettingsSchema.parse({ ...saved, ...patch });
    assert.equal(JSON.stringify(after.transferSettings), JSON.stringify(saved.transferSettings));
    assert.equal(after.emergencyTransferE164, B3);
  });
});

describe("what the agent reports", () => {
  const base = { callId: "call-transfer1", fromE164: "+15145559876", language: "fr" as const };

  function setup(alertPhones: string[] = []) {
    const base = configFor({ primaryTransferE164: MAIN });
    const config = alertPhones.length
      ? {
          ...base,
          mutedNotificationChannels: [],
          notifications: [
            ...alertPhones.map((toE164) => ({ type: "sms" as const, toE164 })),
            { type: "email" as const, to: "owner@example.com" },
          ],
        }
      : base;
    const store = createMemoryReceptionistStore();
    const clock = { now: () => OPEN };
    const sms = createMemorySmsPort();
    const emails: string[] = [];
    const engine = createReceptionistEngine({
      store,
      configs: () => [config],
      brain: createRuleBrain(),
      notifier: createReceptionistNotifier({
        sms,
        sendEmail: async (input) => {
          emails.push(input.toEmail);
          return { sent: true };
        },
      }),
      clock,
    });
    const alerts: string[] = [];
    const service = createAgentCallService({
      store,
      finalize: engine.finalizeSession,
      notifyTransferFailed: async (_client, id) => void alerts.push(id),
      clock,
    });
    return { config, service, alerts, sms, emails };
  }

  const attempt = (outcome: string, extra = {}) => ({
    targetName: "General line",
    mechanism: "warm" as const,
    reason: "caller_request" as const,
    at: "2026-10-28T15:00:00+00:00",
    outcome,
    seconds: 12,
    ...extra,
  });

  it("accepts the agent's report and refuses a malformed attempt", () => {
    const body = {
      number: OWN,
      callId: base.callId,
      language: "fr",
      transfer: { targetName: "General line", completed: false, attempts: [attempt("voicemail")] },
      callback: { preferredTime: "demain matin" },
    };
    assert.equal(reportSchema.safeParse(body).success, true);
    body.transfer.attempts = [attempt("<b>not an outcome</b>")];
    assert.equal(reportSchema.safeParse(body).success, false);
  });

  it("keeps every attempt, then the talk time, on one call", async () => {
    const { service, alerts, config } = setup();
    const call = await service.report(config, {
      ...base,
      transfer: {
        targetName: "Backup line",
        completed: true,
        answerConfirmed: true,
        mechanism: "warm",
        attempts: [attempt("timeout"), attempt("connected", { targetName: "Backup line" })],
      },
      durationSeconds: 60,
      endReason: "completed",
    });
    assert.equal(call?.outcome, "transferred");
    assert.deepEqual(
      call?.transfers.map((t) => [t.targetName, t.status, t.answerConfirmed, t.failure]),
      [
        ["General line", "no_answer", false, "timeout"],
        ["Backup line", "completed", true, undefined],
      ],
    );
    assert.equal(alerts.length, 0);
    // A person took it: the owner is not told to call the customer back.
    assert.match(call?.summary?.nextStep ?? "", /Aucun rappel/);

    const talk = { ...base, transfer: { completed: true, talkSeconds: 184 } };
    const later = await service.report(config, talk);
    assert.equal(later?.id, call?.id);
    assert.equal(later?.transfers.length, 2);
    assert.equal(later?.transfers[1].talkSeconds, 184);
    const again = await service.report(config, { ...base, transfer: { completed: true, talkSeconds: 999 } });
    assert.equal(again?.transfers[1].talkSeconds, 184);
  });

  it("turns a failed transfer into a callback the owner sees", async () => {
    const { service, alerts, config } = setup();
    const call = await service.report(config, {
      ...base,
      slots: { callerName: "Marie Tremblay" },
      transfer: {
        targetName: "General line",
        completed: false,
        attempts: [attempt("declined"), attempt("busy", { sipStatus: 486 }), attempt("voicemail")],
      },
      callback: { preferredTime: "demain matin", reason: "soumission" },
      endReason: "completed",
    });
    assert.ok(call);
    assert.equal(call.outcome, "message_taken");
    assert.deepEqual(call.transfers.map((t) => t.status), ["failed", "busy", "failed"]);
    assert.equal(alerts.length, 1);
    assert.match(call.summary?.nextStep ?? "", /demain matin/);
    assert.deepEqual(toCallRow(call).callbackRequest, {
      preferredTime: "demain matin",
      reason: "soumission",
    });
    const email = ownerCallEmail(config, call, call.summary!, "owner@example.com");
    assert.match(JSON.stringify(email.sections), /demain matin \(soumission\)/);
  });

  it("does not text the call alert to the phone that just took the call", async () => {
    // 2026-12-18: the owner's alert phone was also the transfer line, and each
    // transferred call ended with a "new call, call back" text to that phone.
    const { service, config, sms, emails } = setup([MAIN, B3]);
    const call = await service.report(config, {
      ...base,
      transfer: {
        targetName: "General line",
        completed: true,
        answerConfirmed: true,
        mechanism: "warm",
        attempts: [attempt("connected", { phone: MAIN })],
      },
      durationSeconds: 60,
      endReason: "completed",
    });
    assert.equal(call?.transfers[0].phoneE164, MAIN);
    assert.deepEqual(sms.sent.map((m) => m.toE164), [B3]);
    assert.match(sms.sent[0].body, /équipe/i);
    assert.deepEqual(emails, ["owner@example.com"]);
    assert.ok(!call?.notifications.some((d) => d.to === "•••7350"));
  });

  it("still texts the line that was rung when nobody there accepted", async () => {
    const { service, config, sms } = setup([MAIN]);
    await service.report(config, {
      ...base,
      transfer: {
        targetName: "General line",
        completed: false,
        attempts: [attempt("declined", { phone: MAIN })],
      },
      endReason: "completed",
    });
    assert.deepEqual(sms.sent.map((m) => m.toE164), [MAIN]);
  });

  it("accepts the rung line in a report only as a phone number", () => {
    const body = {
      number: OWN,
      callId: base.callId,
      language: "fr",
      transfer: { targetName: "x", completed: true, attempts: [attempt("connected", { phone: MAIN })] },
    };
    assert.equal(reportSchema.safeParse(body).success, true);
    body.transfer.attempts = [attempt("connected", { phone: "call me maybe" })];
    assert.equal(reportSchema.safeParse(body).success, false);
  });

  it("still reads an older agent, which sends only the result", async () => {
    const { service, config } = setup();
    const call = await service.report(config, {
      ...base,
      transfer: { targetName: "General line", completed: false },
      endReason: "completed",
    });
    assert.deepEqual(call?.transfers.map((t) => t.status), ["failed"]);
  });
});
