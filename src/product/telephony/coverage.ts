/**
 * Who takes a call at a given moment.
 *
 * One function answers that for the live webhook, the dashboard, the test-call
 * check and the weekly view, so they can never disagree. It reads the answering
 * mode and the business hours only: how the phone is connected (dedicated number
 * or carrier forwarding) and what the plan includes are decided elsewhere.
 *
 * Turning the AI off for a period never turns the line off. Those calls ring
 * the business and, if nobody answers, go to voicemail ("human_only").
 */
import { z } from "zod";
import {
  calendarDate,
  clockTime,
  coversAfterMidnight,
  coversFromStart,
  isOpenAt,
  localMoment,
  timeToMinutes,
  type BusinessHours,
} from "@/product/business-hours/model";
import type { AiCallMode, AiSchedule, CoverageAction, PhoneSettings } from "./types";

export const AI_CALL_MODES = [
  "ai_answers_all",
  "missed_calls_only",
  "after_hours_only",
  "business_hours_only",
  "custom_schedule",
] as const satisfies readonly AiCallMode[];

export const COVERAGE_ACTIONS = [
  "ai_immediate",
  "human_first",
  "human_only",
] as const satisfies readonly CoverageAction[];

export const MAX_SCHEDULE_RULES = 28;

const DAY_MINUTES = 1440;
const WEEK_MINUTES = 7 * DAY_MINUTES;

type Rule = AiSchedule["rules"][number];

/** A rule's minutes of the week, split where the week wraps. */
function weekSpans(rule: Rule): [number, number][] {
  const start = timeToMinutes(rule.start);
  const end = timeToMinutes(rule.end);
  const length = end > start ? end - start : end + DAY_MINUTES - start;
  return rule.days.flatMap((day): [number, number][] => {
    const from = day * DAY_MINUTES + start;
    const to = from + length;
    return to <= WEEK_MINUTES
      ? [[from, to]]
      : [
          [from, WEEK_MINUTES],
          [0, to - WEEK_MINUTES],
        ];
  });
}

/** Pairs of rules that claim the same minute, by index. */
export function overlappingRules(rules: Rule[]): [number, number][] {
  const spans = rules.map(weekSpans);
  const out: [number, number][] = [];
  for (let a = 0; a < rules.length; a++) {
    for (let b = a + 1; b < rules.length; b++) {
      if (spans[a]!.some(([s, e]) => spans[b]!.some(([s2, e2]) => s < e2 && s2 < e))) {
        out.push([a, b]);
      }
    }
  }
  return out;
}

const action = z.enum(COVERAGE_ACTIONS);

export const aiScheduleSchema = z
  .object({
    rules: z
      .array(
        z.object({
          days: z
            .array(z.number().int().min(0).max(6))
            .min(1, "no_days")
            .max(7)
            .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
          start: clockTime,
          end: clockTime,
          action,
        }),
      )
      .max(MAX_SCHEDULE_RULES),
    /** What happens at every time no rule covers. */
    otherwise: action,
    /** Whole dates that ignore the weekly rules. */
    dates: z.array(z.object({ date: calendarDate, action })).max(60).optional(),
  })
  .superRefine((schedule, ctx) => {
    for (const [, index] of overlappingRules(schedule.rules)) {
      ctx.addIssue({ code: "custom", message: "overlap", path: ["rules", index] });
    }
    const seen = new Set<string>();
    schedule.dates?.forEach((entry, index) => {
      if (seen.has(entry.date)) {
        ctx.addIssue({ code: "custom", message: "duplicate_date", path: ["dates", index] });
      }
      seen.add(entry.date);
    });
  });

export function scheduleActionAt(schedule: AiSchedule, at: Date, timeZone: string): CoverageAction {
  const now = localMoment(at, timeZone);
  const special = schedule.dates?.find((entry) => entry.date === now.date);
  if (special) return special.action;
  const yesterday = (now.day + 6) % 7;
  const rule = schedule.rules.find(
    (r) =>
      (r.days.includes(now.day) && coversFromStart(r, now.minutes)) ||
      (r.days.includes(yesterday) && coversAfterMidnight(r, now.minutes)),
  );
  return rule?.action ?? schedule.otherwise;
}

export type CoverageInput = {
  mode: AiCallMode;
  schedule?: AiSchedule;
  hours: BusinessHours;
  timezone: string;
};

/** What a mode does with a call that arrives at `at`. */
export function coverageAt(input: CoverageInput, at: Date): CoverageAction {
  if (input.mode === "ai_answers_all") return "ai_immediate";
  if (input.mode === "custom_schedule") {
    // A missing schedule must never leave callers without an answer.
    return input.schedule
      ? scheduleActionAt(input.schedule, at, input.timezone)
      : "human_first";
  }
  const open = isOpenAt(input.hours, at, input.timezone);
  if (input.mode === "missed_calls_only") return open ? "human_first" : "ai_immediate";
  if (input.mode === "after_hours_only") return open ? "human_only" : "ai_immediate";
  return open ? "ai_immediate" : "human_only";
}

/** True when the mode ever rings the business's own phone. */
export function modeRingsPhone(phone: Pick<PhoneSettings, "aiSchedule">, mode: AiCallMode): boolean {
  if (mode === "ai_answers_all") return false;
  const schedule = phone.aiSchedule;
  if (mode !== "custom_schedule" || !schedule) return true;
  return [
    schedule.otherwise,
    ...schedule.rules.map((r) => r.action),
    ...(schedule.dates ?? []).map((d) => d.action),
  ].some((a) => a !== "ai_immediate");
}

export type CoverageSegment = { start: number; end: number; action: CoverageAction };

/**
 * A normal week as segments per weekday (0 = Sunday), in minutes from midnight.
 * Dated exceptions are left out: they belong to one date, not to every week.
 */
export function weeklyCoverage(input: CoverageInput): CoverageSegment[][] {
  const hours: BusinessHours = { ...input.hours, closures: undefined };
  const schedule = input.schedule && { ...input.schedule, dates: undefined };
  const edges = new Set([0, DAY_MINUTES]);
  for (const range of [
    input.hours,
    ...Object.values(input.hours.byDay ?? {}),
    ...(input.schedule?.rules ?? []),
  ]) {
    edges.add(timeToMinutes(range.start));
    edges.add(timeToMinutes(range.end));
  }
  const cuts = [...edges].sort((a, b) => a - b);
  // 2023-01-01 is a Sunday; read in UTC so no clock change can shift the view.
  const sunday = Date.UTC(2023, 0, 1);
  return Array.from({ length: 7 }, (_, day) => {
    const segments: CoverageSegment[] = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      const start = cuts[i]!;
      const end = cuts[i + 1]!;
      const at = new Date(sunday + (day * DAY_MINUTES + start) * 60_000);
      const next = coverageAt({ ...input, hours, schedule, timezone: "UTC" }, at);
      const last = segments.at(-1);
      if (last && last.action === next) last.end = end;
      else segments.push({ start, end, action: next });
    }
    return segments;
  });
}
