import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  businessHoursSchema,
  isOpenAt,
  type BusinessHours,
} from "../../src/product/business-hours/model";
import { lockedVoiceSettingChanges, selectableAnsweringModes } from "../../src/product/receptionist/plan-limits";
import { orgHasFeature } from "../../src/product/saas/entitlements";
import {
  aiScheduleSchema,
  coverageAt,
  overlappingRules,
  weeklyCoverage,
} from "../../src/product/telephony/coverage";
import type { AiCallMode, AiSchedule } from "../../src/product/telephony/types";
import { applyAiCallHandlingUpdate } from "../../src/product/telephony/ai-call-handling-service";
import { parsePhoneSettings } from "../../src/product/telephony/phone-settings";

const TZ = "America/Toronto";
const NINE_TO_FIVE: BusinessHours = { start: "09:00", end: "17:00", days: [1, 2, 3, 4, 5] };
/** Winter (EST) local time. 2026-01-05 is a Monday. */
const est = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`);
const at = (mode: AiCallMode, when: Date, schedule?: AiSchedule, hours = NINE_TO_FIVE) =>
  coverageAt({ mode, schedule, hours, timezone: TZ }, when);

describe("business hours", () => {
  it("reads per-day hours, closed days and closures", () => {
    const hours: BusinessHours = {
      ...NINE_TO_FIVE,
      days: [1, 2, 3, 4, 5, 6],
      byDay: { "6": { start: "10:00", end: "12:00" } },
      closures: [
        { date: "2026-01-06", label: "Inventory" },
        { date: "2026-01-07", hours: { start: "12:00", end: "14:00" } },
      ],
    };
    assert.equal(isOpenAt(hours, est("2026-01-05", "09:00"), TZ), true);
    assert.equal(isOpenAt(hours, est("2026-01-05", "17:00"), TZ), false);
    assert.equal(isOpenAt(hours, est("2026-01-06", "10:00"), TZ), false, "closure");
    assert.equal(isOpenAt(hours, est("2026-01-07", "10:00"), TZ), false, "reduced hours");
    assert.equal(isOpenAt(hours, est("2026-01-07", "13:00"), TZ), true);
    assert.equal(isOpenAt(hours, est("2026-01-10", "11:00"), TZ), true, "Saturday hours");
    assert.equal(isOpenAt(hours, est("2026-01-10", "13:00"), TZ), false);
    assert.equal(isOpenAt(hours, est("2026-01-11", "11:00"), TZ), false, "Sunday");
  });

  it("carries overnight hours into the next morning, but not into a closed date", () => {
    const night: BusinessHours = { start: "18:00", end: "06:00", days: [1] };
    assert.equal(isOpenAt(night, est("2026-01-05", "23:00"), TZ), true);
    assert.equal(isOpenAt(night, est("2026-01-06", "05:59"), TZ), true);
    assert.equal(isOpenAt(night, est("2026-01-06", "06:00"), TZ), false);
    assert.equal(isOpenAt(night, est("2026-01-05", "05:00"), TZ), false, "Sunday was closed");
    const closed = { ...night, closures: [{ date: "2026-01-06" }] };
    assert.equal(isOpenAt(closed, est("2026-01-06", "02:00"), TZ), false);
  });

  it("supports 24/7 and follows the wall clock through daylight saving changes", () => {
    const always: BusinessHours = { start: "00:00", end: "00:00", days: [0, 1, 2, 3, 4, 5, 6] };
    for (let hour = 0; hour < 24 * 7; hour += 5) {
      assert.equal(isOpenAt(always, new Date(Date.UTC(2026, 0, 4, hour)), TZ), true);
    }
    // Clocks move forward on 2026-03-08: 9 a.m. is 14:00 UTC before, 13:00 UTC after.
    assert.equal(isOpenAt(NINE_TO_FIVE, new Date("2026-03-06T13:30:00Z"), TZ), false);
    assert.equal(isOpenAt(NINE_TO_FIVE, new Date("2026-03-09T13:30:00Z"), TZ), true);
    // And back on 2026-11-01.
    assert.equal(isOpenAt(NINE_TO_FIVE, new Date("2026-10-30T13:30:00Z"), TZ), true);
    assert.equal(isOpenAt(NINE_TO_FIVE, new Date("2026-11-02T13:30:00Z"), TZ), false);
  });

  it("rejects impossible or repeated closure dates", () => {
    const parse = (closures: unknown) =>
      businessHoursSchema.safeParse({ ...NINE_TO_FIVE, closures }).success;
    assert.equal(parse([{ date: "2026-12-25", label: "Christmas" }]), true);
    assert.equal(parse([{ date: "2026-02-30" }]), false);
    assert.equal(parse([{ date: "2026-12-25" }, { date: "2026-12-25" }]), false);
  });
});

describe("coverage by answering mode", () => {
  const monday = est("2026-01-05", "10:00");
  const evening = est("2026-01-05", "20:00");
  const saturday = est("2026-01-10", "10:00");

  it("Essential backup: the phone rings first in hours, the AI answers the rest", () => {
    assert.equal(at("missed_calls_only", monday), "human_first");
    assert.equal(at("missed_calls_only", evening), "ai_immediate");
    assert.equal(at("missed_calls_only", saturday), "ai_immediate");
    const holiday = { ...NINE_TO_FIVE, closures: [{ date: "2026-01-05" }] };
    assert.equal(at("missed_calls_only", monday, undefined, holiday), "ai_immediate");
  });

  it("Professional modes", () => {
    assert.equal(at("ai_answers_all", monday), "ai_immediate");
    assert.equal(at("after_hours_only", monday), "human_only");
    assert.equal(at("after_hours_only", saturday), "ai_immediate");
    assert.equal(at("business_hours_only", monday), "ai_immediate");
    assert.equal(at("business_hours_only", evening), "human_only");
  });

  it("custom schedule: weekly rules, overnight rules and special dates", () => {
    const schedule: AiSchedule = {
      rules: [
        { days: [1, 2, 3, 4, 5], start: "09:00", end: "12:00", action: "ai_immediate" },
        { days: [5], start: "22:00", end: "03:00", action: "human_only" },
      ],
      otherwise: "human_first",
      dates: [{ date: "2026-01-05", action: "human_only" }],
    };
    assert.equal(at("custom_schedule", monday, schedule), "human_only", "special date wins");
    assert.equal(at("custom_schedule", est("2026-01-06", "10:00"), schedule), "ai_immediate");
    assert.equal(at("custom_schedule", est("2026-01-06", "12:00"), schedule), "human_first");
    assert.equal(at("custom_schedule", est("2026-01-10", "02:59"), schedule), "human_only");
    assert.equal(at("custom_schedule", est("2026-01-10", "03:00"), schedule), "human_first");
    assert.equal(at("custom_schedule", monday), "human_first", "never unanswered without a schedule");
  });

  it("finds overlaps across midnight, across the week and with a 24-hour rule", () => {
    const rule = (days: number[], start: string, end: string) => ({
      days,
      start,
      end,
      action: "ai_immediate" as const,
    });
    assert.deepEqual(overlappingRules([rule([1], "09:00", "12:00"), rule([1], "12:00", "17:00")]), []);
    assert.equal(overlappingRules([rule([1], "22:00", "03:00"), rule([2], "02:00", "05:00")]).length, 1);
    assert.equal(overlappingRules([rule([6], "22:00", "03:00"), rule([0], "01:00", "02:00")]).length, 1);
    assert.equal(overlappingRules([rule([3], "00:00", "00:00"), rule([3], "10:00", "11:00")]).length, 1);
    const parsed = aiScheduleSchema.safeParse({
      rules: [rule([1], "09:00", "12:00"), rule([1], "11:00", "13:00")],
      otherwise: "human_first",
    });
    assert.equal(parsed.success, false);
  });

  it("draws the week the same way it routes calls", () => {
    const week = weeklyCoverage({ mode: "missed_calls_only", hours: NINE_TO_FIVE, timezone: TZ });
    assert.deepEqual(week[1], [
      { start: 0, end: 540, action: "ai_immediate" },
      { start: 540, end: 1020, action: "human_first" },
      { start: 1020, end: 1440, action: "ai_immediate" },
    ]);
    assert.deepEqual(week[0], [{ start: 0, end: 1440, action: "ai_immediate" }]);
  });
});

describe("answering modes by plan", () => {
  it("grants the four capabilities as sold, and keeps legacy plans whole", () => {
    const has = (plan: Parameters<typeof orgHasFeature>[0]) =>
      (
        [
          "AI_MISSED_CALL_ANSWERING",
          "AI_AFTER_HOURS_ANSWERING",
          "AI_IMMEDIATE_ANSWERING",
          "AI_CUSTOM_SCHEDULES",
        ] as const
      ).map((f) => orgHasFeature(plan, f));
    assert.deepEqual(has("essential"), [true, true, false, false]);
    assert.deepEqual(has("professional"), [true, true, true, true]);
    assert.deepEqual(has("growth"), [true, true, true, true]);
    assert.deepEqual(has("receptionist"), [true, true, true, true]);
    assert.deepEqual(selectableAnsweringModes("essential"), ["missed_calls_only"]);
    assert.equal(selectableAnsweringModes("professional").length, 5);
  });

  const phone = (patch: object) => ({ phoneSettings: parsePhoneSettings(patch) });
  const locked = (before: object, after: object) => lockedVoiceSettingChanges("essential", before, after);

  it("refuses every way to give Essential immediate or scheduled answering", () => {
    const backup = phone({ aiCallMode: "missed_calls_only", inboundStrategy: "human_first" });
    assert.deepEqual(locked(backup, phone({ aiCallMode: "ai_answers_all" })), ["AI_IMMEDIATE_ANSWERING"]);
    assert.deepEqual(locked(backup, phone({ aiCallMode: "after_hours_only" })), ["AI_CUSTOM_SCHEDULES"]);
    assert.deepEqual(locked(backup, phone({})), ["AI_IMMEDIATE_ANSWERING"], "clearing the mode");
    assert.deepEqual(
      locked(
        phone({ inboundStrategy: "human_first" }),
        phone({ inboundStrategy: "ai_first" }),
      ),
      ["AI_IMMEDIATE_ANSWERING"],
    );
    assert.deepEqual(
      locked({ ...backup, callHandlingMode: "always" }, { ...backup, callHandlingMode: "after_hours" }),
      ["AI_CUSTOM_SCHEDULES"],
    );
    assert.equal(lockedVoiceSettingChanges("professional", backup, phone({ aiCallMode: "ai_answers_all" })).length, 0);
  });

  it("lets a downgraded business keep its mode, edit other fields and move to backup", () => {
    const kept = phone({ aiCallMode: "ai_answers_all" });
    assert.deepEqual(locked(kept, phone({ aiCallMode: "ai_answers_all", humanRingTimeoutSeconds: 15 })), []);
    assert.deepEqual(
      locked(kept, phone({ aiCallMode: "missed_calls_only", inboundStrategy: "human_first" })),
      [],
    );
  });

  it("a contacts-only save keeps the mode and its verification", () => {
    const previous = parsePhoneSettings({
      aiCallMode: "ai_answers_all",
      modeUpdatedAt: "2026-01-01T00:00:00.000Z",
    });
    const applied = applyAiCallHandlingUpdate({
      previous,
      update: { routingMethod: "tradecatch_number", personalContacts: [] } as never,
      tradecatchNumberE164: "+14385550123",
      now: new Date("2026-02-01T00:00:00Z"),
    });
    assert.ok(applied.ok);
    assert.equal(applied.phone.aiCallMode, "ai_answers_all");
    assert.equal(applied.routingChanged, false);
  });
});
