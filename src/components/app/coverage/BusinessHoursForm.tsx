"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { BusyLabel } from "@/components/ui/Spinner";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useGuarded } from "@/lib/client/use-single-flight";
import {
  MAX_CLOSURES,
  type BusinessClosure,
  type BusinessHours,
  type TimeRange,
} from "@/product/business-hours/model";
import { FIELD, PRIMARY, SECONDARY, WEEK } from "./styles";

const TIMEZONES = [
  "America/St_Johns",
  "America/Halifax",
  "America/Toronto",
  "America/Winnipeg",
  "America/Regina",
  "America/Edmonton",
  "America/Vancouver",
];

type Day = TimeRange & { open: boolean };

const toDays = (hours: BusinessHours): Day[] =>
  Array.from({ length: 7 }, (_, day) => ({
    ...(hours.byDay?.[String(day)] ?? { start: hours.start, end: hours.end }),
    open: hours.days.includes(day),
  }));

function toHours(days: Day[], closures: BusinessClosure[]): BusinessHours | null {
  const open = WEEK.filter((day) => days[day]!.open);
  if (open.length === 0) return null;
  const { start, end } = days[open[0]!]!;
  const different = open.filter((day) => days[day]!.start !== start || days[day]!.end !== end);
  return {
    start,
    end,
    days: [...open].sort((a, b) => a - b),
    ...(different.length
      ? {
          byDay: Object.fromEntries(
            different.map((day) => [String(day), { start: days[day]!.start, end: days[day]!.end }]),
          ),
        }
      : {}),
    ...(closures.length
      ? { closures: [...closures].sort((a, b) => a.date.localeCompare(b.date)) }
      : {}),
  };
}

/** Per-day hours, closed days, holidays and time zone. The same on both plans. */
export function BusinessHoursForm({
  organizationId,
  initial,
  timezone: initialTimezone,
  readOnly = false,
  submitLabel,
  onSaved,
  extraAction,
}: {
  organizationId: string;
  initial: BusinessHours;
  timezone: string;
  readOnly?: boolean;
  submitLabel?: string;
  onSaved?: (hours: BusinessHours, timezone: string) => void;
  extraAction?: ReactNode;
}) {
  const t = useTranslations("app.coverage.hours");
  const names = useTranslations("app.coverage.days");
  const id = useId();
  const [days, setDays] = useState(() => toDays(initial));
  const [closures, setClosures] = useState<BusinessClosure[]>(initial.closures ?? []);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);

  const setDay = (day: number, patch: Partial<Day>) => {
    setMessage(null);
    setDays(days.map((d, i) => (i === day ? { ...d, ...patch } : d)));
  };
  const setClosure = (index: number, patch: Partial<BusinessClosure>) => {
    setMessage(null);
    setClosures(closures.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  };

  const save = useGuarded(async () => {
    const hours = toHours(days, closures);
    const dates = closures.map((c) => c.date);
    if (!hours) return setMessage({ tone: "error", text: t("errors.noDays") });
    if (dates.some((d) => !d)) return setMessage({ tone: "error", text: t("errors.date") });
    if (new Set(dates).size !== dates.length) {
      return setMessage({ tone: "error", text: t("errors.duplicateDate") });
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await timedFetch(`/api/businesses/${organizationId}/business-hours`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessHours: hours, timezone }),
      });
      if (!res.ok) {
        const code = ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
        setMessage({
          tone: "error",
          text: t(code === "invalid" ? "errors.invalid" : code === "forbidden" ? "errors.forbidden" : "errors.save"),
        });
        return;
      }
      setMessage({ tone: "ok", text: t("saved") });
      onSaved?.(hours, timezone);
    } catch {
      setMessage({ tone: "error", text: t("errors.save") });
    } finally {
      setBusy(false);
    }
  });

  const disabled = readOnly || busy;
  return (
    <div className="flex flex-col gap-5">
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="text-sm font-semibold text-navy">{t("weekly")}</legend>
        <ul className="m-0 mt-2 flex list-none flex-col p-0">
          {WEEK.map((day) => {
            const { open, start, end } = days[day]!;
            const name = names(String(day));
            return (
              <li
                key={day}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-navy/10 py-2.5 first:border-t-0"
              >
                <label className="flex min-h-11 w-36 items-center gap-2.5 text-sm font-medium text-navy">
                  <input
                    type="checkbox"
                    checked={open}
                    onChange={(e) => setDay(day, { open: e.target.checked })}
                    className="h-5 w-5 accent-navy"
                  />
                  {name}
                </label>
                {open ? (
                  <span className="flex flex-wrap items-center gap-2 text-sm text-navy/80">
                    <input
                      type="time"
                      required
                      aria-label={t("opens", { day: name })}
                      value={start}
                      onChange={(e) => setDay(day, { start: e.target.value })}
                      className={FIELD}
                    />
                    <span>{t("to")}</span>
                    <input
                      type="time"
                      required
                      aria-label={t("closes", { day: name })}
                      value={end}
                      onChange={(e) => setDay(day, { end: e.target.value })}
                      className={FIELD}
                    />
                    {start === end ? (
                      <span>{t("allDay")}</span>
                    ) : end < start ? (
                      <span>{t("nextDay")}</span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-sm text-navy/70">{t("closed")}</span>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className={`${SECONDARY} mt-2`}
          onClick={() =>
            setDays(
              days.map((d, i) => (i >= 1 && i <= 5 ? { ...days[1]! } : d)),
            )
          }
        >
          {t("copyMonday")}
        </button>
      </fieldset>

      <fieldset disabled={disabled} className="min-w-0">
        <legend className="text-sm font-semibold text-navy">{t("closures")}</legend>
        <p className="mt-1 text-sm text-navy/70">{t("closuresHint")}</p>
        <ul className="m-0 mt-2 flex list-none flex-col gap-3 p-0">
          {closures.map((closure, index) => (
            <li key={index} className="flex flex-wrap items-end gap-3 border-t border-navy/10 pt-3">
              <label className="text-[13px] text-navy/70">
                {t("date")}
                <input
                  type="date"
                  required
                  value={closure.date}
                  onChange={(e) => setClosure(index, { date: e.target.value })}
                  className={`${FIELD} mt-1 block`}
                />
              </label>
              <label className="min-w-40 flex-1 text-[13px] text-navy/70">
                {t("label")}
                <input
                  maxLength={60}
                  value={closure.label ?? ""}
                  onChange={(e) => setClosure(index, { label: e.target.value || undefined })}
                  placeholder={t("labelPlaceholder")}
                  className={`${FIELD} mt-1 block w-full`}
                />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm text-navy">
                <input
                  type="checkbox"
                  checked={Boolean(closure.hours)}
                  onChange={(e) =>
                    setClosure(index, {
                      hours: e.target.checked ? { start: "09:00", end: "12:00" } : undefined,
                    })
                  }
                  className="h-5 w-5 accent-navy"
                />
                {t("reduced")}
              </label>
              {closure.hours ? (
                <span className="flex items-center gap-2 text-sm text-navy/80">
                  {(["start", "end"] as const).map((edge) => (
                    <input
                      key={edge}
                      type="time"
                      required
                      aria-label={t(edge === "start" ? "opens" : "closes", { day: closure.date })}
                      value={closure.hours![edge]}
                      onChange={(e) =>
                        setClosure(index, { hours: { ...closure.hours!, [edge]: e.target.value } })
                      }
                      className={FIELD}
                    />
                  ))}
                </span>
              ) : null}
              <button
                type="button"
                className={`${SECONDARY} inline-flex items-center gap-2`}
                onClick={() => setClosures(closures.filter((_, i) => i !== index))}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
                {t("remove")}
              </button>
            </li>
          ))}
        </ul>
        {closures.length < MAX_CLOSURES ? (
          <button
            type="button"
            className={`${SECONDARY} mt-3 inline-flex items-center gap-2`}
            onClick={() => setClosures([...closures, { date: "" }])}
          >
            <Plus aria-hidden className="h-4 w-4" />
            {t("add")}
          </button>
        ) : null}
      </fieldset>

      <div>
        <label htmlFor={`${id}-tz`} className="text-sm font-semibold text-navy">
          {t("timezone")}
        </label>
        <select
          id={`${id}-tz`}
          disabled={disabled}
          value={timezone}
          onChange={(e) => {
            setMessage(null);
            setTimezone(e.target.value);
          }}
          className={`${FIELD} mt-1.5 block w-full max-w-sm`}
        >
          {[...new Set([initialTimezone, ...TIMEZONES])].map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace("America/", "").replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[13px] text-navy/70">{t("timezoneHint")}</p>
      </div>

      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`text-sm font-medium ${message.tone === "error" ? "text-red-700" : "text-green-800"}`}
        >
          {message.text}
        </p>
      ) : null}
      {readOnly ? null : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={PRIMARY} disabled={busy} aria-busy={busy} onClick={() => void save()}>
            <BusyLabel pending={busy} busyLabel={t("saving")}>
              {submitLabel ?? t("save")}
            </BusyLabel>
          </button>
          {extraAction}
        </div>
      )}
    </div>
  );
}
