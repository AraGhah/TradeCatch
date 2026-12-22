"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { useFailureText } from "@/components/ui/FeedbackMessage";
import { BusyLabel } from "@/components/ui/Spinner";
import { classifyFailure } from "@/lib/client/use-action";
import { useGuarded } from "@/lib/client/use-single-flight";
import { timedFetch } from "@/lib/client/timed-fetch";
import type { BusinessFeatureFlags } from "@/product/demo/types";
import type {
  ReceptionistMode,
  SettingsCapabilities,
} from "@/product/saas/plan-catalog";

/** The plain on/off switches. The receptionist and live transfer have their own rows below. */
const FEATURE_KEYS = [
  "appointmentBooking",
  "missedCallRecovery",
  "quoteFollowups",
] as const;

const ROW = "flex items-center gap-2 rounded-md border border-navy/10 bg-white px-3 py-2 text-sm text-navy";

export function BusinessFeaturesForm({
  organizationId,
  initial,
  canEdit,
  capabilities,
  planName,
  upgradePlanName,
  receptionistMode,
}: {
  organizationId: string;
  initial: BusinessFeatureFlags;
  canEdit: boolean;
  /** From settingsCapabilitiesFor(plan): what this plan may configure. */
  capabilities: SettingsCapabilities;
  planName: string;
  /** Display name of capabilities.liveTransferPlan, when the plan lacks transfer. */
  upgradePlanName: string | null;
  /** effectiveReceptionistMode(plan, saved): the mode the line really runs in. */
  receptionistMode: ReceptionistMode;
}) {
  const t = useTranslations("app.settings");
  const modeChoice = capabilities.receptionistModes.length > 1;
  const failureText = useFailureText();
  const [features, setFeatures] = useState<BusinessFeatureFlags>({
    ...initial,
    receptionistMode,
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = useGuarded(saveHandler);
  async function saveHandler(event: React.FormEvent) {
    event.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await timedFetch(`/api/businesses/${organizationId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ features: savablePatch(features, capabilities) }),
      });
      // A 2xx is the server's confirmation; an unreadable body does not undo it.
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || t("featuresSaveFailed"));
        return;
      }
      setMessage(t("featuresSaved"));
    } catch (err) {
      // No answer is not the same as "not saved": say so when the change may have gone through.
      const failure = classifyFailure(err, { write: true });
      setError(failure.outcomeUnknown ? failureText(failure) : t("featuresSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} aria-busy={saving} className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-navy/50">
        {t("featuresHeading")}
      </h2>
      <p className="text-sm text-navy/60">{t("featuresIntro")}</p>

      <fieldset className="flex flex-col gap-2 rounded-md border border-navy/10 p-3 sm:p-4">
        <legend className="px-1 text-sm font-semibold text-navy">
          {t("receptionist.heading")}
        </legend>
        <label className={ROW}>
          <input
            type="checkbox"
            checked={features.aiReceptionist}
            disabled={!canEdit || saving}
            onChange={(e) =>
              setFeatures((prev) => ({ ...prev, aiReceptionist: e.target.checked }))
            }
          />
          {t("featureFlags.aiReceptionist")}
        </label>

        {modeChoice ? (
          <div role="radiogroup" aria-labelledby="receptionist-mode-label" className="flex flex-col gap-2">
            <p id="receptionist-mode-label" className="text-sm text-navy/70">
              {t("receptionist.modeIntro", { plan: planName })}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {capabilities.receptionistModes.map((mode) => (
                <label
                  key={mode}
                  className="flex min-h-11 items-start gap-2 rounded-md border border-navy/10 bg-white px-3 py-2 text-sm text-navy has-[:checked]:border-navy has-[:checked]:bg-navy/5"
                >
                  <input
                    type="radio"
                    name="receptionistMode"
                    value={mode}
                    className="mt-1"
                    checked={features.receptionistMode === mode}
                    disabled={!canEdit || saving || !features.aiReceptionist}
                    onChange={() =>
                      setFeatures((prev) => ({ ...prev, receptionistMode: mode }))
                    }
                  />
                  <span>
                    <span className="block font-semibold">{t(`receptionist.modes.${mode}.label`)}</span>
                    <span className="block text-navy/70">{t(`receptionist.modes.${mode}.body`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-navy/70">
            {t(`receptionist.fixedMode.${capabilities.receptionistModes[0] ?? "voice"}`, {
              plan: planName,
            })}
          </p>
        )}
      </fieldset>

      {capabilities.liveTransfer !== "hidden" ? (
        <fieldset className="flex flex-col gap-2 rounded-md border border-navy/10 p-3 sm:p-4">
          <legend className="px-1 text-sm font-semibold text-navy">
            {t("liveTransfer.heading")}
          </legend>
          {capabilities.liveTransfer === "included" ? (
            <>
              <label className={ROW}>
                <input
                  type="checkbox"
                  checked={features.callTransfer}
                  disabled={!canEdit || saving}
                  onChange={(e) =>
                    setFeatures((prev) => ({ ...prev, callTransfer: e.target.checked }))
                  }
                />
                {t("liveTransfer.toggle")}
              </label>
              <p className="text-sm text-navy/70">{t("liveTransfer.body")}</p>
            </>
          ) : (
            <p className="flex flex-wrap items-center gap-2 text-sm text-navy/70">
              <span className="rounded-sm border border-navy/20 px-2 py-0.5 text-xs font-semibold text-navy">
                {t("liveTransfer.lockedBadge", { plan: upgradePlanName ?? "" })}
              </span>
              {t("liveTransfer.locked", { plan: upgradePlanName ?? "" })}
            </p>
          )}
        </fieldset>
      ) : null}

      <ul className="grid gap-2 sm:grid-cols-2">
        {FEATURE_KEYS.map((key) => (
          <li key={key}>
            <label className={ROW}>
              <input
                type="checkbox"
                checked={features[key]}
                disabled={!canEdit || saving}
                onChange={(e) =>
                  setFeatures((prev) => ({ ...prev, [key]: e.target.checked }))
                }
              />
              {t(`featureFlags.${key}`)}
            </label>
          </li>
        ))}
      </ul>
      {canEdit ? (
        <button
          type="submit"
          disabled={saving}
          aria-busy={saving}
          className="w-fit rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          <BusyLabel pending={saving} busyLabel={t("saving")}>
            {t("saveFeatures")}
          </BusyLabel>
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-emerald-800">
          {message}
        </p>
      ) : null}
    </form>
  );
}

/**
 * What the form sends: only what this plan lets the owner change. A switch the
 * plan does not offer goes back untouched, so a saved choice survives a plan change.
 */
function savablePatch(
  features: BusinessFeatureFlags,
  capabilities: SettingsCapabilities,
): Partial<BusinessFeatureFlags> {
  const { receptionistMode, callTransfer, ...rest } = features;
  return {
    ...rest,
    ...(capabilities.receptionistModes.length > 1 ? { receptionistMode } : {}),
    ...(capabilities.liveTransfer === "included" ? { callTransfer } : {}),
  };
}
