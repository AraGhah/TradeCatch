"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  CARRIER_GUIDES,
  type ForwardingInstructions,
} from "@/product/phone-setup/carriers";
import {
  DEDICATED_STAGES,
  FORWARDING_STAGES,
  type ConnectionStage,
} from "@/product/phone-setup/model";
import type { CallRoutingMethod } from "@/product/telephony/types";

/** "+15145550142" → "514 555-0142" for reading; the stored value stays E.164. */
export function prettyPhone(e164: string | null | undefined): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164 ?? "");
  return m ? `${m[1]} ${m[2]}-${m[3]}` : (e164 ?? "");
}

/** Where a setup stands. Each step comes from a fact, never from a form. */
export function StageList({
  method,
  stage,
}: {
  method: CallRoutingMethod;
  stage: ConnectionStage;
}) {
  const t = useTranslations("app.phoneSetup");
  const stages: readonly ConnectionStage[] =
    method === "carrier_forwarding" ? FORWARDING_STAGES : DEDICATED_STAGES;
  const current = stages.indexOf(stage);
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0 text-sm" aria-label={t("stagesLabel")}>
      {stages.map((name, index) => {
        const done = index < current || stage === "active";
        const here = index === current;
        return (
          <li
            key={name}
            aria-current={here ? "step" : undefined}
            className={`flex items-center gap-2.5 ${here ? "font-semibold text-navy" : "text-navy/70"}`}
          >
            <span
              aria-hidden
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums ${
                done
                  ? "border-green-700 bg-green-700 text-white"
                  : here
                    ? "border-navy bg-navy text-white"
                    : "border-navy/25 text-navy/70"
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span>
              {t(`stages.${name}`)}
              {done ? <span className="sr-only"> ({t("stageDone")})</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const CODE_ACTION =
  "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 font-sans text-sm font-semibold text-navy underline underline-offset-2 hover:bg-navy/5";

/**
 * A code to dial, with a copy button. On Android it also opens in the phone app
 * (the customer still presses call); iPhones refuse links with * and #.
 */
function DialCode({ code, label, dial }: { code: string; label: string; dial: boolean }) {
  const t = useTranslations("app.phoneSetup.guide");
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard access: the code stays on screen to be typed.
    }
  }
  return (
    <dd className="flex flex-wrap items-center gap-x-2 font-mono text-[15px] text-navy">
      <span className="break-all">{code}</span>
      <button type="button" className={CODE_ACTION} onClick={() => void copy()} aria-label={`${t("copy")}: ${label} ${code}`}>
        {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}
        <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
      </button>
      {dial ? (
        <a href={`tel:${encodeURIComponent(code)}`} className={CODE_ACTION} aria-label={`${t("dial")}: ${label} ${code}`}>
          <Phone aria-hidden className="h-4 w-4" />
          {t("dial")}
        </a>
      ) : null}
    </dd>
  );
}

export function CarrierInstructions({ data }: { data: ForwardingInstructions }) {
  const t = useTranslations("app.phoneSetup");
  const guide = CARRIER_GUIDES[data.carrier];
  const android = data.device === "android";
  const named = data.carrier !== "other" && data.carrier !== "voip";
  return (
    <div className="rounded-lg border border-navy/10 bg-navy/[0.03] p-4 text-sm text-navy/80">
      <h3 className="font-semibold text-navy">
        {named ? t("guide.titleCarrier", { carrier: guide.name }) : t("guide.title")}
      </h3>
      <p className="mt-1">{t("guide.youDoIt")}</p>
      {data.ready ? null : (
        <p className="mt-2 font-medium text-navy">{t("guide.notYet")}</p>
      )}

      {data.kind === "codes" ? (
        <>
          {data.ready ? <p className="mt-2">{t("guide.dialFromPhone")}</p> : null}
          <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
            {data.steps.map((step) => (
              <li key={step.case} className="border-t border-navy/10 pt-3">
                <p className="font-medium text-navy">{t(`guide.cases.${step.case}`)}</p>
                {step.cancel ? (
                  <dl className="mt-1 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr] sm:items-center">
                    <dt>{t("guide.turnOn")}</dt>
                    {step.activate ? (
                      <DialCode code={step.activate} label={t("guide.turnOn")} dial={android} />
                    ) : (
                      <dd className="text-navy">{t("guide.codeLater")}</dd>
                    )}
                    <dt>{t("guide.turnOff")}</dt>
                    <DialCode code={step.cancel} label={t("guide.turnOff")} dial={android} />
                    {step.status ? (
                      <>
                        <dt>{t("guide.checkStatus")}</dt>
                        <DialCode code={step.status} label={t("guide.checkStatus")} dial={android} />
                      </>
                    ) : null}
                  </dl>
                ) : (
                  <p className="mt-1">{t("guide.noCode")}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : data.kind === "menu" ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          {(["open", "choose", "enter", "confirm"] as const).map((step) => (
            <li key={step}>
              {step === "choose"
                ? data.steps.some((s) => s.case === "all")
                  ? t("guide.menu.chooseAll")
                  : t("guide.menu.chooseMissed")
                : t(`guide.menu.${step}`)}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2">{t("guide.contact")}</p>
      )}

      {data.notes.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 pl-5">
          {data.notes.map((note) => (
            <li key={note}>{t(`guide.notes.${note}`)}</li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3">{t("guide.voicemail")}</p>
      {data.source ? (
        <p className="mt-3">
          <a
            href={data.source}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-navy underline underline-offset-2"
          >
            {t("guide.source", { carrier: guide.name })}
            <ExternalLink aria-hidden className="h-3.5 w-3.5" />
            <span className="sr-only">{t("guide.newTab")}</span>
          </a>
          {data.kind === "contact" ? null : (
            <span className="ml-2 text-navy/70">{t("guide.checkedOn", { date: data.checkedOn })}</span>
          )}
        </p>
      ) : null}
    </div>
  );
}
