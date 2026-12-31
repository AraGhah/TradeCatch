"use client";

import { useLocale, useTranslations } from "next-intl";
import { PhoneIncoming, UserRound, Voicemail } from "lucide-react";
import type { CoverageSegment } from "@/product/telephony/coverage";
import type { CoverageAction } from "@/product/telephony/types";
import { WEEK } from "./styles";

const LOOK: Record<CoverageAction, { bar: string; icon: typeof UserRound }> = {
  ai_immediate: { bar: "bg-navy", icon: PhoneIncoming },
  human_first: { bar: "bg-orange", icon: UserRound },
  human_only: { bar: "bg-navy/25", icon: Voicemail },
};

/** Who answers through a normal week. Read out as text; the bars are decoration. */
export function WeekCoverage({ week }: { week: CoverageSegment[][] }) {
  const t = useTranslations("app.coverage");
  const locale = useLocale();
  const clock = (minutes: number) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
      timeZone: "UTC",
      hour: "numeric",
      minute: minutes % 60 ? "2-digit" : undefined,
    }).format(new Date(minutes * 60_000));
  const used = (["ai_immediate", "human_first", "human_only"] as const).filter((action) =>
    week.some((day) => day.some((s) => s.action === action)),
  );
  return (
    <div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {WEEK.map((day) => (
          <li key={day} className="grid grid-cols-[3rem_1fr] items-center gap-3 text-sm text-navy">
            <span aria-hidden>{t(`daysShort.${day}`)}</span>
            <span className="sr-only">
              {t(`days.${day}`)}:{" "}
              {week[day]!
                .map((s) =>
                  s.start === 0 && s.end === 1440
                    ? `${t("allDay")}, ${t(`actions.${s.action}`)}`
                    : `${clock(s.start)} ${t("hours.to")} ${clock(s.end)}, ${t(`actions.${s.action}`)}`,
                )
                .join("; ")}
            </span>
            <span aria-hidden className="flex h-5 gap-px overflow-hidden rounded">
              {week[day]!.map((s) => (
                <span
                  key={s.start}
                  className={LOOK[s.action].bar}
                  style={{ width: `${((s.end - s.start) / 1440) * 100}%` }}
                />
              ))}
            </span>
          </li>
        ))}
        <li aria-hidden className="grid grid-cols-[3rem_1fr] gap-3 text-xs text-navy/70">
          <span />
          <span className="flex justify-between">
            {[0, 360, 720, 1080, 1440].map((m) => (
              <span key={m}>{clock(m)}</span>
            ))}
          </span>
        </li>
      </ul>
      <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0 text-sm text-navy/80">
        {used.map((action) => {
          const { bar, icon: Icon } = LOOK[action];
          return (
            <li key={action} className="flex items-center gap-2">
              <span aria-hidden className={`h-3 w-3 shrink-0 rounded-sm ${bar}`} />
              <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.9} />
              {t(`actions.${action}`)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
