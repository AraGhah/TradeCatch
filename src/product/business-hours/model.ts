/**
 * When a business is open.
 *
 * `start` / `end` / `days` are the original shape and still describe most
 * businesses. `byDay` gives one weekday its own times, and `closures` lists the
 * dates (holidays, exceptional closures) that differ from the usual week. Both
 * are optional, so hours saved before they existed mean exactly what they did.
 *
 * Everything is local wall-clock time in the business's time zone: "09:00" is
 * nine o'clock on both sides of a daylight saving change.
 */
import { z } from "zod";

export type TimeRange = { start: string; end: string };

export type BusinessClosure = {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  label?: string;
  /** Reduced hours that day. Without them the business is closed all day. */
  hours?: TimeRange;
};

export type BusinessHours = TimeRange & {
  /** 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** Times of a weekday that differ from start/end. Only read for days in `days`. */
  byDay?: Record<string, TimeRange>;
  closures?: BusinessClosure[];
};

export const MAX_CLOSURES = 60;

const HH_MM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date ("2026-02-30" is not one). */
export function isCalendarDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
}

export const calendarDate = z.string().refine(isCalendarDate, "invalid_date");
export const clockTime = z.string().regex(HH_MM, "HH:MM");

export const timeRangeSchema = z.object({ start: clockTime, end: clockTime });

export const closuresSchema = z
  .array(
    z.object({
      date: calendarDate,
      label: z.string().trim().max(60).optional(),
      hours: timeRangeSchema.optional(),
    }),
  )
  .max(MAX_CLOSURES)
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.forEach((closure, index) => {
      if (seen.has(closure.date)) {
        ctx.addIssue({ code: "custom", message: "duplicate_date", path: [index, "date"] });
      }
      seen.add(closure.date);
    });
  });

export const byDaySchema = z.record(z.string().regex(/^[0-6]$/), timeRangeSchema);

export const businessHoursSchema = z.object({
  start: clockTime,
  end: clockTime,
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  byDay: byDaySchema.optional(),
  closures: closuresSchema.optional(),
});

/** Parse "HH:mm" to minutes from midnight. */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
}

export type LocalMoment = {
  /** 0 = Sunday … 6 = Saturday. */
  day: number;
  minutes: number;
  /** YYYY-MM-DD in the business's time zone. */
  date: string;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The wall clock and calendar of `timeZone` at an instant. */
export function localMoment(at: Date, timeZone: string): LocalMoment {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = WEEKDAYS.indexOf(part("weekday").slice(0, 3));
  return {
    day: day === -1 ? at.getUTCDay() : day,
    minutes: Number(part("hour") || 0) * 60 + Number(part("minute") || 0),
    date: `${part("year")}-${part("month")}-${part("day")}`,
  };
}

export function previousDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** The opening times of one calendar day, or null when closed that day. */
export function hoursOn(hours: BusinessHours, day: number, date: string): TimeRange | null {
  const exception = hours.closures?.find((closure) => closure.date === date);
  if (exception) return exception.hours ?? null;
  if (!hours.days.includes(day)) return null;
  return hours.byDay?.[String(day)] ?? { start: hours.start, end: hours.end };
}

/**
 * True while the business is open. Equal start and end means open around the
 * clock that day; an end before the start runs past midnight into the next day.
 */
export function isOpenAt(hours: BusinessHours, at: Date, timeZone: string): boolean {
  const now = localMoment(at, timeZone);
  const today = hoursOn(hours, now.day, now.date);
  if (today && coversFromStart(today, now.minutes)) return true;
  // The part of last night's opening hours that runs past midnight.
  const before = hoursOn(hours, (now.day + 6) % 7, previousDate(now.date));
  // A closed date is closed all day: last night's shift ends at midnight.
  const closedToday = hours.closures?.some((c) => c.date === now.date && !c.hours) ?? false;
  return Boolean(before && !closedToday && coversAfterMidnight(before, now.minutes));
}

/** The same-day part of a range. */
export function coversFromStart(range: TimeRange, minutes: number): boolean {
  const start = timeToMinutes(range.start);
  const end = timeToMinutes(range.end);
  if (start === end) return true;
  return start < end ? minutes >= start && minutes < end : minutes >= start;
}

/** The next-day part of a range that runs past midnight. */
export function coversAfterMidnight(range: TimeRange, minutes: number): boolean {
  const start = timeToMinutes(range.start);
  const end = timeToMinutes(range.end);
  return end < start && minutes < end;
}

/** Weekdays grouped by identical opening times, in week order from Monday. */
export function hoursByTimes(hours: BusinessHours): { range: TimeRange; days: number[] }[] {
  const groups: { range: TimeRange; days: number[] }[] = [];
  for (const day of [...new Set(hours.days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b)) {
    const range = hours.byDay?.[String(day)] ?? { start: hours.start, end: hours.end };
    const same = groups.find((g) => g.range.start === range.start && g.range.end === range.end);
    if (same) same.days.push(day);
    else groups.push({ range, days: [day] });
  }
  return groups;
}
