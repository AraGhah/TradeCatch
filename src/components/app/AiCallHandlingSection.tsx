"use client";

import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BusyLabel } from "@/components/ui/Spinner";
import { useRef, useState } from "react";
import type { AiCallHandlingView } from "@/product/telephony/ai-call-handling-service";
import type {
  AiCallMode,
  CallRoutingMethod,
  PersonalCallPolicy,
  UnknownCallerPolicy,
} from "@/product/telephony/types";

import { timedFetch } from "@/lib/client/timed-fetch";
import { APP_CARD } from "@/components/app/card-classes";
import { planDisplayName } from "@/lib/plan-names";
import { describeHours } from "@/product/business-hours/format";
import { modeRingsPhone } from "@/product/telephony/coverage";
import { BusinessHoursForm } from "./coverage/BusinessHoursForm";
import { ModeCards } from "./coverage/ModeCards";
import { ScheduleEditor, scheduleProblem, starterSchedule } from "./coverage/ScheduleEditor";
import { WeekCoverage } from "./coverage/WeekCoverage";
const INPUT =
  "mt-1 w-full rounded-md border border-navy/20 px-3 py-2 text-sm text-navy disabled:bg-navy/5";
const CARD = APP_CARD;
const BUTTON =
  "rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const SECONDARY =
  "rounded-md border border-navy/20 bg-white px-4 py-2 text-sm font-semibold text-navy disabled:opacity-50";

type Contact = { e164: string; label: string };

type TestState =
  | {
      status:
        | "not_started"
        | "expired"
        | "waiting"
        | "verified"
        | "unproven"
        | "answered_by_you"
        | "ai_off_now";
    }
  | { status: "other_path"; path: string };

/** "+15145550142" → "514 555-0142" for reading; the stored value stays E.164. */
function pretty(e164: string | null | undefined): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164 ?? "");
  return m ? `${m[1]} ${m[2]}-${m[3]}` : (e164 ?? "");
}

export function AiCallHandlingSection({
  organizationId,
  initial,
  focused = false,
}: {
  organizationId: string;
  initial: AiCallHandlingView;
  /**
   * The "Answering hours" page: mode and hours only. Personal contacts and the
   * test call stay on Phone settings; saved values are sent back unchanged.
   */
  focused?: boolean;
}) {
  const t = useTranslations("app.aiCallHandling");
  const tc = useTranslations("app.coverage");
  const locale = useLocale();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [mode, setMode] = useState<AiCallMode>(initial.requestedMode);
  const [schedule, setSchedule] = useState(
    initial.aiSchedule ?? starterSchedule(initial.businessHours),
  );
  // How the phone is connected is chosen in the panel above, never here.
  const method: CallRoutingMethod = initial.routingMethod;
  const [contractor, setContractor] = useState(initial.contractorPhoneE164 ?? "");
  const [businessPhone, setBusinessPhone] = useState(initial.businessPhoneE164 ?? "");
  const [ringTimeout, setRingTimeout] = useState(Math.min(initial.ringTimeoutSeconds, 40));
  const [contacts, setContacts] = useState<Contact[]>(
    (initial.personalContacts ?? []).map((c) => ({ e164: c.e164, label: c.label ?? "" })),
  );
  // Call transfer is not offered, so a saved "transfer" policy is shown as taking a message.
  const [policy, setPolicy] = useState<PersonalCallPolicy>(
    initial.personalCallPolicy === "transfer" ? "message" : initial.personalCallPolicy,
  );
  const [messageFr, setMessageFr] = useState(initial.personalCallMessage.fr);
  const [messageEn, setMessageEn] = useState(initial.personalCallMessage.en);
  const [unknownPolicy, setUnknownPolicy] = useState<UnknownCallerPolicy>(
    initial.unknownCallerPolicy,
  );
  const [busy, setBusy] = useState<null | "save" | "test" | "check" | "number">(null);
  // One request at a time across the form and the test buttons, held synchronously:
  // `busy` only disables them after React re-renders, too late for a same-tick burst.
  const inFlight = useRef(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [test, setTest] = useState<TestState | null>(
    initial.routingTestStartedAt ? { status: "waiting" } : null,
  );

  const readOnly = !view.canEdit;
  const noVoice = view.status === "unsupported_plan";
  const disabled = readOnly || noVoice || busy !== null;
  const active = view.status === "verified";
  const allowed = view.modes.filter((m) => m.allowed).map((m) => m.id);
  const keepsOldMode = mode === view.requestedMode && !view.modeAllowed;
  const backup = allowed.length === 1;

  async function call(
    methodName: "PUT" | "POST",
    body: unknown,
  ): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
    const res = await timedFetch(`/api/businesses/${organizationId}/ai-call-handling`, {
      method: methodName,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: res.ok, data };
  }

  /** New hours move the coverage shown here; the server works it out. */
  async function reload() {
    const res = await timedFetch(`/api/businesses/${organizationId}/ai-call-handling`).catch(() => null);
    const data = res?.ok
      ? ((await res.json().catch(() => null)) as { aiCallHandling?: AiCallHandlingView } | null)
      : null;
    if (data?.aiCallHandling) setView(data.aiCallHandling);
  }

  function errorText(data: Record<string, unknown> | null): string {
    const codeValue = typeof data?.code === "string" ? data.code : "";
    if (codeValue === "plan_upgrade_required") return t("errors.plan");
    if (codeValue === "forbidden") return t("errors.forbidden");
    if (codeValue === "client_not_linked") return t("errors.notLinked");
    if (codeValue === "invalid") return t("errors.invalid");
    return t("errors.generic");
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    if (mode === "custom_schedule" && scheduleProblem(schedule)) {
      setError(tc("schedule.errors.fix"));
      return;
    }
    inFlight.current = true;
    setBusy("save");
    setSaved(false);
    setError(null);
    setFieldErrors([]);
    try {
      const { ok, data } = await call("PUT", {
        // A mode kept from an earlier plan is left as it is, not chosen again.
        aiCallMode: keepsOldMode ? undefined : mode,
        aiSchedule: mode === "custom_schedule" && !keepsOldMode ? schedule : undefined,
        routingMethod: method,
        contractorPhoneE164: contractor,
        businessPhoneE164: businessPhone,
        ringTimeoutSeconds: ringTimeout,
        personalContacts: contacts
          .filter((c) => c.e164.trim())
          .map((c) => ({ e164: c.e164, label: c.label || undefined })),
        personalCallPolicy: policy,
        personalCallMessage: { fr: messageFr, en: messageEn },
        personalCallTransferE164: "",
        unknownCallerPolicy: unknownPolicy,
      });
      if (!ok || !data) {
        setError(errorText(data));
        const issues = Array.isArray(data?.issues) ? (data.issues as { field: string }[]) : [];
        setFieldErrors(issues.map((i) => i.field));
        return;
      }
      setView(data.aiCallHandling as AiCallHandlingView);
      if (data.routingChanged) setTest(null);
      setSaved(true);
      router.refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function onAction(action: "start_test" | "check_test" | "check_number") {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(action === "start_test" ? "test" : action === "check_test" ? "check" : "number");
    setError(null);
    try {
      const { ok, data } = await call("POST", { action });
      if (!ok || !data) {
        setError(errorText(data));
        return;
      }
      setView(data.aiCallHandling as AiCallHandlingView);
      if (action === "start_test") setTest({ status: "waiting" });
      if (action === "check_test" && data.test) setTest(data.test as TestState);
    } catch {
      setError(t("errors.generic"));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  const statusTone = active
    ? "border-green-300 bg-green-50 text-green-900"
    : view.status === "setup_required" || view.status === "unsupported_plan"
      ? "border-amber-300 bg-amber-50 text-amber-900"
      : "border-navy/15 bg-white text-navy/80";
  const hasError = (field: string) => fieldErrors.some((f) => f.startsWith(field));
  const number = view.tradecatchNumberE164;
  const facts: [string, string][] = [
    [tc("facts.plan"), view.plan ? planDisplayName(view.plan) : t("numbers.none")],
    [
      tc("facts.connection"),
      t(`routing.${method}.name`),
    ],
    [t("numbers.tradecatch"), number ? pretty(number) : t("numbers.none")],
    [
      method === "carrier_forwarding" ? tc("facts.existingNumber") : t("numbers.contractor"),
      pretty(method === "carrier_forwarding" ? view.businessPhoneE164 : view.contractorPhoneE164) ||
        t("numbers.none"),
    ],
    [
      tc("facts.lastTest"),
      view.lastVerifiedAt
        ? new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
            dateStyle: "long",
            timeStyle: "short",
          }).format(new Date(view.lastVerifiedAt))
        : tc("facts.never"),
    ],
    [tc("facts.now"), view.nowAction ? tc(`actions.${view.nowAction}`) : tc("admin.off")],
  ];

  const factsCard = (
      <div className={CARD}>
        {backup && view.modeAllowed ? (
          <p className="mb-4 text-base font-medium text-navy">
            {tc(active ? "essentialActive" : "essentialPending")}
          </p>
        ) : null}
        <div className="grid gap-6 lg:grid-cols-2">
          <dl className="m-0 text-sm">
            {facts.map(([label, value]) => (
              <div
                key={label}
                className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-t border-navy/10 py-2.5 first:border-t-0 first:pt-0"
              >
                <dt className="text-navy/70">{label}</dt>
                <dd className="font-medium text-navy">{value}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-navy">{tc("weekTitle")}</h3>
            <WeekCoverage week={view.week} />
          </div>
        </div>
      </div>
  );
  const hoursCard = (
      <div className={CARD} id="business-hours">
        <h3 className="text-base font-semibold text-navy">{tc("hours.title")}</h3>
        <p className="mt-1 mb-4 text-sm text-navy/80">
          {tc("hours.current", { hours: describeHours(view.businessHours, locale) })}
        </p>
        <details open={focused}>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-navy underline underline-offset-2">
            {tc(readOnly ? "hours.view" : "hours.edit")}
          </summary>
          <div className="mt-3">
            <BusinessHoursForm
              organizationId={organizationId}
              initial={view.businessHours}
              timezone={view.timezone}
              readOnly={readOnly}
              onSaved={() => void reload()}
            />
          </div>
        </details>
      </div>
  );

  return (
    <section aria-labelledby="ai-call-handling-title" className="flex flex-col gap-5">
      <header className={focused ? "sr-only" : undefined}>
        <h2
          id="ai-call-handling-title"
          className="font-heading text-xl font-extrabold text-navy"
        >
          {t("title")}
        </h2>
        <p className="mt-1 text-sm text-navy/70">{t("intro")}</p>
      </header>

      <div role="status" className={`rounded-md border px-4 py-3 text-sm ${statusTone}`}>
        <p className="font-semibold">
          {active
            ? t("state.active", { mode: tc(`modes.${view.requestedMode}.title`) })
            : t("state.requested", { mode: tc(`modes.${view.requestedMode}.title`) })}
        </p>
        <p className="mt-1">{t(`status.${view.status}`)}</p>
        {view.effectiveMode !== view.requestedMode ? (
          <p className="mt-1">{t(`effective.${view.effectiveMode}`)}</p>
        ) : null}
        {view.modeSource === "legacy" ? (
          <p className="mt-1 text-xs opacity-90">{t("legacyNote")}</p>
        ) : null}
        {[...view.issues, ...view.warnings].length > 0 ? (
          <ul className="mt-2 list-disc pl-5 text-[13px]">
            {[...view.issues, ...view.warnings].map((issue) => (
              <li key={issue}>{t(`issues.${issue}`)}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {view.modeAllowed || noVoice ? null : (
        <div role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">{tc("transition.title")}</p>
          <p className="mt-1">{tc("transition.body")}</p>
          <p className="mt-1">
            {tc(
              method === "carrier_forwarding"
                ? "transition.carrier"
                : view.contractorPhoneE164
                  ? "transition.ready"
                  : "transition.needPhone",
            )}
          </p>
          {readOnly ? null : (
            <button
              type="button"
              className={`${SECONDARY} mt-3 min-h-11`}
              disabled={disabled || mode === "missed_calls_only"}
              onClick={() => setMode("missed_calls_only")}
            >
              {tc(mode === "missed_calls_only" ? "transition.chosen" : "transition.choose")}
            </button>
          )}
        </div>
      )}

      {focused ? null : factsCard}
      {focused ? null : hoursCard}

      <form onSubmit={(e) => void onSave(e)} className="flex flex-col gap-5">
        <fieldset className={CARD} disabled={disabled}>
          <legend className="px-1 text-sm font-semibold text-navy">{t("modeLegend")}</legend>
          <div className="mt-3">
            <ModeCards
              name="aiCallMode"
              value={mode}
              allowed={allowed}
              upgradable={view.upgradePlan !== null && !noVoice}
              kept={view.modeAllowed ? undefined : view.requestedMode}
              onChange={setMode}
            />
          </div>
          {mode === "custom_schedule" ? (
            <div className="mt-5 border-t border-navy/10 pt-4">
              <h3 className="mb-3 text-sm font-semibold text-navy">{tc("schedule.title")}</h3>
              <ScheduleEditor value={schedule} onChange={setSchedule} />
            </div>
          ) : null}
          {method === "carrier_forwarding" ? (
            <p className="mt-3 text-sm text-navy/80">{tc("carrierSchedule")}</p>
          ) : null}
          <p className="mt-3 text-[13px] text-navy/70">{t("switchBack")}</p>
        </fieldset>

        <fieldset className={CARD} disabled={disabled}>
          <legend className="px-1 text-sm font-semibold text-navy">{t("routingLegend")}</legend>
          <p className="mt-3 text-sm font-semibold text-navy">{t(`routing.${method}.name`)}</p>
          <p className="mt-0.5 text-sm text-navy/70">{t(`routing.${method}.description`)}</p>
          {focused ? (
            <Link
              href="/app/calls/settings"
              className="mt-1 inline-block py-1.5 text-sm font-semibold text-navy underline underline-offset-2"
            >
              {t("changeConnection")}
            </Link>
          ) : (
            <a
              href="#phone-connection-title"
              className="mt-1 inline-block py-1.5 text-sm font-semibold text-navy underline underline-offset-2"
            >
              {t("changeConnection")}
            </a>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {method === "tradecatch_number" ? (
              <label className="text-xs text-navy/70">
                {t("fields.contractorPhone")}
                <input
                  value={contractor}
                  onChange={(e) => setContractor(e.target.value)}
                  className={INPUT}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="514 555-0142"
                  aria-invalid={hasError("contractorPhoneE164")}
                />
                <span className="mt-1 block text-navy/70">{t("fields.contractorPhoneHelp")}</span>
              </label>
            ) : (
              <label className="text-xs text-navy/70">
                {t("fields.businessPhone")}
                <input
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  className={INPUT}
                  inputMode="tel"
                  placeholder="514 555-0100"
                  aria-invalid={hasError("businessPhoneE164")}
                />
                <span className="mt-1 block text-navy/70">{t("fields.businessPhoneHelp")}</span>
              </label>
            )}
            {method === "tradecatch_number" && modeRingsPhone({ aiSchedule: schedule }, mode) ? (
              <label className="text-xs text-navy/70">
                {t("fields.ringTimeout")}
                <input
                  type="number"
                  min={10}
                  max={40}
                  value={ringTimeout}
                  onChange={(e) => setRingTimeout(Number(e.target.value) || 20)}
                  className={INPUT}
                />
                <span className="mt-1 block text-navy/70">{t("fields.ringTimeoutHelp")}</span>
              </label>
            ) : null}
          </div>

        </fieldset>

        {focused ? null : (
        <fieldset className={CARD} disabled={disabled}>
          <legend className="px-1 text-sm font-semibold text-navy">{t("contacts.legend")}</legend>
          <p className="mt-2 text-xs text-navy/70">{t("contacts.help")}</p>
          {view.personalContacts === null ? (
            <p className="mt-3 text-sm text-navy/70">
              {t("contacts.countOnly", { count: view.personalContactCount })}
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {contacts.map((c, i) => (
                <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <label className="flex-1 text-xs text-navy/70">
                    {t("contacts.number")}
                    <input
                      value={c.e164}
                      onChange={(e) =>
                        setContacts(contacts.map((x, j) => (j === i ? { ...x, e164: e.target.value } : x)))
                      }
                      className={INPUT}
                      inputMode="tel"
                      aria-invalid={hasError(`personalContacts.${i}`)}
                    />
                  </label>
                  <label className="flex-1 text-xs text-navy/70">
                    {t("contacts.label")}
                    <input
                      value={c.label}
                      maxLength={60}
                      onChange={(e) =>
                        setContacts(contacts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
                      }
                      className={INPUT}
                    />
                  </label>
                  <button
                    type="button"
                    className={SECONDARY}
                    onClick={() => setContacts(contacts.filter((_, j) => j !== i))}
                  >
                    {t("contacts.remove")}
                  </button>
                </div>
              ))}
              {contacts.length < 50 ? (
                <button
                  type="button"
                  className={`${SECONDARY} self-start`}
                  onClick={() => setContacts([...contacts, { e164: "", label: "" }])}
                >
                  {t("contacts.add")}
                </button>
              ) : null}
            </div>
          )}

          <label className="mt-4 block text-xs text-navy/70">
            {t("contacts.policy")}
            <select
              className={INPUT}
              value={policy}
              onChange={(e) => setPolicy(e.target.value as PersonalCallPolicy)}
            >
              <option value="message">{t("contacts.policies.message")}</option>
              <option value="end">{t("contacts.policies.end")}</option>
            </select>
          </label>
          {policy === "message" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-navy/70">
                {t("contacts.messageFr")}
                <textarea
                  value={messageFr}
                  maxLength={300}
                  rows={2}
                  onChange={(e) => setMessageFr(e.target.value)}
                  className={INPUT}
                  placeholder={t("contacts.messagePlaceholder")}
                />
              </label>
              <label className="text-xs text-navy/70">
                {t("contacts.messageEn")}
                <textarea
                  value={messageEn}
                  maxLength={300}
                  rows={2}
                  onChange={(e) => setMessageEn(e.target.value)}
                  className={INPUT}
                  placeholder={t("contacts.messagePlaceholder")}
                />
              </label>
            </div>
          ) : null}
          <label className="mt-4 block text-xs text-navy/70">
            {t("contacts.unknownPolicy")}
            <select
              className={INPUT}
              value={unknownPolicy}
              onChange={(e) => setUnknownPolicy(e.target.value === "message" ? "message" : "ai")}
            >
              <option value="ai">{t("contacts.unknownPolicies.ai")}</option>
              <option value="message">{t("contacts.unknownPolicies.message")}</option>
            </select>
          </label>
          <p className="mt-2 text-xs text-navy/70">{t("contacts.spoofNote")}</p>
        </fieldset>
        )}

        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-sm text-green-800">
            {t("saved")}
          </p>
        ) : null}
        {readOnly ? <p className="text-xs text-navy/70">{t("readOnly")}</p> : null}

        <button type="submit" disabled={disabled} aria-busy={busy === "save"} className={`${BUTTON} self-start`}>
          <BusyLabel pending={busy === "save"} busyLabel={t("saving")}>{t("save")}</BusyLabel>
        </button>
      </form>

      {focused ? (
        <>
          {hoursCard}
          {factsCard}
          <Link
            href="/app/calls/settings"
            className="inline-block self-start py-1.5 text-sm font-semibold text-navy underline underline-offset-2"
          >
            {t("morePhoneSettings")}
          </Link>
        </>
      ) : (
      <div className={CARD} id="connection-test">
        <p className="text-sm font-semibold text-navy">{t("test.title")}</p>
        <p className="mt-1 text-xs text-navy/70">
          {t(`test.how.${method === "carrier_forwarding" ? "forwarding" : mode}`)}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className={SECONDARY}
            disabled={disabled}
            aria-busy={busy === "test"}
            onClick={() => void onAction("start_test")}
          >
            <BusyLabel pending={busy === "test"} busyLabel={t("test.starting")}>{t("test.start")}</BusyLabel>
          </button>
          <button
            type="button"
            className={SECONDARY}
            disabled={disabled || !view.routingTestStartedAt}
            aria-busy={busy === "check"}
            onClick={() => void onAction("check_test")}
          >
            <BusyLabel pending={busy === "check"} busyLabel={t("test.checking")}>{t("test.check")}</BusyLabel>
          </button>
          <button
            type="button"
            className={SECONDARY}
            disabled={disabled || !number}
            aria-busy={busy === "number"}
            onClick={() => void onAction("check_number")}
          >
            <BusyLabel pending={busy === "number"} busyLabel={t("test.checking")}>{t("test.number")}</BusyLabel>
          </button>
        </div>
        {test ? (
          <p role="status" className="mt-3 text-sm text-navy">
            {test.status === "other_path"
              ? t("test.result.other_path", { path: t(`paths.${test.path}`) })
              : t(`test.result.${test.status}`)}
          </p>
        ) : null}
        {view.numberRoutingCheckedAt ? (
          <p className="mt-2 text-xs text-navy/70">
            {t(`numberRouting.${view.numberRouting}`)}
          </p>
        ) : null}
        <p className="mt-3 text-xs text-navy/70">{t("test.noRealCalls")}</p>
      </div>
      )}
    </section>
  );
}
