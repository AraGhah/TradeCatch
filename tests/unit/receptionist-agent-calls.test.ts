import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cleanSlots,
  createAgentCallService,
} from "../../src/product/receptionist/agent-calls";
import type {
  OpenSlot,
  OpeningsResult,
  ReceptionistScheduler,
  ReserveResult,
} from "../../src/product/receptionist/booking";
import { createRuleBrain } from "../../src/product/receptionist/brain-rules";
import { parseReceptionistConfig } from "../../src/product/receptionist/config";
import { createReceptionistEngine } from "../../src/product/receptionist/engine";
import { createReceptionistNotifier } from "../../src/product/receptionist/notifications";
import { createMemoryReceptionistStore } from "../../src/product/receptionist/store";
import type { ReceptionistConfig } from "../../src/product/receptionist/types";
import { createMemorySmsPort } from "../../src/product/missed-call/twilio";

const OFFICE = "+15145550000";
const CALLER = "+15145559876";
const TZ = "America/Toronto";
// Wednesday 2026-10-21, 10:00 in Toronto (EDT).
const NOW = new Date("2026-10-21T14:00:00Z");

const slot = (startAt: string): OpenSlot => ({
  startAt,
  endAt: new Date(Date.parse(startAt) + 3_600_000).toISOString(),
});
// Thursday 9:00, Thursday 13:30, Friday 10:00 (Toronto).
const SLOTS = [
  slot("2026-10-22T13:00:00Z"),
  slot("2026-10-22T17:30:00Z"),
  slot("2026-10-23T14:00:00Z"),
];

function makeConfig(over: Record<string, unknown> = {}): ReceptionistConfig {
  return parseReceptionistConfig({
    id: "rc_test",
    clientAccountId: "client_test",
    phoneNumberE164: OFFICE,
    businessName: "Nord Plomberie",
    languages: ["fr", "en"],
    defaultLanguage: "fr",
    emergencyTransferE164: "+15145550302",
    fallbackTransferE164: "+15145550303",
    notifications: [{ type: "sms", toE164: "+15145550304" }],
    phoneBooking: true,
    ...over,
  });
}

function fakeScheduler(
  over: {
    openings?: (input: Parameters<ReceptionistScheduler["listOpenings"]>[0]) => Promise<OpeningsResult>;
    reserve?: (input: Parameters<ReceptionistScheduler["reserve"]>[0]) => Promise<ReserveResult>;
  } = {},
) {
  const calls = {
    openings: [] as Parameters<ReceptionistScheduler["listOpenings"]>[0][],
    reserve: [] as Parameters<ReceptionistScheduler["reserve"]>[0][],
  };
  const scheduler: ReceptionistScheduler = {
    async listOpenings(input) {
      calls.openings.push(input);
      return (
        over.openings?.(input) ?? {
          ok: true,
          timezone: TZ,
          service: { id: "svc_1", name: "Estimation" },
          slots: SLOTS,
        }
      );
    },
    async reserve(input) {
      calls.reserve.push(input);
      return (
        over.reserve?.(input) ?? {
          status: "confirmed",
          appointmentId: "apt_1",
          startAt: input.startAt,
        }
      );
    },
  };
  return { scheduler, calls };
}

function setup(
  opts: {
    config?: ReceptionistConfig;
    scheduler?: ReceptionistScheduler;
    alerts?: { clientAccountId: string; sessionId: string }[];
  } = {},
) {
  const config = opts.config ?? makeConfig();
  const store = createMemoryReceptionistStore();
  const sms = createMemorySmsPort();
  const clock = { now: () => NOW };
  const engine = createReceptionistEngine({
    store,
    configs: () => [config],
    brain: createRuleBrain(),
    notifier: createReceptionistNotifier({
      sms,
      sendEmail: async () => ({ sent: true }),
    }),
    clock,
  });
  const alerts = opts.alerts ?? [];
  const service = createAgentCallService({
    store,
    scheduler: opts.scheduler,
    finalize: engine.finalizeSession,
    notifyTransferFailed: async (clientAccountId, sessionId) => {
      alerts.push({ clientAccountId, sessionId });
    },
    clock,
  });
  return { service, store, sms, config };
}

const base = { callId: "call-abc123", fromE164: CALLER, language: "fr" as const };
const details = {
  callerName: "Marie Tremblay",
  callbackE164: CALLER,
  serviceAddress: "12 rue des Pins, Laval",
};

describe("voice agent — availability", () => {
  it("rejects a call ID already used by another business", async () => {
    const { service, config } = setup({ scheduler: fakeScheduler().scheduler });
    await service.availability(config, base);
    const other = makeConfig({ id: "another_line", clientAccountId: "another_client" });
    await assert.rejects(service.availability(other, base), /different receptionist/);
  });

  it("returns real openings with spoken labels in the call language", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    const result = await service.availability(config, {
      ...base,
      preferredTime: "jeudi matin",
      issue: "chauffe-eau",
      serviceAddress: "12 rue des Pins",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.timezone, TZ);
    assert.equal(result.serviceId, "svc_1");
    assert.equal(result.matchesRequest, true);
    assert.equal(result.offers[0]!.startAt, "2026-10-22T13:00:00Z");
    assert.equal(result.offers[0]!.label, "jeudi 22 octobre à 9 h");
    for (const offer of result.offers) {
      assert.ok(SLOTS.some((s) => s.startAt === offer.startAt), "only scheduler times are offered");
    }
    assert.equal(calls.openings[0]!.language, "fr");
    assert.equal(calls.openings[0]!.issue, "chauffe-eau");
  });

  it("speaks the labels in English when the call is in English", async () => {
    const { scheduler } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    const result = await service.availability(config, { ...base, language: "en" });
    assert.equal(result.ok, true);
    if (result.ok) assert.match(result.offers[0]!.label, /^Thursday, October 22 at /);
  });

  it("is off unless the owner enabled phone booking", async () => {
    const { scheduler, calls } = fakeScheduler();
    const off = setup({ scheduler, config: makeConfig({ phoneBooking: false }) });
    assert.deepEqual(await off.service.availability(off.config, base), {
      ok: false,
      reason: "booking_disabled",
    });
    const none = setup({});
    assert.deepEqual(await none.service.availability(none.config, base), {
      ok: false,
      reason: "booking_disabled",
    });
    assert.equal(calls.openings.length, 0);
  });

  it("says so when there are no openings, never inventing one", async () => {
    const { scheduler } = fakeScheduler({
      openings: async () => ({ ok: true, timezone: TZ, service: { name: "Estimation" }, slots: [] }),
    });
    const { service, config } = setup({ scheduler });
    assert.deepEqual(await service.availability(config, base), {
      ok: false,
      reason: "no_openings",
    });
  });

  it("offers the next openings, honestly, when the wished day is full", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    // Nothing on Saturday: the answer says so and offers the real next openings.
    const result = await service.availability(config, { ...base, preferredTime: "samedi matin" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.matchesRequest, false);
    assert.ok(result.offers.length > 0);
    assert.equal(calls.openings.length, 1, "one lookup, never a second one in a row");
  });

  it("reads the whole booking period in ONE scheduler call (no chained waits)", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    await service.availability(config, { ...base, preferredTime: "jeudi à 14 h" });
    assert.equal(calls.openings.length, 1);
    assert.equal(calls.openings[0]!.until, undefined, "the scheduler applies the booking period");
    assert.equal(calls.openings[0]!.from.toISOString(), NOW.toISOString());
  });

  it("spreads the offers over several days and lists every open day", async () => {
    // Monday to Friday next week, four free times each day.
    const week: OpenSlot[] = [];
    for (let day = 26; day <= 30; day += 1) {
      for (const hour of [13, 14, 17, 19]) {
        week.push(slot(`2026-10-${day}T${hour}:00:00Z`));
      }
    }
    const { scheduler } = fakeScheduler({
      openings: async () => ({ ok: true, timezone: TZ, service: { name: "Visite" }, slots: week }),
    });
    const { service, config } = setup({ scheduler });
    const result = await service.availability(config, base);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const offerDays = new Set(result.offers.map((o) => o.startAt.slice(0, 10)));
    assert.equal(offerDays.size, result.offers.length, "one offer per day, not three on Monday");
    assert.equal(result.days.length, 5, "every open day of the period is returned");
    assert.deepEqual(
      result.days.map((d) => d.label),
      ["lundi 26 octobre", "mardi 27 octobre", "mercredi 28 octobre", "jeudi 29 octobre", "vendredi 30 octobre"],
    );
    assert.equal(result.days[0]!.first, "9 h");
    assert.equal(result.days[0]!.last, "15 h");
    assert.equal(result.days[0]!.count, 4);
  });

  it("keeps a wished day's times on that day", async () => {
    const { scheduler } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    const result = await service.availability(config, { ...base, preferredTime: "jeudi" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.matchesRequest, true);
    assert.ok(result.offers.every((o) => o.startAt.startsWith("2026-10-22")));
  });

  it("answers within its budget when the calendar hangs, instead of letting the agent time out", async () => {
    const { scheduler } = fakeScheduler({ openings: () => new Promise(() => {}) });
    const { service, config } = setup({ scheduler });
    const started = Date.now();
    assert.deepEqual(await service.availability(config, base), { ok: false, reason: "unavailable" });
    assert.ok(Date.now() - started < 8_500, "one budget, under the agent's 9 s wait");
  });

  it("passes the scheduler's reason through", async () => {
    const { scheduler } = fakeScheduler({
      openings: async () => ({ ok: false, reason: "not_bookable" }),
    });
    const { service, config } = setup({ scheduler });
    assert.deepEqual(await service.availability(config, base), {
      ok: false,
      reason: "not_bookable",
    });
  });

  it("reports an unavailable calendar instead of throwing", async () => {
    const { scheduler } = fakeScheduler({
      openings: async () => {
        throw new Error("calendar down");
      },
    });
    const { service, config } = setup({ scheduler });
    const originalError = console.error;
    console.error = () => {};
    try {
      assert.deepEqual(await service.availability(config, base), {
        ok: false,
        reason: "unavailable",
      });
    } finally {
      console.error = originalError;
    }
  });
});

describe("voice agent — booking", () => {
  it("confirms only when the scheduler confirmed, and records it on the call", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, store, config } = setup({ scheduler });
    const result = await service.book(config, {
      ...base,
      ...details,
      startAt: "2026-10-22T13:00:00Z",
      serviceId: "svc_1",
      serviceName: "Estimation",
      timezone: TZ,
    });
    assert.deepEqual(result, {
      status: "confirmed",
      appointmentId: "apt_1",
      startAt: "2026-10-22T13:00:00.000Z",
      label: "jeudi 22 octobre à 9 h",
    });
    assert.equal(
      calls.reserve[0]!.idempotencyKey,
      "rca:call-abc123:2026-10-22T13:00:00.000Z",
      "a repeated tool call cannot book twice",
    );
    assert.equal(calls.reserve[0]!.callbackE164, CALLER);
    const session = (await store.getSessionByCallSid("lk_call-abc123"))!;
    assert.equal(session.booking?.status, "booked");
    assert.equal(session.outcome, "appointment_booked");
    assert.equal(session.slots.callerName, "Marie Tremblay");
  });

  it("accepts the LiveKit agent's checked address as is and keeps the problem with the booking", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, store, config } = setup({ scheduler });
    // Exactly what agents/receptionist/address.py formats for a confirmed address.
    const formatted = "1230 rue Saint-Denis, #4, Montréal, QC H2X 1Y4";
    const result = await service.book(config, {
      ...base,
      callerName: "Marie Tremblay",
      callbackE164: CALLER,
      serviceAddress: formatted,
      strictAddress: true,
      issue: "Le chauffe-eau du sous-sol fuit depuis ce matin.",
      startAt: "2026-10-22T13:00:00Z",
    });
    assert.equal(result.status, "confirmed");
    assert.equal(calls.reserve[0]!.serviceAddress, formatted);
    const session = (await store.getSessionByCallSid("lk_call-abc123"))!;
    assert.equal(session.slots.issue, "Le chauffe-eau du sous-sol fuit depuis ce matin.");
  });

  it("refuses to book an incomplete address in strict mode and says which part is missing", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    const result = await service.book(config, {
      ...base,
      callerName: "Marie Tremblay",
      callbackE164: CALLER,
      serviceAddress: "rue Saint-Denis, Montréal",
      strictAddress: true,
      startAt: "2026-10-22T13:00:00Z",
    });
    assert.equal(result.status, "missing_details");
    assert.ok(result.status === "missing_details" && result.address?.missing?.includes("street_number"));
    assert.equal(calls.reserve.length, 0);
  });

  it("asks for missing details without touching the calendar", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    const result = await service.book(config, {
      ...base,
      startAt: "2026-10-22T13:00:00Z",
      callerName: "Marie",
      callbackE164: "not-a-number",
    });
    assert.deepEqual(result, {
      status: "missing_details",
      missing: ["callback number", "service address"],
    });
    assert.equal(calls.reserve.length, 0);
  });

  it("offers alternatives when the time was just taken, and books nothing", async () => {
    const { scheduler } = fakeScheduler({
      reserve: async () => ({ status: "conflict", alternatives: [SLOTS[1]!, SLOTS[2]!] }),
    });
    const { service, store, config } = setup({ scheduler });
    const result = await service.book(config, { ...base, ...details, startAt: SLOTS[0]!.startAt });
    assert.equal(result.status, "taken");
    if (result.status !== "taken") return;
    assert.deepEqual(
      result.offers.map((o) => o.startAt),
      [SLOTS[1]!.startAt, SLOTS[2]!.startAt],
    );
    const session = await store.getSessionByCallSid("lk_call-abc123");
    assert.equal(session?.booking, undefined);
  });

  it("never reports a booking when the scheduler fails or times out", async () => {
    const original = console.error;
    console.error = () => {};
    try {
      for (const reserve of [
        async (): Promise<ReserveResult> => ({ status: "error" }),
        async (): Promise<ReserveResult> => {
          throw new Error("boom");
        },
      ]) {
        const { scheduler } = fakeScheduler({ reserve });
        const { service, store, config } = setup({ scheduler });
        const result = await service.book(config, { ...base, ...details, startAt: SLOTS[0]!.startAt });
        assert.deepEqual(result, { status: "error", reason: "reserve_failed" });
        // The attempt is kept for the owner's recap, never as a booking.
        const booking = (await store.getSessionByCallSid("lk_call-abc123"))?.booking;
        assert.equal(booking?.status, "requested");
        assert.equal(booking?.fallbackReason, "reserve_failed");
        assert.equal(booking?.label, "jeudi 22 octobre à 9 h");
        assert.equal(booking?.appointmentId, undefined);
      }
    } finally {
      console.error = original;
    }
  });

  it("passes a plain request through as a request", async () => {
    const { scheduler } = fakeScheduler({
      reserve: async () => ({ status: "request", reason: "outside_hours" }),
    });
    const { service, store, config } = setup({ scheduler });
    assert.deepEqual(
      await service.book(config, { ...base, ...details, startAt: SLOTS[0]!.startAt }),
      { status: "request", reason: "outside_hours" },
    );
    assert.equal((await store.getSessionByCallSid("lk_call-abc123"))?.booking?.status, "requested");
  });

  it("a failed attempt never overwrites a booking already made on the call", async () => {
    let fail = false;
    const { scheduler } = fakeScheduler({
      reserve: async (input) =>
        fail ? { status: "error" } : { status: "confirmed", appointmentId: "apt_1", startAt: input.startAt },
    });
    const { service, store, config } = setup({ scheduler });
    await service.book(config, { ...base, ...details, startAt: SLOTS[0]!.startAt });
    fail = true;
    const original = console.error;
    console.error = () => {};
    try {
      await service.book(config, { ...base, ...details, startAt: SLOTS[1]!.startAt });
    } finally {
      console.error = original;
    }
    const booking = (await store.getSessionByCallSid("lk_call-abc123"))?.booking;
    assert.equal(booking?.status, "booked");
    assert.equal(booking?.appointmentId, "apt_1");
  });

  it("rejects a time that is not a date and a disabled booking line", async () => {
    const { scheduler, calls } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    assert.deepEqual(await service.book(config, { ...base, ...details, startAt: "tomorrow-ish" }), {
      status: "error",
      reason: "invalid_time",
    });
    const off = setup({ scheduler, config: makeConfig({ phoneBooking: false }) });
    assert.deepEqual(await off.service.book(off.config, { ...base, ...details, startAt: SLOTS[0]!.startAt }), {
      status: "request",
      reason: "booking_disabled",
    });
    assert.equal(calls.reserve.length, 0);
  });
});

describe("voice agent — the finished call", () => {
  const transcript = [
    { speaker: "caller" as const, text: "J'ai une fuite sous l'évier" },
    { speaker: "agent" as const, text: "Je prends votre demande." },
  ];

  it("becomes a normal call record with the usual summary and notifications", async () => {
    const { service, store, sms, config } = setup({});
    const session = await service.report(config, {
      ...base,
      intent: "service_request",
      slots: { ...details, issue: "fuite sous l'évier", preferredTime: "demain matin" },
      transcript,
      durationSeconds: 95,
      endReason: "completed",
    });
    assert.ok(session?.finalizedAt);
    assert.equal(session!.outcome, "message_taken");
    assert.equal(session!.status, "completed");
    assert.equal(session!.language, "fr");
    assert.equal(session!.durationSeconds, 95);
    assert.equal(session!.callerTurnCount, 1);
    assert.equal(session!.slots.callerName, "Marie Tremblay");
    assert.ok(session!.summary);
    assert.equal(sms.sent.length, 1);
    assert.match(sms.sent[0]!.body, /Marie Tremblay/);
    assert.equal((await store.listSessions({})).length, 1);
  });

  it("is safe to send twice: one record, one notification", async () => {
    const { service, store, sms, config } = setup({});
    const input = {
      ...base,
      slots: { ...details, issue: "fuite" },
      transcript,
      endReason: "completed" as const,
    };
    await Promise.all([service.report(config, input), service.report(config, input)]);
    await service.report(config, input);
    assert.equal((await store.listSessions({})).length, 1);
    assert.equal(sms.sent.length, 1);
  });

  it("calls it booked only when the book tool recorded it", async () => {
    const { scheduler } = fakeScheduler();
    const { service, config } = setup({ scheduler });
    await service.book(config, { ...base, ...details, startAt: SLOTS[0]!.startAt });
    const session = await service.report(config, {
      ...base,
      slots: { issue: "estimation" },
      transcript,
      endReason: "completed",
    });
    assert.equal(session!.outcome, "appointment_booked");
  });

  it("does not call it booked because the transcript says so", async () => {
    const { service, config } = setup({ scheduler: fakeScheduler().scheduler });
    const session = await service.report(config, {
      ...base,
      intent: "appointment",
      slots: { issue: "estimation", preferredTime: "jeudi matin" },
      transcript: [
        ...transcript,
        { speaker: "agent", text: "Parfait, votre rendez-vous est confirmé pour jeudi à 9 h." },
      ],
      endReason: "completed",
    });
    assert.notEqual(session!.outcome, "appointment_booked");
    assert.equal(session!.outcome, "appointment_requested");
    assert.equal(session!.booking, undefined);
  });

  it("records a completed transfer and an emergency", async () => {
    const { service, config } = setup({});
    const session = await service.report(config, {
      ...base,
      slots: { issue: "fuite de gaz" },
      transfer: { targetName: "Emergency", completed: true },
      emergency: true,
      endReason: "completed",
    });
    assert.equal(session!.outcome, "emergency_transferred");
    assert.equal(session!.urgency?.level, "critical");
    assert.equal(session!.transfers[0]?.status, "completed");
  });

  it("keeps a failed transfer as a failed transfer, not as a handoff", async () => {
    const { service, config } = setup({});
    const session = await service.report(config, {
      ...base,
      slots: { issue: "facture" },
      transfer: { targetName: "Billing", completed: false },
      endReason: "completed",
    });
    assert.equal(session!.outcome, "message_taken");
    assert.equal(session!.transfers[0]?.status, "failed");
  });

  it("alerts the owner once when a transfer failed, and never for a completed one", async () => {
    const alerts: { clientAccountId: string; sessionId: string }[] = [];
    const { service, config } = setup({ alerts });
    const failed = {
      ...base,
      callId: "call-xfer-fail",
      slots: { issue: "chauffage" },
      transfer: { targetName: "General line", completed: false, mechanism: "warm" as const },
      endReason: "completed" as const,
    };
    const session = await service.report(config, failed);
    await service.report(config, failed);
    assert.equal(alerts.length, 1, "a repeated report never alerts twice");
    assert.equal(alerts[0]?.sessionId, session!.id);
    assert.equal(alerts[0]?.clientAccountId, config.clientAccountId);

    await service.report(config, {
      ...base,
      callId: "call-xfer-ok",
      transfer: { targetName: "General line", completed: true, mechanism: "blind" },
      endReason: "completed",
    });
    assert.equal(alerts.length, 1);
  });

  it("keeps a REFER handoff apart from a confirmed human answer", async () => {
    const { service, config } = setup({});
    const refer = await service.report(config, {
      ...base,
      callId: "call-refer-1",
      transfer: { targetName: "General line", completed: true, mechanism: "blind" },
      endReason: "completed",
    });
    assert.equal(refer!.outcome, "transferred");
    assert.equal(refer!.transfers[0]?.answerConfirmed, false);
    assert.equal(refer!.transfers[0]?.mechanism, "blind");

    const warm = await service.report(config, {
      ...base,
      callId: "call-warm-1",
      transfer: { targetName: "General line", completed: true, answerConfirmed: true, mechanism: "warm" },
      endReason: "completed",
    });
    assert.equal(warm!.transfers[0]?.answerConfirmed, true);

    // An older agent sends neither field: still a transfer, never a confirmed answer.
    const legacy = await service.report(config, {
      ...base,
      callId: "call-legacy1",
      transfer: { targetName: "General line", completed: true },
      endReason: "completed",
    });
    assert.equal(legacy!.transfers[0]?.answerConfirmed, false);
    assert.equal(legacy!.transfers[0]?.mechanism, undefined);
  });

  it("marks a call with nothing in it as hung up, and an agent error as failed", async () => {
    const { service, config } = setup({});
    const empty = await service.report(config, { ...base, callId: "call-empty1", endReason: "caller_hung_up" });
    assert.equal(empty!.outcome, "caller_hung_up");
    const failed = await service.report(config, { ...base, callId: "call-failed", endReason: "error" });
    assert.equal(failed!.status, "failed");
  });

  it("keeps only the language of the call and never trusts a malformed number", async () => {
    const { service, config } = setup({});
    const session = await service.report(config, {
      ...base,
      language: "en",
      slots: { issue: "leak", callbackE164: "(514) 555-0199" },
    });
    assert.equal(session!.language, "en");
    assert.equal(session!.slots.callbackE164, undefined);
  });
});

describe("voice agent — slot cleaning", () => {
  it("trims, bounds and validates what the model supplied", () => {
    const slots = cleanSlots({
      callerName: `  ${"x".repeat(200)}  `,
      issue: "  fuite\n\n d'eau  ",
      callbackE164: "+15145550199",
      email: "marie@example.com",
      service: "",
    });
    assert.equal(slots.callerName!.length, 80);
    assert.equal(slots.issue, "fuite d'eau");
    assert.equal(slots.callbackE164, "+15145550199");
    assert.equal(slots.email, "marie@example.com");
    assert.equal("service" in slots, false);
    assert.deepEqual(cleanSlots(undefined), {});
    assert.equal(cleanSlots({ callbackE164: "514" }).callbackE164, undefined);
    assert.equal(
      cleanSlots({ issue: "y".repeat(5000) }).issue!.length,
      600,
    );
  });
});

describe("voice agent — report schema", () => {
  const body = {
    number: OFFICE,
    callId: "call-schema1",
    language: "fr" as const,
  };

  it("accepts the transfer's mechanism and answer confirmation", async () => {
    const { reportSchema } = await import("../../src/product/receptionist/agent-api");
    const parsed = reportSchema.parse({
      ...body,
      transfer: { targetName: "Emergency", completed: true, answerConfirmed: false, mechanism: "blind" },
    });
    assert.deepEqual(parsed.transfer, {
      targetName: "Emergency",
      completed: true,
      answerConfirmed: false,
      mechanism: "blind",
    });
  });

  it("lets the LiveKit agent ask for a strict address check on booking, and an older agent omit it", async () => {
    const { bookSchema } = await import("../../src/product/receptionist/agent-api");
    const booking = { ...body, startAt: "2026-10-22T13:00:00Z" };
    const strict = bookSchema.parse({ ...booking, strictAddress: true, issue: "Fuite" });
    assert.equal(strict.strictAddress, true);
    assert.equal(strict.issue, "Fuite");
    assert.equal(bookSchema.parse(booking).strictAddress, undefined);
  });

  it("still accepts an older agent's report, and refuses an unknown mechanism", async () => {
    const { reportSchema } = await import("../../src/product/receptionist/agent-api");
    assert.ok(reportSchema.safeParse({ ...body, transfer: { completed: false } }).success);
    assert.ok(
      !reportSchema.safeParse({ ...body, transfer: { completed: true, mechanism: "sip_trunk" } })
        .success,
    );
  });
});
