/**
 * The call transfer part of the receptionist settings form: what the owner edits,
 * read from the saved settings and turned back into what the API expects. Pure, so
 * the rules (which saved copy of a number counts, what a plan may change) are tested
 * without rendering the form.
 */

import type { ProfileSettings } from "@/product/receptionist/profile";
import type { VoiceCapabilities } from "@/product/receptionist/plan-limits";

export type DepartmentDraft = { name: string; phoneE164: string; keywords: string };

export type TransferDraft = {
  mode: ProfileSettings["transferSettings"]["mode"];
  primary: string;
  /** In the order they ring after the primary number. Blank rows are dropped on save. */
  backups: string[];
  emergency: string;
  hours: ProfileSettings["transferSettings"]["transferHours"];
  ringSeconds: number;
  confirmSeconds: number;
  failedAction: ProfileSettings["transferSettings"]["failedAction"];
  departments: DepartmentDraft[];
};

type TransferCapabilities = Pick<VoiceCapabilities, "transfer" | "emergencyRouting">;

export const MAX_BACKUP_NUMBERS = 3;
export const MAX_DEPARTMENTS = 8;
/** Past a minute most phones hand the call to their own voicemail. */
export const RING_SECONDS = { min: 10, max: 60 } as const;
export const CONFIRM_SECONDS = { min: 15, max: 120 } as const;

const clamp = (n: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, Math.round(n)));

const words = (raw: string) =>
  raw
    .split(",")
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

export function transferDraft(saved: ProfileSettings): TransferDraft {
  const transfer = saved.transferSettings;
  // The number the receptionist really dials: the phone settings copy wins when
  // the config is built (profile.ts), so it is the one to show.
  const onPhonePage = Boolean(saved.phoneSettings?.humanTransferE164);
  const secondary =
    (onPhonePage ? saved.phoneSettings?.backupTransferE164 : undefined) ??
    transfer.secondaryTransferE164;
  return {
    mode: transfer.mode,
    primary:
      saved.phoneSettings?.humanTransferE164 ??
      transfer.primaryTransferE164 ??
      saved.fallbackTransferE164 ??
      "",
    backups: [secondary, ...transfer.additionalTransferE164s].filter(
      (n): n is string => Boolean(n),
    ),
    emergency: saved.emergencyTransferE164 ?? "",
    hours: transfer.transferHours,
    ringSeconds: clamp(transfer.timeoutSeconds, RING_SECONDS),
    confirmSeconds: transfer.confirmSeconds,
    failedAction: transfer.failedAction,
    departments: saved.routing.map((r) => ({
      name: r.name,
      phoneE164: r.phoneE164,
      keywords: r.keywords.join(", "),
    })),
  };
}

/**
 * The settings fields to send. What the plan does not include goes back exactly as
 * saved, so saving anything else on the page neither changes nor erases it.
 */
export function transferPatch(
  draft: TransferDraft,
  saved: ProfileSettings,
  caps: TransferCapabilities,
) {
  const emergencyTransferE164 = caps.emergencyRouting
    ? draft.emergency.trim()
    : (saved.emergencyTransferE164 ?? "");
  if (!caps.transfer) {
    return {
      routing: saved.routing,
      emergencyTransferE164,
      fallbackTransferE164: saved.fallbackTransferE164 ?? "",
      transferSettings: {
        ...saved.transferSettings,
        primaryTransferE164: saved.transferSettings.primaryTransferE164 ?? "",
        secondaryTransferE164: saved.transferSettings.secondaryTransferE164 ?? "",
      },
    };
  }
  const primary = draft.primary.trim();
  const backups = [...new Set(draft.backups.map((n) => n.trim()))].filter(
    (n) => n && n !== primary,
  );
  return {
    routing: draft.departments
      .filter((d) => d.name.trim() || d.phoneE164.trim())
      .map((d) => ({
        name: d.name.trim(),
        phoneE164: d.phoneE164.trim(),
        keywords: words(d.keywords),
      })),
    emergencyTransferE164,
    fallbackTransferE164: primary,
    transferSettings: {
      ...saved.transferSettings,
      mode: draft.mode,
      primaryTransferE164: primary,
      secondaryTransferE164: backups[0] ?? "",
      additionalTransferE164s: backups.slice(1),
      transferHours: draft.hours,
      timeoutSeconds: clamp(draft.ringSeconds || RING_SECONDS.min, RING_SECONDS),
      confirmSeconds: clamp(
        draft.confirmSeconds || CONFIRM_SECONDS.min,
        CONFIRM_SECONDS,
      ),
      failedAction: draft.failedAction,
    },
  };
}
