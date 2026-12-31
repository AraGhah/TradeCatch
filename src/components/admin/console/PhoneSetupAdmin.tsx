"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BusyLabel } from "@/components/ui/Spinner";
import { CarrierInstructions, prettyPhone, StageList } from "@/components/app/phone-setup/shared";
import { ForwardingCheck } from "@/components/app/phone-setup/ForwardingCheck";
import { CARRIER_GUIDES, codesNeedRecheck } from "@/product/phone-setup/carriers";
import type { PhoneSetupView } from "@/product/phone-setup/model";
import { adminFetch, useAdminAction, useAdminData, useAdminPermissions } from "./api";
import {
  Badge,
  DataState,
  Field,
  Notice,
  card,
  dangerButton,
  formatDateTime,
  inputClass,
  primaryButton,
  secondaryButton,
  useLoadErrorText,
  useLocaleTag,
} from "./ui";

/** Error codes with their own sentence under app.phoneSetup.admin.errors. */
const KNOWN = new Set([
  "line_is_live",
  "already_assigned",
  "number_in_use",
  "customer_own_number",
  "owner_phone_missing",
  "setup_not_submitted",
  "purchase_locked",
  "provider_not_configured",
  "no_number_available",
  "provider_failed",
  "not_ready",
  "forbidden",
  "invalid",
]);

/** One customer's phone setup: what they asked for, what is live, what is left. */
export function PhoneSetupAdmin({
  organizationId,
  businessName,
  planLabel,
}: {
  organizationId: string;
  businessName: string;
  planLabel: string;
}) {
  const t = useTranslations("app.phoneSetup");
  const modes = useTranslations("app.coverage.modes");
  const locale = useLocaleTag();
  const loadError = useLoadErrorText();
  const url = `/api/admin/businesses/${encodeURIComponent(organizationId)}/phone-setup`;
  const { data, error, loading, refresh } = useAdminData<{ ok: true; phoneSetup: PhoneSetupView }>(url);
  const { can, known } = useAdminPermissions();
  const action = useAdminAction();
  const [number, setNumber] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [recheck] = useState(() => codesNeedRecheck(new Date()));
  const view = data?.phoneSetup;
  const writable = known && can("business.write");
  const canBuy = known && can("admin.manage");

  async function run(body: Record<string, unknown>) {
    setDone(false);
    const result = await action.run(() => adminFetch(url, { method: "POST", body }));
    if (result) {
      setNumber("");
      setConfirm("");
      setDone(true);
      refresh();
    }
  }

  // What the customer wants now: the waiting request if there is one.
  const asked = view && view.requestStatus !== "none" ? view.request : null;
  const method = asked?.method ?? view?.current.method ?? null;
  const mode = asked?.mode ?? (view?.current.method ? view.current.mode : null);
  const carrier = asked?.carrier ?? view?.current.carrier;
  const device = asked?.device ?? view?.current.device;
  const stage = view?.pendingStage ?? view?.stage;
  const stageMethod = view?.pendingStage ? asked?.method : view?.current.method;
  const none = t("panel.notSet");
  const code = action.error?.code;

  return (
    <section className={`${card} flex flex-col gap-5`} aria-labelledby="admin-phone-setup">
      <div>
        <h2 id="admin-phone-setup" className="font-semibold text-navy">{t("admin.title")}</h2>
        <p className="mt-1 text-sm text-navy/70">{t("admin.intro")}</p>
      </div>
      <DataState
        loading={loading}
        error={error}
        hasData={Boolean(view)}
        onRetry={refresh}
        errorText={loadError(error, t("admin.loadError"))}
      >
        {view ? (
          <>
            {view.changePending ? <Notice tone="warn">{t("admin.pending")}</Notice> : null}
            <div className="grid gap-6 md:grid-cols-[1.6fr_1fr]">
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {(
                  [
                    [t("admin.business"), businessName],
                    [t("admin.plan"), planLabel],
                    [t("admin.request"), t(`admin.requestStatus.${view.requestStatus}`)],
                    [t("panel.method"), method ? t(`methods.${method}.title`) : none],
                    [t("panel.mode"), mode ? modes(`${mode}.title`) : none],
                    [
                      t("admin.area"),
                      [asked?.preferredCity, asked?.preferredAreaCode].filter(Boolean).join(", ") || none,
                    ],
                    [
                      t("panel.existingNumber"),
                      prettyPhone(asked?.existingNumberE164 ?? view.current.existingNumberE164) || none,
                    ],
                    [t("admin.assigned"), prettyPhone(view.current.tradecatchNumberE164) || none],
                    [
                      t("panel.cellphone"),
                      prettyPhone(asked?.contractorPhoneE164 ?? view.current.contractorPhoneE164) || none,
                    ],
                    [
                      t("panel.carrier"),
                      carrier
                        ? carrier === "voip" || carrier === "other"
                          ? t(`carriers.${carrier}`)
                          : CARRIER_GUIDES[carrier].name
                        : none,
                    ],
                    [t("fields.device"), device ? t(`devices.${device}`) : none],
                    [
                      t("fields.personalUse"),
                      asked?.usedForPersonal === undefined ? none : t(asked.usedForPersonal ? "yes" : "no"),
                    ],
                    [t("fields.voicemail"), asked?.voicemail ? t(`voicemail.${asked.voicemail}`) : none],
                    [t("admin.routing"), t(`admin.routingResult.${view.numberRouting}`)],
                    [
                      t("panel.lastVerified"),
                      view.lastVerifiedAt
                        ? formatDateTime(view.lastVerifiedAt, locale)
                        : t("panel.neverVerified"),
                    ],
                  ] as [string, string][]
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-navy/70">{label}</dt>
                    <dd className="font-medium break-words text-navy">{value}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-navy/70">{t("admin.answering")}</dt>
                  <dd>
                    <Badge tone={view.activated ? "good" : "neutral"}>{t(view.activated ? "yes" : "no")}</Badge>
                  </dd>
                </div>
              </dl>
              {stage && stageMethod ? (
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-navy">{t("stagesLabel")}</h3>
                  <StageList method={stageMethod} stage={stage} />
                </div>
              ) : null}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-navy">{t("admin.readiness")}</h3>
              {view.outstanding.length === 0 ? (
                <p className="mt-1 text-sm text-navy/80">{t("admin.nothingLeft")}</p>
              ) : (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy/80">
                  {view.outstanding.map((item) => (
                    <li key={item}>{t(`admin.actions.${item}`)}</li>
                  ))}
                </ul>
              )}
            </div>

            {view.instructions ? <CarrierInstructions data={view.instructions} /> : null}
            {view.instructions && recheck ? <Notice tone="warn">{t("admin.recheckCodes")}</Notice> : null}
            {writable && view.activated && view.current.method === "carrier_forwarding" ? (
              <ForwardingCheck organizationId={organizationId} onPassed={refresh} />
            ) : null}

            {action.error ? (
              <Notice tone="bad">
                {code && KNOWN.has(code) ? t(`admin.errors.${code}`) : t("admin.errors.default")}
              </Notice>
            ) : null}
            {done ? <Notice tone="good" onClose={() => setDone(false)}>{t("admin.done")}</Notice> : null}
            {known && !writable ? <Notice tone="neutral">{t("admin.readOnly")}</Notice> : null}

            {writable ? (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={action.pending || !view.current.tradecatchNumberE164}
                    onClick={() => void run({ action: "check_routing" })}
                  >
                    {t("admin.checkRouting")}
                  </button>
                  {view.requestStatus === "submitted" ? (
                    <button
                      type="button"
                      className={primaryButton}
                      disabled={action.pending || view.blockers.length > 0}
                      onClick={() => void run({ action: "apply_setup" })}
                    >
                      <BusyLabel pending={action.pending} busyLabel={t("saving")}>{t("admin.apply")}</BusyLabel>
                    </button>
                  ) : null}
                  {view.canRestore ? (
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={action.pending}
                      onClick={() => void run({ action: "restore_previous" })}
                    >
                      {t("admin.restore")}
                    </button>
                  ) : null}
                </div>

                {view.activated ? null : (
                  <form
                    className="flex flex-col gap-2 border-t border-navy/10 pt-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void run({ action: "assign_number", number });
                    }}
                  >
                    <Field label={t("admin.assignLabel")} htmlFor="ps-number" hint={t("admin.assignHint")}>
                      <input
                        id="ps-number"
                        type="tel"
                        maxLength={32}
                        required
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <button type="submit" className={`${secondaryButton} w-fit`} disabled={action.pending || !number.trim()}>
                      {t("admin.assign")}
                    </button>
                  </form>
                )}

                {canBuy && !view.current.tradecatchNumberE164 && view.provisionState === "idle" ? (
                  <form
                    className="flex flex-col gap-2 border-t border-navy/10 pt-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void run({ action: "provision_number", confirm });
                    }}
                  >
                    <Field label={t("admin.buyLabel")} htmlFor="ps-buy" hint={t("admin.buyHint")}>
                      <input
                        id="ps-buy"
                        autoComplete="off"
                        maxLength={3}
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                    <button type="submit" className={`${dangerButton} w-fit`} disabled={action.pending || confirm !== "BUY"}>
                      {t("admin.buy")}
                    </button>
                  </form>
                ) : null}
                {canBuy && view.provisionState === "uncertain" ? (
                  <div className="flex flex-col gap-2 border-t border-navy/10 pt-4 text-sm text-navy/80">
                    <p>{t("admin.uncertain")}</p>
                    <button
                      type="button"
                      className={`${secondaryButton} w-fit`}
                      disabled={action.pending}
                      onClick={() => void run({ action: "release_purchase_lock" })}
                    >
                      {t("admin.releaseLock")}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </DataState>
    </section>
  );
}
