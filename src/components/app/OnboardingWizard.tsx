"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useGuarded } from "@/lib/client/use-single-flight";
import { timedFetch } from "@/lib/client/timed-fetch";
import { BusyLabel } from "@/components/ui/Spinner";
import { PhoneSetupFlow } from "@/components/app/phone-setup/PhoneSetupFlow";
import type { PhoneSetupView } from "@/product/phone-setup/model";

const NOTIFY = 0;
const REVIEW = 1;
const PHONE = 2;
const FINISH = 3;
const DONE = 4;

export function OnboardingWizard({
  initialNotifyEmail,
  initialGoogleReviewUrl,
  reviewsIncluded,
  alreadyComplete,
  organizationId,
  phoneSetup: initialPhoneSetup,
}: {
  initialNotifyEmail?: string;
  initialGoogleReviewUrl?: string;
  /** The plan includes review automation, so the Google review link step is shown. */
  reviewsIncluded: boolean;
  alreadyComplete: boolean;
  organizationId: string;
  /** Null when it could not be read: the rest of the setup still works. */
  phoneSetup: PhoneSetupView | null;
}) {
  const t = useTranslations("app");
  const router = useRouter();
  const [phoneSetup, setPhoneSetup] = useState(initialPhoneSetup);
  // Someone who left in the middle comes back to where they stopped.
  const [step, setStep] = useState(() => {
    if (alreadyComplete) return DONE;
    const status = initialPhoneSetup?.requestStatus ?? "none";
    if (status === "draft") return PHONE;
    return status === "none" ? NOTIFY : FINISH;
  });
  const afterReview = initialPhoneSetup ? PHONE : FINISH;
  const [notifyEmail, setNotifyEmail] = useState(initialNotifyEmail ?? "");
  const [googleReviewUrl, setGoogleReviewUrl] = useState(
    initialGoogleReviewUrl ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const saveNotify = useGuarded(saveNotifyHandler);
  async function saveNotifyHandler() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await timedFetch("/api/app/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notifyEmail: notifyEmail.trim() || null,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error || t("onboarding.error"));
        return;
      }
      setStep(reviewsIncluded ? REVIEW : afterReview);
    } catch {
      setError(t("onboarding.error"));
    } finally {
      setBusy(false);
    }
  }

  const saveReviewUrl = useGuarded(saveReviewUrlHandler);
  async function saveReviewUrlHandler() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const body: { googleReviewUrl?: string | null } = {};
      if (googleReviewUrl.trim()) {
        body.googleReviewUrl = googleReviewUrl.trim();
      } else {
        body.googleReviewUrl = null;
      }
      const res = await timedFetch("/api/app/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error || t("onboarding.error"));
        return;
      }
      setStep(afterReview);
    } catch {
      setError(t("onboarding.error"));
    } finally {
      setBusy(false);
    }
  }

  const complete = useGuarded(completeHandler);
  async function completeHandler() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await timedFetch("/api/app/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          onboardingCompletedAt: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error || t("onboarding.error"));
        return;
      }
      setStep(DONE);
      router.refresh();
    } catch {
      setError(t("onboarding.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgb(12_20_30/0.04)] sm:p-6">
      {error ? (
        <p className="mb-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {step === NOTIFY ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-navy">
            {t("onboarding.stepNotify")}
          </h2>
          <p className="text-sm text-navy/70">{t("onboarding.stepNotifyIntro")}</p>
          <label className="text-xs text-navy/70">
            {t("settings.notifyEmail")}
            <input
              type="email"
              value={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.value)}
              placeholder={t("settings.notifyEmailPlaceholder")}
              className="mt-1 w-full rounded-md border border-navy/20 px-3 py-2 text-sm text-navy"
            />
          </label>
          <button aria-busy={busy}
            type="button"
            disabled={busy}
            onClick={() => void saveNotify()}
            className="self-start rounded-md bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90 disabled:opacity-50"
          >
            <BusyLabel pending={busy} busyLabel={t("onboarding.saving")}>{t("onboarding.next")}</BusyLabel>
          </button>
        </div>
      ) : null}

      {step === REVIEW ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-navy">
            {t("onboarding.stepReview")}
          </h2>
          <p className="text-sm text-navy/70">{t("onboarding.stepReviewIntro")}</p>
          <label className="text-xs text-navy/70">
            {t("settings.googleReviewUrl")}
            <input
              type="url"
              value={googleReviewUrl}
              onChange={(e) => setGoogleReviewUrl(e.target.value)}
              placeholder="https://g.page/r/…"
              className="mt-1 w-full rounded-md border border-navy/20 px-3 py-2 text-sm text-navy"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button aria-busy={busy}
              type="button"
              disabled={busy}
              onClick={() => void saveReviewUrl()}
              className="rounded-md bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90 disabled:opacity-50"
            >
              <BusyLabel pending={busy} busyLabel={t("onboarding.saving")}>{t("onboarding.next")}</BusyLabel>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setStep(afterReview)}
              className="rounded-md border border-navy/20 px-4 py-2 text-sm font-medium text-navy hover:bg-navy/5"
            >
              {t("onboarding.skip")}
            </button>
          </div>
        </div>
      ) : null}

      {step === PHONE && phoneSetup ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-navy">
            {t("onboarding.stepPhone")}
          </h2>
          <PhoneSetupFlow
            organizationId={organizationId}
            initial={phoneSetup}
            submitLabel={t("onboarding.next")}
            onSaved={(view, { submitted }) => {
              setPhoneSetup(view);
              if (submitted) setStep(FINISH);
            }}
            extraAction={
              <button
                type="button"
                onClick={() => setStep(FINISH)}
                className="min-h-11 rounded-md px-3 py-2 text-sm font-medium text-navy underline underline-offset-2"
              >
                {t("onboarding.skip")}
              </button>
            }
          />
        </div>
      ) : null}

      {step === FINISH ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-navy">
            {t("onboarding.stepFinish")}
          </h2>
          <p className="text-sm text-navy/70">{t("onboarding.stepFinishIntro")}</p>
          {phoneSetup ? (
            <div className="rounded-lg bg-navy/[0.04] p-4 text-sm text-navy/80">
              <p>
                {t(
                  phoneSetup.requestStatus === "none" || phoneSetup.requestStatus === "draft"
                    ? "onboarding.phoneMissing"
                    : "onboarding.phoneSaved",
                )}
              </p>
              <button
                type="button"
                onClick={() => setStep(PHONE)}
                className="mt-1 py-1.5 font-semibold text-navy underline underline-offset-2"
              >
                {t("onboarding.phoneReview")}
              </button>
            </div>
          ) : null}
          <button aria-busy={busy}
            type="button"
            disabled={busy}
            onClick={() => void complete()}
            className="self-start rounded-md bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90 disabled:opacity-50"
          >
            <BusyLabel pending={busy} busyLabel={t("onboarding.saving")}>{t("onboarding.complete")}</BusyLabel>
          </button>
        </div>
      ) : null}

      {step === DONE ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-navy">
            {t("onboarding.done")}
          </h2>
          <p className="text-sm text-navy/70">{t("onboarding.doneIntro")}</p>
          <Link
            href="/app/calls/settings"
            className="self-start rounded-md bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90"
          >
            {t("onboarding.goPhone")}
          </Link>
          <Link
            href="/app/settings"
            className="self-start rounded-md border border-navy/20 px-4 py-2 text-sm font-medium text-navy hover:bg-navy/5"
          >
            {t("onboarding.goSettings")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
