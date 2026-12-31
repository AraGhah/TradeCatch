"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AiCallMode } from "@/product/telephony/types";

/** Display order: the full-time choices first, the backup choice right after. */
const ORDER: AiCallMode[] = [
  "ai_answers_all",
  "missed_calls_only",
  "after_hours_only",
  "business_hours_only",
  "custom_schedule",
];

/**
 * When the receptionist answers. A mode the plan does not include is shown
 * locked, never hidden; the server refuses it too.
 */
export function ModeCards({
  name,
  value,
  allowed,
  upgradable,
  kept,
  onChange,
}: {
  name: string;
  value: AiCallMode | undefined;
  allowed: readonly AiCallMode[];
  /** A plan that is sold today includes the locked modes. */
  upgradable: boolean;
  /** The mode in use from an earlier plan: selectable, but only to keep it. */
  kept?: AiCallMode;
  onChange: (mode: AiCallMode) => void;
}) {
  const t = useTranslations("app.coverage");
  const open = ORDER.filter((mode) => allowed.includes(mode) || mode === kept);
  const locked = upgradable ? ORDER.filter((mode) => !open.includes(mode)) : [];
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        {open.map((mode) => (
          <label
            key={mode}
            className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange ${
              value === mode ? "border-navy bg-navy/[0.04]" : "border-navy/15 bg-white hover:border-navy/40"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={mode}
              checked={value === mode}
              onChange={() => onChange(mode)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-navy"
            />
            <span className="min-w-0">
              <span className="block text-base leading-snug font-semibold text-navy">
                {t(`modes.${mode}.title`)}
              </span>
              <span className="mt-1 block text-sm leading-relaxed text-navy/80">
                {t(`modes.${mode}.body`)}
              </span>
              <span className="mt-2 block text-[13px] leading-snug text-navy/70">
                {t(`modes.${mode}.example`)}
              </span>
            </span>
          </label>
        ))}
      </div>
      {value === "after_hours_only" ||
      value === "business_hours_only" ||
      value === "custom_schedule" ? (
        <p className="mt-3 text-sm text-navy/80">{t("voicemailNote")}</p>
      ) : null}
      {locked.length > 0 ? (
        <div className="mt-4 rounded-xl border border-navy/15 bg-navy/[0.03] p-4">
          <p className="text-sm font-semibold text-navy">{t("upgrade.title")}</p>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-sm text-navy/70">
            {locked.map((mode) => (
              <li key={mode} className="flex items-center gap-1.5">
                <Lock aria-hidden className="h-3.5 w-3.5 shrink-0" />
                {t(`modes.${mode}.title`)}
                <span className="sr-only">({t("upgrade.locked")})</span>
              </li>
            ))}
          </ul>
          <Link
            href="/pricing"
            className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-2"
          >
            {t("upgrade.cta")}
          </Link>
        </div>
      ) : null}
    </>
  );
}
