"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";

import { useGuarded } from "@/lib/client/use-single-flight";
import { timedFetch } from "@/lib/client/timed-fetch";
import { BusyLabel } from "@/components/ui/Spinner";
import { BusinessHoursForm } from "@/components/app/coverage/BusinessHoursForm";
import { FIELD, PRIMARY, SECONDARY } from "@/components/app/coverage/styles";
import { PhoneSetupFlow } from "@/components/app/phone-setup/PhoneSetupFlow";
import { StageList } from "@/components/app/phone-setup/shared";
import type { BusinessHours } from "@/product/business-hours/model";
import type { PhoneSetupView } from "@/product/phone-setup/model";

const STEPS = ["business", "hours", "phone", "availability", "test"] as const;
type Step = (typeof STEPS)[number] | "done";

export type OnboardingBusiness = {
  name: string;
  industry: string;
  phone: string;
  services: string[];
  serviceAreas: string[];
  languages: ("fr" | "en")[];
};

const items = (text: string) =>
  [...new Set(text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean))].slice(0, 40);

export function OnboardingWizard({
  initialNotifyEmail,
  initialGoogleReviewUrl,
  reviewsIncluded,
  alreadyComplete,
  organizationId,
  business,
  hours: initialHours,
  phoneSetup: initialPhoneSetup,
}: {
  initialNotifyEmail?: string;
  initialGoogleReviewUrl?: string;
  /** The plan includes review automation, so the Google review link is asked for. */
  reviewsIncluded: boolean;
  alreadyComplete: boolean;
  organizationId: string;
  business: OnboardingBusiness;
  hours: { businessHours: BusinessHours; timezone: string };
  /** Null when it could not be read: the rest of the setup still works. */
  phoneSetup: PhoneSetupView | null;
}) {
  const t = useTranslations("app");
  const router = useRouter();
  const [phoneSetup, setPhoneSetup] = useState(initialPhoneSetup);
  const [hours, setHours] = useState(initialHours);
  // Someone who left in the middle comes back to where they stopped.
  const [step, setStep] = useState<Step>(() => {
    if (alreadyComplete) return "done";
    const status = initialPhoneSetup?.requestStatus ?? "none";
    if (status === "draft") return "phone";
    return status === "none" ? "business" : "test";
  });
  const [info, setInfo] = useState(() => ({
    name: business.name,
    industry: business.industry,
    phone: business.phone,
    services: business.services.join(", "),
    serviceAreas: business.serviceAreas.join(", "),
    languages: business.languages,
    notifyEmail: initialNotifyEmail ?? "",
    googleReviewUrl: initialGoogleReviewUrl ?? "",
  }));
  const [invalid, setInvalid] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const afterHours: Step = initialPhoneSetup ? "phone" : "test";

  async function send(url: string, method: "PUT" | "PATCH", body: object): Promise<boolean> {
    const res = await timedFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return true;
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      code?: string;
      issues?: { field: string }[];
    } | null;
    setInvalid(data?.issues?.map((i) => i.field) ?? []);
    setError(data?.code === "invalid" ? t("onboarding.check") : (data?.error ?? t("onboarding.error")));
    return false;
  }

  const run = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setError(null);
    setInvalid([]);
    try {
      await work();
    } catch {
      setError(t("onboarding.error"));
    } finally {
      setBusy(false);
    }
  };

  const saveBusiness = useGuarded(
    run(async () => {
      const saved =
        (await send(`/api/businesses/${organizationId}/business-info`, "PUT", {
          name: info.name,
          industry: info.industry,
          phone: info.phone,
          services: items(info.services),
          serviceAreas: items(info.serviceAreas),
          languages: info.languages,
        })) &&
        (await send("/api/app/settings", "PATCH", {
          notifyEmail: info.notifyEmail.trim() || null,
          ...(reviewsIncluded ? { googleReviewUrl: info.googleReviewUrl.trim() || null } : {}),
        }));
      if (saved) setStep("hours");
    }),
  );

  const complete = useGuarded(
    run(async () => {
      if (
        await send("/api/app/settings", "PATCH", {
          onboardingCompletedAt: new Date().toISOString(),
        })
      ) {
        setStep("done");
        router.refresh();
      }
    }),
  );

  const text = (
    field: "name" | "industry" | "phone" | "services" | "serviceAreas" | "notifyEmail" | "googleReviewUrl",
    label: string,
    options: { type?: string; hint?: string; required?: boolean; placeholder?: string; autoComplete?: string } = {},
  ) => (
    <Labelled label={label} hint={options.hint}>
      {(ids) => (
        <input
          {...ids}
          type={options.type ?? "text"}
          required={options.required}
          placeholder={options.placeholder}
          autoComplete={options.autoComplete}
          aria-invalid={invalid.includes(field)}
          value={info[field]}
          onChange={(e) => setInfo({ ...info, [field]: e.target.value })}
          className={`${FIELD} mt-1.5 block w-full`}
        />
      )}
    </Labelled>
  );

  const back = (to: Step) => (
    <button
      type="button"
      onClick={() => setStep(to)}
      className="min-h-11 rounded-md px-3 py-2 text-sm font-medium text-navy underline underline-offset-2"
    >
      {t("onboarding.back")}
    </button>
  );
  const skip = (to: Step) => (
    <button
      type="button"
      onClick={() => setStep(to)}
      className="min-h-11 rounded-md px-3 py-2 text-sm font-medium text-navy underline underline-offset-2"
    >
      {t("onboarding.skip")}
    </button>
  );

  const index = STEPS.indexOf(step as (typeof STEPS)[number]);
  const verified = phoneSetup?.stage === "active" && Boolean(phoneSetup.lastVerifiedAt);
  const phoneChosen =
    phoneSetup && phoneSetup.requestStatus !== "none" && phoneSetup.requestStatus !== "draft";

  return (
    <div className="rounded-xl border border-navy/10 bg-white p-5 shadow-[0_1px_2px_rgb(12_20_30/0.04)] sm:p-6">
      {step === "done" ? null : (
        <div className="mb-5">
          <p className="text-sm text-navy/70">
            {t("onboarding.progress", { current: index + 1, total: STEPS.length })}
          </p>
          <div aria-hidden className="mt-2 flex gap-1.5">
            {STEPS.map((name, i) => (
              <span key={name} className={`h-1.5 flex-1 rounded-full ${i <= index ? "bg-navy" : "bg-navy/15"}`} />
            ))}
          </div>
          <h2 className="mt-4 text-lg font-semibold text-navy">{t(`onboarding.steps.${step}.title`)}</h2>
          <p className="mt-1 text-sm text-navy/80">{t(`onboarding.steps.${step}.intro`)}</p>
        </div>
      )}
      {error ? (
        <p className="mb-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {step === "business" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveBusiness();
          }}
          className="flex flex-col gap-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {text("name", t("onboarding.fields.name"), { required: true, autoComplete: "organization" })}
            {text("industry", t("onboarding.fields.industry"), {
              placeholder: t("onboarding.fields.industryPlaceholder"),
            })}
            {text("services", t("onboarding.fields.services"), { hint: t("onboarding.fields.listHint") })}
            {text("serviceAreas", t("onboarding.fields.areas"), { hint: t("onboarding.fields.listHint") })}
            {text("phone", t("onboarding.fields.phone"), { type: "tel", autoComplete: "tel" })}
            {text("notifyEmail", t("settings.notifyEmail"), {
              type: "email",
              autoComplete: "email",
              hint: t("onboarding.stepNotifyIntro"),
            })}
            {reviewsIncluded
              ? text("googleReviewUrl", t("settings.googleReviewUrl"), {
                  type: "url",
                  hint: t("onboarding.stepReviewIntro"),
                })
              : null}
          </div>
          <fieldset className="min-w-0">
            <legend className="text-sm font-medium text-navy">{t("onboarding.fields.languages")}</legend>
            <div className="mt-1 flex gap-5">
              {(["fr", "en"] as const).map((lang) => (
                <label key={lang} className="flex min-h-11 items-center gap-2 text-sm text-navy">
                  <input
                    type="checkbox"
                    checked={info.languages.includes(lang)}
                    onChange={() => {
                      const next = info.languages.includes(lang)
                        ? info.languages.filter((l) => l !== lang)
                        : [...info.languages, lang];
                      if (next.length) setInfo({ ...info, languages: next });
                    }}
                    className="h-5 w-5 accent-navy"
                  />
                  {t(`phoneSetup.languages.${lang}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" disabled={busy} aria-busy={busy} className={`${PRIMARY} self-start`}>
            <BusyLabel pending={busy} busyLabel={t("onboarding.saving")}>{t("onboarding.next")}</BusyLabel>
          </button>
        </form>
      ) : null}

      {step === "hours" ? (
        <BusinessHoursForm
          organizationId={organizationId}
          initial={hours.businessHours}
          timezone={hours.timezone}
          submitLabel={t("onboarding.next")}
          onSaved={(businessHours, timezone) => {
            setHours({ businessHours, timezone });
            setStep(afterHours);
          }}
          extraAction={back("business")}
        />
      ) : null}

      {(step === "phone" || step === "availability") && phoneSetup ? (
        <PhoneSetupFlow
          key={step}
          part={step === "phone" ? "connection" : "answering"}
          organizationId={organizationId}
          initial={phoneSetup}
          businessHours={hours.businessHours}
          submitLabel={t("onboarding.next")}
          onSaved={(view, { submitted }) => {
            setPhoneSetup(view);
            if (submitted) setStep(step === "phone" ? "availability" : "test");
          }}
          extraAction={
            <>
              {back(step === "phone" ? "hours" : "phone")}
              {skip("test")}
            </>
          }
        />
      ) : null}

      {step === "test" ? (
        <div className="flex flex-col gap-4">
          {phoneSetup ? (
            <div className="rounded-lg bg-navy/[0.04] p-4 text-sm text-navy/80">
              <p>{t(phoneChosen ? "onboarding.phoneSaved" : "onboarding.phoneMissing")}</p>
              {phoneChosen && phoneSetup.current.method && phoneSetup.stage ? (
                <div className="mt-4">
                  <StageList method={phoneSetup.current.method} stage={phoneSetup.stage} />
                </div>
              ) : null}
              <p className="mt-4 font-medium text-navy">
                {t(verified ? "onboarding.verified" : "onboarding.notVerified")}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-5">
                <button
                  type="button"
                  onClick={() => setStep("phone")}
                  className="min-h-11 font-semibold text-navy underline underline-offset-2"
                >
                  {t("onboarding.phoneReview")}
                </button>
                {phoneSetup.activated ? (
                  <Link
                    href={{ pathname: "/app/calls/settings", hash: "connection-test" }}
                    className="inline-flex min-h-11 items-center font-semibold text-navy underline underline-offset-2"
                  >
                    {t("onboarding.testNow")}
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
          <button
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void complete()}
            className={`${PRIMARY} self-start`}
          >
            <BusyLabel pending={busy} busyLabel={t("onboarding.saving")}>{t("onboarding.complete")}</BusyLabel>
          </button>
        </div>
      ) : null}

      {step === "done" ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-navy">{t("onboarding.done")}</h2>
          <p className="text-sm text-navy/80">{t("onboarding.doneIntro")}</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/app/calls/settings" className={`${PRIMARY} inline-flex items-center`}>
              {t("onboarding.goPhone")}
            </Link>
            <Link href="/app/settings" className={`${SECONDARY} inline-flex items-center`}>
              {t("onboarding.goSettings")}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Labelled({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      {children({ id, "aria-describedby": hint ? `${id}-hint` : undefined })}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[13px] leading-snug text-navy/70">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
