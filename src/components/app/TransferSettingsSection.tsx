"use client";

import { useTranslations } from "next-intl";
import { APP_CARD } from "@/components/app/card-classes";
import {
  CONFIRM_SECONDS,
  MAX_BACKUP_NUMBERS,
  MAX_DEPARTMENTS,
  RING_SECONDS,
  type DepartmentDraft,
  type TransferDraft,
} from "@/components/app/transfer-draft";

const INPUT =
  "mt-1 w-full rounded-md border border-navy/20 px-3 py-2 text-sm text-navy disabled:bg-navy/5";
const BUTTON_GHOST =
  "rounded-md border border-navy/20 px-3 py-2 text-sm font-semibold text-navy hover:bg-navy/5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/60 focus-visible:ring-offset-2";
const LABEL = "text-xs text-navy/70";
const PHONE_PLACEHOLDER = "+14385551234";

/**
 * Who the receptionist may ring, and how. Rendered only when the plan includes live
 * transfer or the emergency line (see ReceptionistSettingsForm).
 */
export function TransferSettingsSection({
  draft,
  onChange,
  disabled,
  canTransfer,
  canEmergencyRoute,
}: {
  draft: TransferDraft;
  onChange: (next: TransferDraft) => void;
  disabled: boolean;
  canTransfer: boolean;
  canEmergencyRoute: boolean;
}) {
  const t = useTranslations("app.receptionist");
  const set = (patch: Partial<TransferDraft>) => onChange({ ...draft, ...patch });
  const setBackup = (index: number, value: string) =>
    set({ backups: draft.backups.map((n, i) => (i === index ? value : n)) });
  const setDepartment = (index: number, patch: Partial<DepartmentDraft>) =>
    set({
      departments: draft.departments.map((d, i) =>
        i === index ? { ...d, ...patch } : d,
      ),
    });

  return (
    <>
      <fieldset className={APP_CARD} disabled={disabled} data-testid="transfer-settings">
        <legend className="px-1 text-sm font-semibold text-navy">
          {t("transferTitle")}
        </legend>
        <p className="mt-1 text-xs text-navy/70">{t("transferIntro")}</p>

        {canTransfer ? (
          <fieldset className="mt-4">
            <legend className="text-xs font-semibold text-navy">
              {t("transfer.modeTitle")}
            </legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {(["warm", "cold"] as const).map((mode) => (
                <label
                  key={mode}
                  className="flex items-start gap-2 rounded-md border border-navy/15 px-3 py-3 text-sm text-navy has-[:checked]:border-navy has-[:checked]:bg-navy/5"
                >
                  <input
                    type="radio"
                    name="transfer-mode"
                    className="mt-0.5 h-4 w-4"
                    checked={draft.mode === mode}
                    onChange={() => set({ mode })}
                    aria-describedby={`transfer-mode-${mode}`}
                  />
                  <span>
                    <span className="font-semibold">{t(`transfer.mode.${mode}`)}</span>
                    <span
                      id={`transfer-mode-${mode}`}
                      className="mt-1 block text-xs text-navy/70"
                    >
                      {t(`transfer.modeHelp.${mode}`)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {canTransfer ? (
            <label className={LABEL}>
              {t("primaryTransfer")}
              <input
                type="tel"
                value={draft.primary}
                placeholder={PHONE_PLACEHOLDER}
                onChange={(e) => set({ primary: e.target.value })}
                className={INPUT}
              />
            </label>
          ) : null}
          {canEmergencyRoute ? (
            <label className={LABEL}>
              {t("emergencyPhone")}
              <input
                type="tel"
                value={draft.emergency}
                placeholder={PHONE_PLACEHOLDER}
                onChange={(e) => set({ emergency: e.target.value })}
                className={INPUT}
              />
            </label>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-navy/70">{t("phoneHelp")}</p>

        {canTransfer ? (
          <>
            <div className="mt-4">
              <p className="text-xs font-semibold text-navy">
                {t("transfer.backupsTitle")}
              </p>
              <p className="mt-1 text-xs text-navy/70">{t("transfer.backupsHelp")}</p>
              {draft.backups.map((value, i) => (
                <div key={i} className="mt-2 flex items-end gap-2">
                  <label className={`${LABEL} flex-1`}>
                    {t("transfer.backupNumber", { n: i + 1 })}
                    <input
                      type="tel"
                      value={value}
                      placeholder={PHONE_PLACEHOLDER}
                      onChange={(e) => setBackup(i, e.target.value)}
                      className={INPUT}
                    />
                  </label>
                  <button
                    type="button"
                    className={BUTTON_GHOST}
                    aria-label={t("transfer.removeBackup", { n: i + 1 })}
                    onClick={() =>
                      set({ backups: draft.backups.filter((_, j) => j !== i) })
                    }
                  >
                    {t("removeRow")}
                  </button>
                </div>
              ))}
              {draft.backups.length < MAX_BACKUP_NUMBERS ? (
                <button
                  type="button"
                  className={`${BUTTON_GHOST} mt-3`}
                  onClick={() => set({ backups: [...draft.backups, ""] })}
                >
                  {t("transfer.addBackup")}
                </button>
              ) : null}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>
                {t("transfer.hoursTitle")}
                <select
                  className={INPUT}
                  value={draft.hours}
                  onChange={(e) =>
                    set({ hours: e.target.value as TransferDraft["hours"] })
                  }
                >
                  <option value="always">{t("transfer.hours.always")}</option>
                  <option value="business_hours">
                    {t("transfer.hours.business_hours")}
                  </option>
                </select>
              </label>
              <label className={LABEL}>
                {t("failedTransfer")}
                <select
                  className={INPUT}
                  value={draft.failedAction}
                  onChange={(e) =>
                    set({
                      failedAction: e.target.value as TransferDraft["failedAction"],
                    })
                  }
                >
                  <option value="take_message">{t("failed.take_message")}</option>
                  <option value="urgent_lead">{t("failed.urgent_lead")}</option>
                  <option value="voicemail">{t("failed.voicemail")}</option>
                </select>
              </label>
              <label className={LABEL}>
                {t("transferTimeout")}
                <input
                  type="number"
                  required
                  min={RING_SECONDS.min}
                  max={RING_SECONDS.max}
                  value={draft.ringSeconds || ""}
                  onChange={(e) => set({ ringSeconds: Number(e.target.value) })}
                  className={INPUT}
                />
              </label>
              {draft.mode === "warm" ? (
                <label className={LABEL}>
                  {t("transfer.confirmSeconds")}
                  <input
                    type="number"
                    required
                    min={CONFIRM_SECONDS.min}
                    max={CONFIRM_SECONDS.max}
                    value={draft.confirmSeconds || ""}
                    onChange={(e) => set({ confirmSeconds: Number(e.target.value) })}
                    className={INPUT}
                  />
                </label>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-navy/70">{t("transfer.loopHelp")}</p>
          </>
        ) : null}
      </fieldset>

      {canTransfer ? (
        <fieldset className={APP_CARD} disabled={disabled}>
          <legend className="px-1 text-sm font-semibold text-navy">
            {t("routingTitle")}
          </legend>
          <p className="mt-1 text-xs text-navy/70">{t("transfer.departmentsIntro")}</p>
          {draft.departments.map((row, i) => (
            <div
              key={i}
              className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end"
            >
              <label className={LABEL}>
                {t("deptName")}
                <input
                  value={row.name}
                  maxLength={60}
                  onChange={(e) => setDepartment(i, { name: e.target.value })}
                  className={INPUT}
                />
              </label>
              <label className={LABEL}>
                {t("deptPhone")}
                <input
                  type="tel"
                  value={row.phoneE164}
                  placeholder={PHONE_PLACEHOLDER}
                  onChange={(e) => setDepartment(i, { phoneE164: e.target.value })}
                  className={INPUT}
                />
              </label>
              <label className={LABEL}>
                {t("deptKeywords")}
                <input
                  value={row.keywords}
                  onChange={(e) => setDepartment(i, { keywords: e.target.value })}
                  className={INPUT}
                />
              </label>
              <button
                type="button"
                className={BUTTON_GHOST}
                onClick={() =>
                  set({ departments: draft.departments.filter((_, j) => j !== i) })
                }
              >
                {t("removeRow")}
              </button>
            </div>
          ))}
          <button
            type="button"
            className={`${BUTTON_GHOST} mt-3`}
            disabled={draft.departments.length >= MAX_DEPARTMENTS}
            onClick={() =>
              set({
                departments: [
                  ...draft.departments,
                  { name: "", phoneE164: "", keywords: "" },
                ],
              })
            }
          >
            {t("addDept")}
          </button>
        </fieldset>
      ) : null}
    </>
  );
}
