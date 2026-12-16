/**
 * Wave 1 verification: the voice agent's server path (availability, book,
 * report) against the REAL scheduling service, phone scheduler, call engine and
 * owner notifier, all in memory. Offline and deterministic: no network, no
 * model. What this cannot prove (a real calendar provider, a real call, a real
 * inbox) is listed in docs/receptionist/WAVE-1-VERIFICATION.md.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BusinessNotifyInput } from "../../src/lib/business-notifications";
import { renderBusinessNotifyEmail } from "../../src/lib/business-notifications";
import { classifyUrgency, statedUrgency } from "../../src/product/missed-call/urgency";
import { createMemorySmsPort } from "../../src/product/missed-call/twilio";
import { createAgentCallService } from "../../src/product/receptionist/agent-calls";
import { createRuleBrain } from "../../src/product/receptionist/brain-rules";
import { parseReceptionistConfig } from "../../src/product/receptionist/config";
import { createReceptionistEngine } from "../../src/product/receptionist/engine";
import { createReceptionistNotifier } from "../../src/product/receptionist/notifications";
import { createPhoneScheduler } from "../../src/product/receptionist/phone-booking";
import { createMemoryReceptionistStore } from "../../src/product/receptionist/store";
import type { ReceptionistConfig } from "../../src/product/receptionist/types";
import {
  createSchedulingService,
  createSimulatedCalendar,
  type CalendarPort,
} from "../../src/product/scheduling/service";
import { createMemorySchedulingStore } from "../../src/product/scheduling/store";

// Wednesday 2026-10-21, 10:00 in Toronto (EDT). Daylight saving ends Sunday 2026-11-01.
const NOW = new Date("2026-10-21T14:00:00Z");
const CALLER = "+15145559876";
const OTHER_CALLER = "+15145558888";
const OWNER_EMAIL = "owner@plomberie-test.ca";

function makeConfig(over: Record<string, unknown> = {}): ReceptionistConfig {
  return parseReceptionistConfig({
    id: "rc_wave1",
    clientAccountId: "client_a",
    phoneNumberE164: "+15145550000",
    businessName: "Nord Plomberie",
    languages: ["fr", "en"],
    defaultLanguage: "fr",
    notifications: [
      { type: "sms", toE164: "+15145550304" },
      { type: "email", to: OWNER_EMAIL },
    ],
    phoneBooking: true,
    ...over,
  });
}

/** One business per config, keyed by its client account: a tenant's own calendar. */
function world(opts: { calendar?: CalendarPort; configs?: ReceptionistConfig[] } = {}) {
  const configs = opts.configs ?? [makeConfig()];
  const schedulingStore = createMemorySchedulingStore();
  const scheduling = createSchedulingService({
    store: schedulingStore,
    now: () => NOW,
    calendar: async () => opts.calendar ?? createSimulatedCalendar(),
    scheduleNotices: async () => {},
    notify: async () => {},
  });
  const orgOf = (config: ReceptionistConfig) => `org_${config.clientAccountId}`;
  const phone = createPhoneScheduler({
    scheduling: async () => scheduling,
    findOrganizationId: async (config) => orgOf(config),
  });
  const store = createMemoryReceptionistStore();
  const sms = createMemorySmsPort();
  const emails: BusinessNotifyInput[] = [];
  const clock = { now: () => NOW };
  const engine = createReceptionistEngine({
    store,
    configs: () => configs,
    brain: createRuleBrain(),
    notifier: createReceptionistNotifier({
      sms,
      sendEmail: async (input) => {
        emails.push(input);
        return { sent: true };
      },
      clock: clock.now,
    }),
    clock,
  });
  const service = createAgentCallService({
    store,
    scheduler: phone,
    finalize: engine.finalizeSession,
    clock,
  });
  return { config: configs[0]!, configs, scheduling, orgOf, service, store, sms, emails };
}

const details = {
  callerName: "Marie Tremblay",
  callbackE164: CALLER,
  serviceAddress: "12 rue des Pins, Laval",
};

function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const original = console.error;
  console.error = () => {};
  return fn().finally(() => {
    console.error = original;
  });
}

/* -------------------------------------------------------------------------- */
/* Skill 01 — calendar availability                                           */
/* -------------------------------------------------------------------------- */

describe("wave 1 / 01: a mostly free 14-day calendar", () => {
  async function fourteenDays() {
    const w = world();
    const org = w.orgOf(w.config);
    const rules = await w.scheduling.getRules(org);
    await w.scheduling.saveRules({
      ...rules,
      maxAdvanceDays: 14,
      // Monday 26 October is a holiday.
      holidays: ["2026-10-26"],
    });
    // Thursday 22 October is fully taken in the owner's calendar.
    await w.scheduling.syncBusy(org, [
      { startAt: "2026-10-22T04:00:00Z", endAt: "2026-10-23T04:00:00Z" },
    ]);
    return w;
  }

  it("lists every open weekday of the period, and only those", async () => {
    const w = await fourteenDays();
    const result = await w.service.availability(w.config, {
      callId: "call-days",
      fromE164: CALLER,
      language: "fr",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const dates = result.days.map((d) => d.date);
    for (const expected of [
      "2026-10-21", // today, after the 2-hour notice
      "2026-10-23",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-11-02",
      "2026-11-03",
    ]) {
      assert.ok(dates.includes(expected), `${expected} is open and listed (got ${dates.join(", ")})`);
    }
    for (const closed of ["2026-10-22", "2026-10-24", "2026-10-25", "2026-10-26", "2026-10-31", "2026-11-01"]) {
      assert.ok(!dates.includes(closed), `${closed} is busy, a weekend or a holiday`);
    }
    assert.ok(dates.every((d) => d <= "2026-11-04"), "nothing past the 14-day booking period");
    assert.deepEqual([...dates].sort(), dates, "in calendar order");
    assert.equal(new Set(dates).size, dates.length, "each day once");
  });

  it("keeps local opening hours across the daylight-saving change", async () => {
    const w = await fourteenDays();
    const result = await w.service.availability(w.config, {
      callId: "call-dst",
      fromE164: CALLER,
      language: "fr",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const before = result.days.find((d) => d.date === "2026-10-27")!;
    const after = result.days.find((d) => d.date === "2026-11-02")!;
    assert.equal(before.first, "8 h", "8:00 local in EDT");
    assert.equal(after.first, "8 h", "still 8:00 local in EST, not 7:00");
    assert.equal(before.label, "mardi 27 octobre");
    assert.equal(after.label, "lundi 2 novembre");
  });

  it("a caller can ask for a later day and hears that day's times", async () => {
    const w = await fourteenDays();
    const later = await w.service.availability(w.config, {
      callId: "call-more",
      fromE164: CALLER,
      language: "en",
      preferredTime: "next Tuesday morning",
    });
    assert.equal(later.ok, true);
    if (!later.ok) return;
    assert.equal(later.matchesRequest, true);
    assert.ok(later.offers.length > 0);
    assert.ok(
      later.offers.every((o) => o.startAt.startsWith("2026-10-27")),
      `Tuesday 27 only (got ${later.offers.map((o) => o.startAt).join(", ")})`,
    );
  });
});

describe("wave 1 / 01: a calendar failure is never 'no availability'", () => {
  function calcom(answer: () => Promise<{ ok: true; starts: string[] } | { error: string }>) {
    const port: CalendarPort = {
      ...createSimulatedCalendar(),
      kind: "calcom",
      connected: true,
      listSlots: answer,
    };
    return port;
  }

  for (const error of ["rate_limited_429", "unauthorized_401", "timeout"]) {
    it(`the provider answering ${error} reads as 'unavailable', never 'no_openings'`, async () => {
      const w = world({ calendar: calcom(async () => ({ error })) });
      await w.scheduling.setCalendarMode(w.orgOf(w.config), "calcom");
      const result = await quietly(() =>
        w.service.availability(w.config, { callId: `call-${error}`, fromE164: CALLER, language: "fr" }),
      );
      assert.deepEqual(result, { ok: false, reason: "unavailable" });
    });
  }

  it("a provider that throws reads as 'unavailable' too", async () => {
    const w = world({
      calendar: calcom(async () => {
        throw new Error("socket hang up");
      }),
    });
    await w.scheduling.setCalendarMode(w.orgOf(w.config), "calcom");
    const result = await quietly(() =>
      w.service.availability(w.config, { callId: "call-throw", fromE164: CALLER, language: "fr" }),
    );
    assert.deepEqual(result, { ok: false, reason: "unavailable" });
  });

  it("a provider that answers 'no starts' is the only way to hear no openings", async () => {
    const w = world({ calendar: calcom(async () => ({ ok: true, starts: [] })) });
    await w.scheduling.setCalendarMode(w.orgOf(w.config), "calcom");
    const result = await w.service.availability(w.config, {
      callId: "call-empty",
      fromE164: CALLER,
      language: "fr",
    });
    assert.deepEqual(result, { ok: false, reason: "no_openings" });
  });
});

describe("wave 1 / 01: one business cannot read or book another's calendar", () => {
  it("each tenant's availability comes from its own calendar, and a call id cannot cross over", async () => {
    const a = makeConfig();
    const b = makeConfig({ id: "rc_other", clientAccountId: "client_b", phoneNumberE164: "+15145550001" });
    const w = world({ configs: [a, b] });
    // Business B is fully busy for the whole period; business A is free.
    await w.scheduling.syncBusy(w.orgOf(b), [
      { startAt: "2026-10-01T00:00:00Z", endAt: "2026-12-31T00:00:00Z" },
    ]);
    const forA = await w.service.availability(a, { callId: "call-a", fromE164: CALLER, language: "fr" });
    const forB = await w.service.availability(b, { callId: "call-b", fromE164: CALLER, language: "fr" });
    assert.equal(forA.ok, true, "A's calendar is free");
    assert.deepEqual(forB, { ok: false, reason: "no_openings" }, "B sees only its own busy calendar");
    await assert.rejects(
      w.service.availability(b, { callId: "call-a", fromE164: CALLER, language: "fr" }),
      /different receptionist/,
      "B cannot continue A's call",
    );
    if (!forA.ok) return;
    await assert.rejects(
      w.service.book(b, { callId: "call-a", language: "fr", startAt: forA.offers[0]!.startAt, ...details }),
      /different receptionist/,
      "nor book on it",
    );
    assert.equal((await w.scheduling.list(w.orgOf(b))).length, 0);
  });
});

/* -------------------------------------------------------------------------- */
/* Skill 02 — booking                                                         */
/* -------------------------------------------------------------------------- */

describe("wave 1 / 02: booking through the voice agent's endpoint", () => {
  async function firstOffer(w: ReturnType<typeof world>, callId: string) {
    const result = await w.service.availability(w.config, { callId, fromE164: CALLER, language: "fr" });
    assert.equal(result.ok, true);
    if (!result.ok) throw new Error("no offer");
    return result.offers[0]!.startAt;
  }

  it("two callers who pick the same time at the same moment: exactly one is booked", async () => {
    const w = world();
    const startAt = await firstOffer(w, "call-one");
    await firstOffer(w, "call-two");
    const [one, two] = await Promise.all([
      w.service.book(w.config, { callId: "call-one", language: "fr", startAt, ...details }),
      w.service.book(w.config, {
        callId: "call-two",
        language: "fr",
        startAt,
        ...details,
        callerName: "Luc Gagnon",
        callbackE164: OTHER_CALLER,
      }),
    ]);
    const statuses = [one.status, two.status].sort();
    assert.deepEqual(statuses, ["confirmed", "taken"]);
    const loser = one.status === "taken" ? one : two;
    if (loser.status === "taken") {
      assert.ok(loser.offers.every((o) => o.startAt !== startAt), "the taken time is not offered again");
    }
    const appointments = await w.scheduling.list(w.orgOf(w.config));
    assert.equal(appointments.filter((a) => a.status === "confirmed").length, 1);
    assert.equal(appointments.length, 1, "the loser left nothing behind");
  });

  it("the same tool call delivered twice at once books one appointment", async () => {
    const w = world();
    const startAt = await firstOffer(w, "call-dup");
    const input = { callId: "call-dup", language: "fr" as const, startAt, ...details };
    const [a, b] = await Promise.all([w.service.book(w.config, input), w.service.book(w.config, input)]);
    const again = await w.service.book(w.config, input);
    const ids = [a, b, again].map((r) => (r.status === "confirmed" ? r.appointmentId : r.status));
    assert.equal(new Set(ids).size, 1, `one appointment for every delivery (got ${ids.join(", ")})`);
    assert.equal(a.status, "confirmed");
    assert.equal((await w.scheduling.list(w.orgOf(w.config))).length, 1);
  });

  it("a calendar that refuses the write is never presented as booked, on the line or in the recap", async () => {
    const w = world({ calendar: createSimulatedCalendar(true) });
    const startAt = await firstOffer(w, "call-fail");
    const result = await quietly(() =>
      w.service.book(w.config, { callId: "call-fail", language: "fr", startAt, ...details }),
    );
    assert.notEqual(result.status, "confirmed");
    assert.equal(
      (await w.scheduling.list(w.orgOf(w.config))).filter((a) => a.status === "confirmed").length,
      0,
    );
    const session = await w.service.report(w.config, {
      callId: "call-fail",
      fromE164: CALLER,
      language: "fr",
      slots: { issue: "chauffe-eau" },
      transcript: [
        { speaker: "caller", text: "Jeudi matin, c'est parfait." },
        { speaker: "agent", text: "Parfait, c'est réservé pour jeudi." },
      ],
      endReason: "completed",
    });
    assert.notEqual(session!.outcome, "appointment_booked", "the transcript's claim is not believed");
    const flat = JSON.stringify(w.emails);
    assert.doesNotMatch(flat, /confirmé dans le calendrier|confirmed in the calendar/i);
    assert.match(flat, /pas réservé|not booked/i);
  });

  it("rejects a time that is not a date and books nothing", async () => {
    const w = world();
    await firstOffer(w, "call-bad");
    const result = await w.service.book(w.config, {
      callId: "call-bad",
      language: "en",
      startAt: "Thursday morning",
      ...details,
    });
    assert.deepEqual(result, { status: "error", reason: "invalid_time" });
    assert.equal((await w.scheduling.list(w.orgOf(w.config))).length, 0);
  });
});

/* -------------------------------------------------------------------------- */
/* Skill 06 — the owner's recap                                               */
/* -------------------------------------------------------------------------- */

describe("wave 1 / 06: recap email", () => {
  it("escapes everything the caller said, and only the owner receives it", async () => {
    const w = world();
    await w.service.report(w.config, {
      callId: "call-xss",
      fromE164: CALLER,
      language: "en",
      intent: "service_request",
      slots: {
        callerName: `<script>alert("x")</script>Eve`,
        callbackE164: CALLER,
        issue: `<img src=x onerror=alert(1)> leak`,
        serviceAddress: `12 "Main" St <b>`,
        email: "attacker@evil.test",
      },
      transcript: [{ speaker: "caller", text: "<iframe src=//evil.test></iframe>" }],
      endReason: "completed",
    });
    assert.equal(w.emails.length, 1);
    assert.deepEqual(
      w.emails.map((e) => e.toEmail),
      [OWNER_EMAIL],
      "a caller-supplied address is shown, never mailed",
    );
    const html = renderBusinessNotifyEmail(w.emails[0]!);
    // No live tag: what the caller said is shown as text only.
    assert.doesNotMatch(html, /<script|<img|<iframe|<b>/i);
    assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;Eve/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; leak/);
  });

  it("booked and urgent: both stated, no transfer section, and one recap however often it is reported", async () => {
    const w = world();
    const offers = await w.service.availability(w.config, { callId: "call-recap", fromE164: CALLER, language: "fr" });
    assert.equal(offers.ok, true);
    if (!offers.ok) return;
    const booked = await w.service.book(w.config, {
      callId: "call-recap",
      language: "fr",
      startAt: offers.offers[0]!.startAt,
      ...details,
    });
    assert.equal(booked.status, "confirmed");
    const report = {
      callId: "call-recap",
      fromE164: CALLER,
      language: "fr" as const,
      slots: { issue: "Chauffe-eau qui fuit" },
      urgency: { level: "urgent" as const, reason: "C'est quand même urgent" },
      transfer: { targetName: "Ligne générale", completed: false },
      transcript: [{ speaker: "caller" as const, text: "C'est quand même urgent" }],
      endReason: "completed" as const,
    };
    await Promise.all([w.service.report(w.config, report), w.service.report(w.config, report)]);
    await w.service.report(w.config, report);
    assert.equal(w.emails.length, 1, "one recap");
    const flat = JSON.stringify(w.emails[0]);
    assert.match(flat, /Urgent/);
    assert.match(flat, /C'est quand même urgent/);
    assert.match(flat, /confirmé dans le calendrier/i);
    assert.doesNotMatch(flat, /transf|Ligne générale/i);
  });

  it("a short call with nothing in it fabricates nothing", async () => {
    const w = world();
    const session = await w.service.report(w.config, {
      callId: "call-short",
      fromE164: CALLER,
      language: "en",
      slots: {},
      transcript: [],
      durationSeconds: 3,
      endReason: "caller_hung_up",
    });
    assert.ok(session);
    assert.notEqual(session!.outcome, "appointment_booked");
    const flat = JSON.stringify(w.emails);
    assert.doesNotMatch(flat, /Marie|Tremblay|rue des Pins|Booked and confirmed/);
  });
});

/* -------------------------------------------------------------------------- */
/* Skill 05 — urgency on the server (SMS receptionist and the Gather backup)  */
/* -------------------------------------------------------------------------- */

describe("wave 1 / 05: server urgency triggers", () => {
  const critical = (text: string) =>
    classifyUrgency({ issueDescription: text, rubric: [] }).classification.level === "critical";

  it("the Québec 'pas le feu' means no rush, not a fire", () => {
    for (const said of ["Il n'y a pas le feu", "Y'a pas le feu, c'est pour une estimation", "il n'y a pas de feu"]) {
      assert.equal(critical(said), false, said);
    }
    assert.equal(statedUrgency("Y'a pas le feu")?.level, "routine");
    // The idiom is removed, real danger in the same sentence still counts.
    assert.equal(critical("Y'a pas le feu mais il y a de la fumée"), true);
    assert.equal(critical("La maison est en feu"), true);
  });

  it("a flooded basement in French is critical, like in English", () => {
    for (const said of ["Le sous-sol est inondé", "La cave est inondée", "My basement is flooding"]) {
      assert.equal(critical(said), true, said);
    }
  });

  it("direct danger in both languages stays critical", () => {
    for (const said of ["I smell gas", "Fuite de gaz dans la cuisine", "There's smoke in the basement", "Des étincelles sortent du panneau électrique"]) {
      assert.equal(critical(said), true, said);
    }
  });

  it("ordinary requests stay routine", () => {
    for (const said of ["I'd like a quote for a new water heater", "Estimation pour une salle de bain"]) {
      assert.equal(critical(said), false, said);
    }
  });
});
