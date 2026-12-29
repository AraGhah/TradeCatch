"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, PhoneForwarded, PhoneIncoming, Smartphone, UserRound } from "lucide-react";
import { BusyLabel } from "@/components/ui/Spinner";
import { timedFetch } from "@/lib/client/timed-fetch";
import { useGuarded } from "@/lib/client/use-single-flight";
import { CARRIER_GUIDES, CARRIERS, DEVICES } from "@/product/phone-setup/carriers";
import {
  phoneSetupRequestSchema,
  VOICEMAIL_STATES,
  type PhoneSetupRequest,
  type PhoneSetupView,
} from "@/product/phone-setup/model";
import type { AiCallMode, CallRoutingMethod } from "@/product/telephony/types";
import { prettyPhone } from "./shared";

const INPUT =
  "mt-1.5 w-full rounded-md border border-navy/25 bg-white px-3 py-2.5 text-base text-navy aria-[invalid=true]:border-red-600 sm:text-sm";
const PRIMARY =
  "min-h-11 rounded-md bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60";
const SECONDARY =
  "min-h-11 rounded-md border border-navy/25 bg-white px-5 py-2.5 text-sm font-semibold text-navy hover:bg-navy/5 disabled:opacity-60";

const METHODS: { id: CallRoutingMethod; icon: typeof Smartphone }[] = [
  { id: "tradecatch_number", icon: Smartphone },
  { id: "carrier_forwarding", icon: PhoneForwarded },
];
const MODES: AiCallMode[] = ["ai_answers_all", "missed_calls_only"];

type Form = Omit<PhoneSetupRequest, "forwardingOff"> & {
  forwardingOff?: boolean;
  notifyEmail: string;
  language: "en" | "fr";
};

function initialForm(view: PhoneSetupView): Form {
  const r = view.request;
  const c = view.current;
  // Someone already connected starts from what is live, not from a blank form.
  return {
    ...r,
    method: r.method ?? c.method ?? undefined,
    mode: r.mode ?? (c.method ? c.mode : undefined),
    contractorPhoneE164: prettyPhone(r.contractorPhoneE164 ?? c.contractorPhoneE164),
    existingNumberE164: prettyPhone(r.existingNumberE164 ?? c.existingNumberE164),
    carrier: r.carrier ?? c.carrier ?? undefined,
    device: r.device ?? c.device ?? undefined,
    notifyEmail: view.notifyEmail ?? "",
    language: view.language,
  };
}

/** The request as the server wants it: only fields of the chosen method, no blanks. */
function toRequest(form: Form): PhoneSetupRequest {
  const text = (value: string | undefined) => value?.trim() || undefined;
  const dedicated = form.method === "tradecatch_number";
  const existing = form.method === "carrier_forwarding";
  return JSON.parse(
    JSON.stringify({
      method: form.method,
      mode: form.mode,
      contractorPhoneE164: text(form.contractorPhoneE164),
      ...(dedicated
        ? {
            preferredCity: text(form.preferredCity),
            preferredAreaCode: text(form.preferredAreaCode),
            forwardingOff: form.forwardingOff,
          }
        : {}),
      ...(existing
        ? {
            contractorPhoneE164: undefined,
            existingNumberE164: text(form.existingNumberE164),
            carrier: form.carrier,
            device: form.device,
            usedForPersonal: form.usedForPersonal,
            voicemail: form.voicemail,
          }
        : {}),
    }),
  ) as PhoneSetupRequest;
}

/** For a draft saved while someone is still typing: leave out what is not valid yet. */
function validPart(request: PhoneSetupRequest): PhoneSetupRequest {
  const shape = phoneSetupRequestSchema.shape;
  return Object.fromEntries(
    Object.entries(request).filter(
      ([field, value]) => shape[field as keyof typeof shape].safeParse(value).success,
    ),
  );
}

const AUTOSAVE_MS = 1000;

function Labelled({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      {children({ id, describedBy: describedBy || undefined })}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[13px] leading-snug text-navy/70">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[13px] font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ChoiceCard({
  name,
  value,
  checked,
  onSelect,
  icon,
  title,
  body,
  benefits,
  badge,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  icon?: ReactNode;
  title: string;
  body: string;
  benefits?: string[];
  badge?: string;
}) {
  return (
    <label
      className={`relative flex cursor-pointer flex-col rounded-xl border-2 p-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange sm:p-5 ${
        checked ? "border-navy bg-navy/[0.04]" : "border-navy/15 bg-white hover:border-navy/40"
      }`}
    >
      <span className="flex items-start gap-3">
        {icon ? (
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy text-white"
          >
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 text-base leading-snug font-semibold text-navy">{title}</span>
        <input
          type="radio"
          name={name}
          value={value}
          checked={checked}
          onChange={onSelect}
          className="mt-0.5 h-5 w-5 shrink-0 accent-navy"
        />
      </span>
      <span className="mt-2 text-sm leading-relaxed text-navy/80">{body}</span>
      {benefits ? (
        <span className="mt-3 flex flex-col gap-1.5">
          {benefits.map((benefit) => (
            <span key={benefit} className="flex items-start gap-2 text-sm text-navy/80">
              <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-green-700" strokeWidth={2.5} />
              {benefit}
            </span>
          ))}
        </span>
      ) : null}
      {badge ? (
        <span className="mt-3 w-fit rounded bg-orange/15 px-2 py-1 text-xs font-semibold text-navy">
          {badge}
        </span>
      ) : null}
    </label>
  );
}

/** What a caller experiences with the current choices. */
function CallPath({ method, mode }: { method: CallRoutingMethod; mode: AiCallMode }) {
  const t = useTranslations("app.phoneSetup.path");
  const dedicated = method === "tradecatch_number";
  const steps =
    mode === "missed_calls_only"
      ? [
          { icon: UserRound, text: t(dedicated ? "callsDedicated" : "callsExisting") },
          { icon: Smartphone, text: t("ringsFirst") },
          { icon: PhoneIncoming, text: t("answersMissed") },
        ]
      : [
          { icon: UserRound, text: t(dedicated ? "callsDedicated" : "callsExisting") },
          ...(dedicated ? [] : [{ icon: PhoneForwarded, text: t("carrierForwards") }]),
          { icon: PhoneIncoming, text: t("answersNow") },
        ];
  return (
    <div className="rounded-lg bg-navy/[0.04] p-4">
      <p className="text-sm font-semibold text-navy">{t("title")}</p>
      <ol className="m-0 mt-3 flex list-none flex-col gap-3 p-0 md:flex-row md:gap-5">
        {steps.map(({ icon: Icon, text }) => (
          <li key={text} className="flex flex-1 items-start gap-2.5 text-sm leading-snug text-navy/80">
            <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-navy" strokeWidth={1.8} />
            {text}
          </li>
        ))}
      </ol>
      {dedicated ? <p className="mt-3 text-sm text-navy/80">{t("personalUnaffected")}</p> : null}
    </div>
  );
}

/**
 * Choose how to receive business calls. The same form for both plans, used in
 * onboarding and in phone settings. Saving never changes a line that already
 * answers calls, and never orders a number.
 */
export function PhoneSetupFlow({
  organizationId,
  initial,
  submitLabel,
  onSaved,
  extraAction,
}: {
  organizationId: string;
  initial: PhoneSetupView;
  submitLabel: string;
  onSaved: (view: PhoneSetupView, result: { submitted: boolean; waiting: boolean }) => void;
  extraAction?: ReactNode;
}) {
  const t = useTranslations("app.phoneSetup");
  const [form, setForm] = useState(() => initialForm(initial));
  // Requests run one after another, each with the version the last one returned.
  const version = useRef(initial.version);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [edits, setEdits] = useState(0);
  // A submitted setup is not turned back into a draft by opening the form.
  const autosaves =
    initial.canEdit && (initial.requestStatus === "none" || initial.requestStatus === "draft");
  const [helper, setHelper] = useState<"yes" | "no" | null>(null);
  const [busy, setBusy] = useState<"draft" | "submit" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);

  const { method, mode } = form;
  const set = (patch: Partial<Form>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setEdits((count) => count + 1);
    setMessage(null);
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };
  const error = (field: string) => {
    const code = errors[field];
    if (!code) return undefined;
    if (code === "loop_tradecatch_number") return t("errors.loop");
    return t(code === "required" ? "errors.required" : `errors.field.${field}`);
  };

  const put = async (body: object) => {
    const res = await timedFetch(`/api/businesses/${organizationId}/phone-setup`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedVersion: version.current, ...body }),
    });
    const data = (await res.json().catch(() => null)) as {
      code?: string;
      issues?: { field: string; code: string }[];
      waiting?: boolean;
      phoneSetup?: PhoneSetupView;
    } | null;
    if (res.ok && data?.phoneSetup) version.current = data.phoneSetup.version;
    return { ok: res.ok, data };
  };

  const saveQuietly = () => {
    queue.current = queue.current.then(async () => {
      // A failed background save is not an error yet: the buttons report it.
      const saved = await put({
        submit: false,
        request: validPart(toRequest(form)),
      }).catch(() => null);
      if (saved?.ok && saved.data?.phoneSetup) {
        onSaved(saved.data.phoneSetup, { submitted: false, waiting: false });
      }
    });
  };
  useEffect(() => {
    if (!autosaves || edits === 0 || busy) return undefined;
    const timer = window.setTimeout(saveQuietly, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
    // One timer per edit: it always saves the form as of that edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits]);

  const save = useGuarded(async (submit: boolean) => {
    setBusy(submit ? "submit" : "draft");
    setMessage(null);
    setErrors({});
    try {
      await queue.current;
      const { ok, data } = await put({
        submit,
        request: toRequest(form),
        notifyEmail: form.notifyEmail.trim() || undefined,
        language: form.language,
      });
      if (!ok || !data?.phoneSetup) {
        const known = (data?.issues ?? []).filter((i) => i.field in FIELD_NAMES);
        setErrors(Object.fromEntries(known.map((i) => [i.field, i.code])));
        setMessage({
          tone: "error",
          text:
            data?.code === "conflict"
              ? t("errors.conflict")
              : data?.code === "forbidden"
                ? t("errors.forbidden")
                : data?.code === "invalid"
                  ? t("errors.check")
                  : t("errors.save"),
        });
        return;
      }
      setMessage({ tone: "ok", text: submit ? t("saved") : t("draftSaved") });
      onSaved(data.phoneSetup, { submitted: submit, waiting: Boolean(data.waiting) });
    } catch {
      setMessage({ tone: "error", text: t("errors.save") });
    } finally {
      setBusy(null);
    }
  });

  const locked = busy !== null || !initial.canEdit;
  const recommended: CallRoutingMethod | null =
    helper === "yes" ? "tradecatch_number" : helper === "no" ? "carrier_forwarding" : null;
  const routingKnownBad =
    initial.numberRouting === "sip_trunk" || initial.numberRouting === "elsewhere";
  const leavingForwarding =
    initial.activated &&
    initial.current.method === "carrier_forwarding" &&
    method === "tradecatch_number";

  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void save(true);
      }}
      className="flex flex-col gap-6"
    >
      <fieldset disabled={locked} className="min-w-0">
        <legend className="font-heading text-lg font-bold text-navy">{t("heading")}</legend>
        <p className="mt-1 text-sm text-navy/80">{t("intro")}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {METHODS.map(({ id, icon: Icon }) => (
            <ChoiceCard
              key={id}
              name="phone-setup-method"
              value={id}
              checked={method === id}
              onSelect={() => set({ method: id })}
              icon={<Icon className="h-5 w-5" strokeWidth={1.9} />}
              title={t(`methods.${id}.title`)}
              body={t(`methods.${id}.body`)}
              benefits={t.raw(`methods.${id}.benefits`) as string[]}
              badge={t(`methods.${id}.badge`)}
            />
          ))}
        </div>
        {errors.method ? (
          <p className="mt-2 text-sm font-medium text-red-700">{t("errors.required")}</p>
        ) : null}
      </fieldset>

      <fieldset disabled={locked} className="min-w-0 rounded-lg border border-navy/10 p-4">
        <legend className="px-1 text-sm font-semibold text-navy">{t("helper.title")}</legend>
        <p id="phone-setup-helper" className="text-sm text-navy/80">
          {t("helper.question")}
        </p>
        <div className="mt-2 flex gap-5" role="radiogroup" aria-labelledby="phone-setup-helper">
          {(["yes", "no"] as const).map((answer) => (
            <label key={answer} className="flex min-h-11 items-center gap-2 text-sm text-navy">
              <input
                type="radio"
                name="phone-setup-helper"
                checked={helper === answer}
                onChange={() => setHelper(answer)}
                className="h-5 w-5 accent-navy"
              />
              {t(answer)}
            </label>
          ))}
        </div>
        {recommended ? (
          <div role="status" className="mt-2 flex flex-col items-start gap-2 text-sm text-navy/80">
            <p>{t(`helper.${helper === "yes" ? "recommendDedicated" : "recommendExisting"}`)}</p>
            {method === recommended ? (
              <p className="font-semibold text-navy">{t("helper.selected")}</p>
            ) : (
              <button type="button" className={SECONDARY} onClick={() => set({ method: recommended })}>
                {t("helper.choose", { option: t(`methods.${recommended}.title`) })}
              </button>
            )}
          </div>
        ) : null}
      </fieldset>

      {method ? (
        <>
          <fieldset disabled={locked} className="min-w-0">
            <legend className="font-heading text-base font-bold text-navy">
              {t(`details.${method}`)}
            </legend>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {method === "tradecatch_number" ? (
                <>
                  <Labelled label={t("fields.city")}>
                    {({ id }) => (
                      <input
                        id={id}
                        className={INPUT}
                        maxLength={80}
                        value={form.preferredCity ?? ""}
                        onChange={(e) => set({ preferredCity: e.target.value })}
                        placeholder={t("fields.cityPlaceholder")}
                      />
                    )}
                  </Labelled>
                  <Labelled
                    label={t("fields.areaCode")}
                    hint={t("fields.areaCodeHint")}
                    error={error("preferredAreaCode")}
                  >
                    {({ id, describedBy }) => (
                      <input
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(errors.preferredAreaCode)}
                        className={INPUT}
                        inputMode="numeric"
                        maxLength={3}
                        value={form.preferredAreaCode ?? ""}
                        onChange={(e) => set({ preferredAreaCode: e.target.value.replace(/\D/g, "") })}
                        placeholder="514"
                      />
                    )}
                  </Labelled>
                  <Labelled
                    label={t("fields.cellphone")}
                    hint={t("fields.cellphoneHint")}
                    error={error("contractorPhoneE164")}
                  >
                    {({ id, describedBy }) => (
                      <input
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(errors.contractorPhoneE164)}
                        className={INPUT}
                        type="tel"
                        autoComplete="tel"
                        maxLength={32}
                        value={form.contractorPhoneE164 ?? ""}
                        onChange={(e) => set({ contractorPhoneE164: e.target.value })}
                        placeholder="514 555-0142"
                      />
                    )}
                  </Labelled>
                </>
              ) : (
                <>
                  <Labelled
                    label={t("fields.existingNumber")}
                    hint={t("fields.existingNumberHint")}
                    error={error("existingNumberE164")}
                  >
                    {({ id, describedBy }) => (
                      <input
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(errors.existingNumberE164)}
                        className={INPUT}
                        type="tel"
                        maxLength={32}
                        value={form.existingNumberE164 ?? ""}
                        onChange={(e) => set({ existingNumberE164: e.target.value })}
                        placeholder="514 555-0100"
                      />
                    )}
                  </Labelled>
                  <Labelled label={t("fields.carrier")} error={error("carrier")}>
                    {({ id, describedBy }) => (
                      <select
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(errors.carrier)}
                        className={INPUT}
                        value={form.carrier ?? ""}
                        onChange={(e) =>
                          set({ carrier: (e.target.value || undefined) as Form["carrier"] })
                        }
                      >
                        <option value="">{t("fields.choose")}</option>
                        {CARRIERS.map((carrier) => (
                          <option key={carrier} value={carrier}>
                            {carrier === "voip" || carrier === "other"
                              ? t(`carriers.${carrier}`)
                              : CARRIER_GUIDES[carrier].name}
                          </option>
                        ))}
                      </select>
                    )}
                  </Labelled>
                  <Labelled label={t("fields.device")} error={error("device")}>
                    {({ id, describedBy }) => (
                      <select
                        id={id}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(errors.device)}
                        className={INPUT}
                        value={form.device ?? ""}
                        onChange={(e) =>
                          set({ device: (e.target.value || undefined) as Form["device"] })
                        }
                      >
                        <option value="">{t("fields.choose")}</option>
                        {DEVICES.map((device) => (
                          <option key={device} value={device}>
                            {t(`devices.${device}`)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Labelled>
                  <Labelled label={t("fields.voicemail")} hint={t("fields.voicemailHint")}>
                    {({ id, describedBy }) => (
                      <select
                        id={id}
                        aria-describedby={describedBy}
                        className={INPUT}
                        value={form.voicemail ?? "unknown"}
                        onChange={(e) => set({ voicemail: e.target.value as Form["voicemail"] })}
                      >
                        {VOICEMAIL_STATES.map((state) => (
                          <option key={state} value={state}>
                            {t(`voicemail.${state}`)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Labelled>
                  <fieldset className="min-w-0 sm:col-span-2">
                    <legend className="text-sm font-medium text-navy">{t("fields.personalUse")}</legend>
                    <div className="mt-1 flex gap-5">
                      {[true, false].map((value) => (
                        <label
                          key={String(value)}
                          className="flex min-h-11 items-center gap-2 text-sm text-navy"
                        >
                          <input
                            type="radio"
                            name="phone-setup-personal"
                            checked={form.usedForPersonal === value}
                            onChange={() => set({ usedForPersonal: value })}
                            className="h-5 w-5 accent-navy"
                          />
                          {t(value ? "yes" : "no")}
                        </label>
                      ))}
                    </div>
                    {errors.usedForPersonal ? (
                      <p className="text-[13px] font-medium text-red-700">{t("errors.required")}</p>
                    ) : null}
                    {form.usedForPersonal ? (
                      <div
                        role="status"
                        className="mt-1 flex flex-col items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
                      >
                        <p>{t("personalWarning")}</p>
                        <button
                          type="button"
                          className={SECONDARY}
                          onClick={() => set({ method: "tradecatch_number" })}
                        >
                          {t("switchToDedicated")}
                        </button>
                      </div>
                    ) : null}
                  </fieldset>
                </>
              )}
            </div>
            <p className="mt-4 text-sm text-navy/80">
              {t(method === "tradecatch_number" ? "dedicatedNote" : "existingNote")}
            </p>
          </fieldset>

          <fieldset disabled={locked} className="min-w-0">
            <legend className="font-heading text-base font-bold text-navy">{t("modeTitle")}</legend>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {MODES.map((id) => (
                <ChoiceCard
                  key={id}
                  name="phone-setup-mode"
                  value={id}
                  checked={mode === id}
                  onSelect={() => set({ mode: id })}
                  title={t(`modes.${id}.title`)}
                  body={t(`modes.${id}.body`)}
                />
              ))}
            </div>
            {errors.mode ? (
              <p className="mt-2 text-sm font-medium text-red-700">{t("errors.required")}</p>
            ) : null}
            {mode === "missed_calls_only" ? (
              <p role="status" className="mt-3 text-sm text-navy/80">
                {method === "carrier_forwarding"
                  ? t("modeSupport.carrier")
                  : routingKnownBad
                    ? t("modeSupport.unavailable")
                    : initial.numberRouting === "webhook"
                      ? t("modeSupport.available")
                      : t("modeSupport.pending")}
              </p>
            ) : null}
          </fieldset>

          {mode ? <CallPath method={method} mode={mode} /> : null}

          {leavingForwarding ? (
            <label className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <input
                type="checkbox"
                disabled={locked}
                checked={form.forwardingOff ?? false}
                onChange={(e) => set({ forwardingOff: e.target.checked })}
                className="mt-0.5 h-5 w-5 shrink-0 accent-navy"
              />
              {t("forwardingOff")}
            </label>
          ) : null}

          <fieldset disabled={locked} className="min-w-0">
            <legend className="font-heading text-base font-bold text-navy">{t("contactTitle")}</legend>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Labelled
                label={t("fields.notifyEmail")}
                hint={t("fields.notifyEmailHint")}
                error={error("notifyEmail")}
              >
                {({ id, describedBy }) => (
                  <input
                    id={id}
                    aria-describedby={describedBy}
                    aria-invalid={Boolean(errors.notifyEmail)}
                    className={INPUT}
                    type="email"
                    autoComplete="email"
                    maxLength={200}
                    value={form.notifyEmail}
                    onChange={(e) => set({ notifyEmail: e.target.value })}
                  />
                )}
              </Labelled>
              <Labelled label={t("fields.language")}>
                {({ id }) => (
                  <select
                    id={id}
                    className={INPUT}
                    value={form.language}
                    onChange={(e) => set({ language: e.target.value as "en" | "fr" })}
                  >
                    <option value="fr">{t("languages.fr")}</option>
                    <option value="en">{t("languages.en")}</option>
                  </select>
                )}
              </Labelled>
            </div>
          </fieldset>
        </>
      ) : null}

      {initial.activated ? <p className="text-sm text-navy/80">{t("liveStays")}</p> : null}
      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`text-sm font-medium ${message.tone === "error" ? "text-red-700" : "text-green-800"}`}
        >
          {message.text}
        </p>
      ) : null}
      {initial.canEdit ? null : <p className="text-sm text-navy/80">{t("errors.forbidden")}</p>}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button
          type="submit"
          className={PRIMARY}
          disabled={locked || !method}
          aria-busy={busy === "submit"}
        >
          <BusyLabel pending={busy === "submit"} busyLabel={t("saving")}>
            {submitLabel}
          </BusyLabel>
        </button>
        <button
          type="button"
          className={SECONDARY}
          disabled={locked || !method}
          aria-busy={busy === "draft"}
          onClick={() => void save(false)}
        >
          <BusyLabel pending={busy === "draft"} busyLabel={t("saving")}>
            {t("saveDraft")}
          </BusyLabel>
        </button>
        {extraAction}
      </div>
    </form>
  );
}

/** Fields that can show their own message. */
const FIELD_NAMES: Record<string, true> = {
  method: true,
  mode: true,
  preferredAreaCode: true,
  contractorPhoneE164: true,
  existingNumberE164: true,
  carrier: true,
  device: true,
  usedForPersonal: true,
  notifyEmail: true,
};
