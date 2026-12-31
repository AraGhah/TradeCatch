"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BusinessHours } from "@/product/business-hours/model";
import {
  COVERAGE_ACTIONS,
  MAX_SCHEDULE_RULES,
  overlappingRules,
} from "@/product/telephony/coverage";
import type { AiSchedule, CoverageAction } from "@/product/telephony/types";
import { FIELD, SECONDARY, WEEK } from "./styles";

/** A starting point that already covers every hour: phone first when open, AI otherwise. */
export function starterSchedule(hours: BusinessHours): AiSchedule {
  return {
    rules: [
      {
        days: [...hours.days].sort((a, b) => a - b),
        start: hours.start,
        end: hours.end,
        action: "human_first",
      },
    ],
    otherwise: "ai_immediate",
  };
}

/** What stops this schedule from being saved, as a message key; null when it is fine. */
export function scheduleProblem(schedule: AiSchedule): "noDays" | "overlap" | "date" | null {
  if (schedule.rules.some((r) => r.days.length === 0)) return "noDays";
  if (overlappingRules(schedule.rules).length > 0) return "overlap";
  const dates = (schedule.dates ?? []).map((d) => d.date);
  return dates.some((d) => !d) || new Set(dates).size !== dates.length ? "date" : null;
}

function ActionSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CoverageAction;
  onChange: (action: CoverageAction) => void;
}) {
  const t = useTranslations("app.coverage");
  return (
    <label className="text-[13px] text-navy/70">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as CoverageAction)}
        className={`${FIELD} mt-1 block w-full`}
      >
        {COVERAGE_ACTIONS.map((action) => (
          <option key={action} value={action}>
            {t(`actions.${action}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Rules by day and time, plus dates that ignore them. Overlaps are named as they happen. */
export function ScheduleEditor({
  value,
  onChange,
}: {
  value: AiSchedule;
  onChange: (schedule: AiSchedule) => void;
}) {
  const t = useTranslations("app.coverage.schedule");
  const names = useTranslations("app.coverage.daysShort");
  const conflicts = new Set(overlappingRules(value.rules).flat());
  const problem = scheduleProblem(value);
  const dates = value.dates ?? [];
  const setRule = (index: number, patch: Partial<AiSchedule["rules"][number]>) =>
    onChange({ ...value, rules: value.rules.map((r, i) => (i === index ? { ...r, ...patch } : r)) });

  return (
    <div className="flex flex-col gap-4">
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {value.rules.map((rule, index) => (
          <li
            key={index}
            className={`rounded-xl border p-4 ${conflicts.has(index) ? "border-red-600" : "border-navy/15"}`}
          >
            <fieldset className="min-w-0">
              <legend className="text-sm font-semibold text-navy">
                {t("rule", { number: index + 1 })}
              </legend>
              <div className="mt-1 flex flex-wrap gap-x-4">
                {WEEK.map((day) => (
                  <label key={day} className="flex min-h-11 items-center gap-1.5 text-sm text-navy">
                    <input
                      type="checkbox"
                      checked={rule.days.includes(day)}
                      onChange={() =>
                        setRule(index, {
                          days: rule.days.includes(day)
                            ? rule.days.filter((d) => d !== day)
                            : [...rule.days, day].sort((a, b) => a - b),
                        })
                      }
                      className="h-5 w-5 accent-navy"
                    />
                    {names(String(day))}
                  </label>
                ))}
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
                {(["start", "end"] as const).map((edge) => (
                  <label key={edge} className="text-[13px] text-navy/70">
                    {t(edge)}
                    <input
                      type="time"
                      required
                      value={rule[edge]}
                      onChange={(e) => e.target.value && setRule(index, { [edge]: e.target.value })}
                      aria-invalid={conflicts.has(index)}
                      className={`${FIELD} mt-1 block`}
                    />
                  </label>
                ))}
                <ActionSelect
                  label={t("action")}
                  value={rule.action}
                  onChange={(action) => setRule(index, { action })}
                />
                <button
                  type="button"
                  className={`${SECONDARY} inline-flex items-center gap-2`}
                  onClick={() => onChange({ ...value, rules: value.rules.filter((_, i) => i !== index) })}
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                  {t("remove")}
                </button>
              </div>
              {rule.end <= rule.start ? (
                <p className="mt-2 text-[13px] text-navy/70">
                  {t(rule.end === rule.start ? "allDay" : "nextDay")}
                </p>
              ) : null}
            </fieldset>
          </li>
        ))}
      </ol>
      {value.rules.length < MAX_SCHEDULE_RULES ? (
        <button
          type="button"
          className={`${SECONDARY} inline-flex items-center gap-2 self-start`}
          onClick={() =>
            onChange({
              ...value,
              rules: [...value.rules, { days: [], start: "09:00", end: "17:00", action: "ai_immediate" }],
            })
          }
        >
          <Plus aria-hidden className="h-4 w-4" />
          {t("addRule")}
        </button>
      ) : null}

      <div className="max-w-md">
        <ActionSelect
          label={t("otherwise")}
          value={value.otherwise}
          onChange={(otherwise) => onChange({ ...value, otherwise })}
        />
      </div>

      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-navy">{t("dates")}</legend>
        <p className="mt-1 text-sm text-navy/70">{t("datesHint")}</p>
        {dates.map((entry, index) => {
          const patch = (next: Partial<typeof entry>) =>
            onChange({ ...value, dates: dates.map((d, i) => (i === index ? { ...d, ...next } : d)) });
          return (
            <div key={index} className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end">
              <label className="text-[13px] text-navy/70">
                {t("date")}
                <input
                  type="date"
                  required
                  value={entry.date}
                  onChange={(e) => patch({ date: e.target.value })}
                  className={`${FIELD} mt-1 block`}
                />
              </label>
              <ActionSelect label={t("action")} value={entry.action} onChange={(action) => patch({ action })} />
              <button
                type="button"
                className={SECONDARY}
                onClick={() => onChange({ ...value, dates: dates.filter((_, i) => i !== index) })}
              >
                {t("remove")}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className={`${SECONDARY} mt-3 inline-flex items-center gap-2`}
          onClick={() =>
            onChange({ ...value, dates: [...dates, { date: "", action: "ai_immediate" }] })
          }
        >
          <Plus aria-hidden className="h-4 w-4" />
          {t("addDate")}
        </button>
      </fieldset>

      <p aria-live="polite" className="m-0 text-sm font-medium text-red-700">
        {problem === "overlap"
          ? t("errors.overlap", { rules: [...conflicts].sort((a, b) => a - b).map((i) => i + 1).join(", ") })
          : problem
            ? t(`errors.${problem}`)
            : ""}
      </p>
    </div>
  );
}
