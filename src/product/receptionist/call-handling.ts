/**
 * Whether an activated receptionist line takes a call *right now*, and whether
 * the AI has a part in it, from the owner's settings and business hours.
 */

import { isAfterHours } from "@/product/missed-call/call-handling";
import { coverageAt } from "@/product/telephony/coverage";
import type { CallHandlingMode, ReceptionistConfig } from "./types";

type AnsweringConfig = Pick<
  ReceptionistConfig,
  "enabled" | "callHandlingMode" | "businessHours" | "timezone"
> &
  Partial<Pick<ReceptionistConfig, "aiCallMode" | "aiSchedule">>;

/**
 * False only when the owner switched the line off. A period without AI
 * coverage is not a line that is off: those calls still ring the business.
 */
export function lineIsOn(
  config: Pick<ReceptionistConfig, "enabled" | "callHandlingMode">,
): boolean {
  return config.enabled && config.callHandlingMode !== "disabled";
}

/** True when the AI answers now, at once or after the business's phone rings. */
export function shouldAnswerCall(
  config: AnsweringConfig,
  now: Date = new Date(),
): boolean {
  if (!config.enabled) return false;
  const mode: CallHandlingMode = config.callHandlingMode ?? "always";
  if (mode === "disabled") return false;
  if (
    config.aiCallMode &&
    coverageAt(
      {
        mode: config.aiCallMode,
        schedule: config.aiSchedule,
        hours: config.businessHours,
        timezone: config.timezone,
      },
      now,
    ) === "human_only"
  ) {
    return false;
  }
  // Overflow: AI answers when telephony forwards unanswered calls (Task 4).
  // Until live routing exists, treat overflow like always-on for activated lines.
  if (mode === "always" || mode === "overflow") return true;
  const afterHours = isAfterHours(config, now);
  if (mode === "business_hours") return !afterHours;
  if (mode === "after_hours") return afterHours;
  return true;
}

export function callHandlingLabel(
  mode: CallHandlingMode,
  locale: "en" | "fr" = "en",
): string {
  const fr = locale === "fr";
  switch (mode) {
    case "always":
      return fr ? "Toujours actif" : "Always active";
    case "business_hours":
      return fr ? "Heures d'ouverture seulement" : "Business hours only";
    case "after_hours":
      return fr ? "Hors des heures seulement" : "After hours only";
    case "overflow":
      return fr ? "Débordement / sans réponse" : "Overflow / no answer";
    case "disabled":
      return fr ? "Désactivé" : "Disabled";
  }
}
