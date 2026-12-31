"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BusyLabel } from "@/components/ui/Spinner";
import { APP_CARD } from "@/components/app/card-classes";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useGuarded } from "@/lib/client/use-single-flight";
import { CARRIER_GUIDES } from "@/product/phone-setup/carriers";
import type { PhoneSetupView } from "@/product/phone-setup/model";
import { ForwardingCheck } from "./ForwardingCheck";
import { PhoneSetupFlow } from "./PhoneSetupFlow";
import { CarrierInstructions, prettyPhone, StageList } from "./shared";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-navy/25 bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/5 disabled:opacity-60";

/** How this business is connected today, what is left to do, and how to change it. */
export function PhoneConnectionPanel({
  organizationId,
  initial,
}: {
  organizationId: string;
  initial: PhoneSetupView;
}) {
  const t = useTranslations("app.phoneSetup");
  const modes = useTranslations("app.coverage.modes");
  const locale = useLocale();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [editing, setEditing] = useState(initial.requestStatus === "draft");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = useGuarded(async () => {
    setBusy(true);
    setError(false);
    try {
      const res = await timedFetch(`/api/businesses/${organizationId}/phone-setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_forwarding" }),
      });
      const data = (await res.json().catch(() => null)) as { phoneSetup?: PhoneSetupView } | null;
      if (!res.ok || !data?.phoneSetup) return setError(true);
      setView(data.phoneSetup);
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  });

  const { current } = view;
  const none = t("panel.notSet");
  const carrier = current.carrier;
  const rows: [string, string][] = [
    [t("panel.method"), current.method ? t(`methods.${current.method}.title`) : none],
    [t("panel.mode"), current.method ? modes(`${current.mode}.title`) : none],
    [t("panel.dedicatedNumber"), prettyPhone(current.tradecatchNumberE164) || t("panel.noNumber")],
    [t("panel.existingNumber"), prettyPhone(current.existingNumberE164) || none],
    [t("panel.cellphone"), prettyPhone(current.contractorPhoneE164) || none],
    [
      t("panel.carrier"),
      carrier
        ? carrier === "voip" || carrier === "other"
          ? t(`carriers.${carrier}`)
          : CARRIER_GUIDES[carrier].name
        : none,
    ],
    [
      t("panel.lastVerified"),
      view.lastVerifiedAt
        ? new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
            dateStyle: "long",
            timeStyle: "short",
          }).format(new Date(view.lastVerifiedAt))
        : t("panel.neverVerified"),
    ],
  ];

  return (
    <section aria-labelledby="phone-connection-title" className={`${APP_CARD} flex flex-col gap-5`}>
      <header>
        <h2 id="phone-connection-title" className="font-heading text-xl font-extrabold text-navy">
          {t("panel.title")}
        </h2>
        <p className="mt-1 text-sm text-navy/80">{t("panel.intro")}</p>
      </header>

      {view.changePending ? (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">
            {t("panel.changePending", {
              method: view.request.method ? t(`methods.${view.request.method}.title`) : "",
              mode: view.request.mode ? modes(`${view.request.mode}.title`) : "",
            })}
          </p>
          <p className="mt-1">{t("panel.changePendingBody")}</p>
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-[1.5fr_1fr]">
        <dl className="m-0 text-sm">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-t border-navy/10 py-2.5 first:border-t-0 first:pt-0"
            >
              <dt className="text-navy/70">{label}</dt>
              <dd className="font-medium text-navy">{value}</dd>
            </div>
          ))}
        </dl>
        {current.method && view.stage ? (
          <div>
            <h3 className="mb-3 text-sm font-semibold text-navy">{t("stagesLabel")}</h3>
            <StageList method={current.method} stage={view.stage} />
          </div>
        ) : null}
      </div>

      {view.outstanding.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-navy">{t("panel.outstanding")}</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy/80">
            {view.outstanding.map((action) => (
              <li key={action}>{t(`actions.${action}`)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {view.instructions && !editing ? <CarrierInstructions data={view.instructions} /> : null}
      {view.stage === "carrier_action_required" && !view.changePending && view.canEdit ? (
        <div className="flex flex-col items-start gap-2">
          <button type="button" className={BUTTON} disabled={busy} aria-busy={busy} onClick={() => void confirm()}>
            <BusyLabel pending={busy} busyLabel={t("saving")}>{t("panel.forwardingDone")}</BusyLabel>
          </button>
          <p className="text-sm text-navy/80">{t("panel.forwardingDoneHint")}</p>
        </div>
      ) : null}
      {view.current.method === "carrier_forwarding" && view.activated && view.canEdit ? (
        // The page reads the new verification from the server once a check passes.
        <ForwardingCheck organizationId={organizationId} onPassed={() => window.location.reload()} />
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-700">{t("errors.save")}</p> : null}
      {notice ? <p role="status" className="text-sm font-medium text-green-800">{notice}</p> : null}

      <div className="flex flex-wrap gap-2">
        {view.canEdit ? (
          <button
            type="button"
            className={BUTTON}
            aria-expanded={editing}
            aria-controls="phone-setup-editor"
            onClick={() => {
              setEditing(!editing);
              setNotice(null);
            }}
          >
            {editing ? t("panel.close") : t(current.method ? "panel.change" : "panel.start")}
          </button>
        ) : null}
        {view.activated ? (
          <a href="#connection-test" className={BUTTON}>
            {t("panel.test")}
          </a>
        ) : null}
      </div>

      <div id="phone-setup-editor" hidden={!editing} className="border-t border-navy/10 pt-5">
        {editing ? (
          <PhoneSetupFlow
            organizationId={organizationId}
            initial={view}
            submitLabel={t(view.activated ? "panel.request" : "panel.save")}
            onSaved={(next, { submitted, waiting }) => {
              setView(next);
              if (submitted) {
                setEditing(false);
                setNotice(t(waiting ? "panel.requested" : "saved"));
                router.refresh();
              }
            }}
          />
        ) : null}
      </div>
    </section>
  );
}
