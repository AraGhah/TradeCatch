/**
 * Automatic forwarding checks.
 *
 * TradeCatch calls the customer's business number from its own checking number.
 * If the call comes back on the customer's TradeCatch line, the carrier
 * forwarded it: nobody else calls from that number, so a direct test call can
 * never be mistaken for proof. Nothing is dialed until the checking number is
 * configured, and a repeated check runs only for customers who turned it on.
 */

import { randomUUID } from "@/lib/id";
import { normalizeContactE164, parsePhoneSettings } from "@/product/telephony/phone-settings";
import { legacyAiCallMode } from "@/product/telephony/ai-call-handling";
import { forwardingKind } from "./carriers";
import type { ReceptionistProfile } from "@/product/receptionist/profile";
import type { ProfileStore } from "@/product/receptionist/profile-store";
import type { BusinessNotifyInput } from "@/lib/business-notifications";
import {
  isForwardingCheckCaller,
  mayCallNow,
  nextCheckAt,
  outcomeOf,
  provesFailure,
  WEEK_MS,
  type ForwardingCaller,
} from "./forwarding-call";
import type {
  ForwardingCheck,
  ForwardingCheckStore,
  ForwardingMonitor,
  SettledStatus,
} from "./forwarding-check-store";
import type { SetupOrganization, SetupResult } from "./service";

const HOUR = 3_600_000;
/** Each check is a real, billed call that rings the customer's phone. */
const MAX_PER_HOUR = 3;
const MAX_PER_DAY = 8;
/** The call itself ends within two minutes; after this it is not coming back. */
const GIVE_UP_MS = 5 * 60_000;
const SETTLE_LIMIT = 20;
const DUE_LIMIT = 5;

export type ForwardingCheckDeps = {
  checks: ForwardingCheckStore;
  profiles: ProfileStore;
  refresh(): Promise<void>;
  getOrganization(id: string): Promise<SetupOrganization | null>;
  orgSettings(id: string): Promise<{ notifyEmail?: string; localeDefault: "en" | "fr" }>;
  /** Null while the checking number or the provider is not configured. */
  checkNumber: string | null;
  caller: ForwardingCaller | null;
  sendEmail(input: BusinessNotifyInput): Promise<{ sent: boolean }>;
  operatorEmail: string | null;
  settingsUrl(language: "en" | "fr"): string | undefined;
  now(): Date;
};

export type ForwardingCheckView = {
  /** False: the feature is not switched on, so the page shows the manual test only. */
  available: boolean;
  latest: Pick<ForwardingCheck, "status" | "trigger" | "mode" | "startedAt" | "finishedAt"> | null;
  weekly: { enabled: boolean; nextDueAt: string | null };
  /** A weekly check only makes sense once one has passed. */
  canEnableWeekly: boolean;
};

const fail = (status: number, code: string): SetupResult<never> => ({ ok: false, status, code });

/** The forwarding setup that is live now, or null when there is nothing to check. */
function lineOf(profile: ReceptionistProfile | null) {
  if (!profile?.activated) return null;
  const phone = parsePhoneSettings(profile.settings.phoneSettings);
  const number = phone.tradecatchNumberE164 || profile.phoneNumberE164;
  if (phone.routingMethod !== "carrier_forwarding" || !phone.businessPhoneE164 || !number) {
    return null;
  }
  const answering = phone.aiCallMode ?? legacyAiCallMode(phone);
  return {
    phone,
    number,
    business: phone.businessPhoneE164,
    answering,
    // A check proves what the carrier forwards, not the hours TradeCatch applies.
    mode: forwardingKind(answering),
  };
}

async function passedOnThisSetup(deps: ForwardingCheckDeps, organizationId: string) {
  const line = lineOf(await deps.profiles.getProfile(organizationId));
  const passed = line && (await deps.checks.latestPassed(organizationId));
  return Boolean(
    passed &&
      passed.businessE164 === line.business &&
      passed.tradecatchE164 === line.number &&
      passed.mode === line.mode &&
      (!line.phone.modeUpdatedAt || passed.startedAt >= line.phone.modeUpdatedAt),
  );
}

export async function startForwardingCheck(
  deps: ForwardingCheckDeps,
  organization: SetupOrganization,
  input: { trigger: ForwardingCheck["trigger"]; actor: string },
): Promise<SetupResult> {
  if (!deps.checkNumber || !deps.caller) return fail(503, "check_not_configured");
  const line = lineOf(await deps.profiles.getProfile(organization.id));
  if (!line) return fail(409, "not_forwarding");
  if ([line.business, line.number].some((n) => n === deps.checkNumber)) {
    return fail(409, "not_forwarding");
  }
  const now = deps.now();
  const since = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const [hour, day] = await Promise.all([
    deps.checks.countSince(organization.id, since(HOUR)),
    deps.checks.countSince(organization.id, since(24 * HOUR)),
  ]);
  if (hour >= MAX_PER_HOUR || day >= MAX_PER_DAY) return fail(429, "too_many_checks");
  const check: ForwardingCheck = {
    id: `fwc_${randomUUID()}`,
    organizationId: organization.id,
    trigger: input.trigger,
    status: "pending",
    mode: line.mode,
    businessE164: line.business,
    tradecatchE164: line.number,
    callSid: null,
    startedAt: now.toISOString(),
    finishedAt: null,
    startedBy: input.actor,
  };
  // Written before dialing: the call can come back before the provider replies.
  if (!(await deps.checks.start(check))) return fail(409, "check_in_progress");
  try {
    const callSid = await deps.caller.place({ to: line.business, from: deps.checkNumber });
    await deps.checks.setCallSid(check.id, callSid);
  } catch (error) {
    console.error("[forwarding-check] call not placed", error);
    await deps.checks.settle(check.id, "failed", deps.now().toISOString());
    return fail(502, "provider_failed");
  }
  return { ok: true };
}

/** Change the live settings only if they still describe the line that was checked. */
async function updateLine(deps: ForwardingCheckDeps, check: ForwardingCheck, passed: boolean) {
  const profile = await deps.profiles.getProfile(check.organizationId);
  const line = lineOf(profile);
  if (
    !profile ||
    !line ||
    line.business !== check.businessE164 ||
    line.number !== check.tradecatchE164 ||
    line.mode !== check.mode
  ) {
    return;
  }
  await deps.profiles.saveSettings(
    check.organizationId,
    {
      ...profile.settings,
      phoneSettings: {
        ...line.phone,
        routingTestStartedAt: undefined,
        routingVerification: passed
          ? {
              mode: line.answering,
              method: "carrier_forwarding",
              path: "forwarded_by_carrier",
              verifiedAt: deps.now().toISOString(),
            }
          : undefined,
      },
    },
    "forwarding-check",
  );
  await deps.refresh();
}

async function alertForwardingOff(deps: ForwardingCheckDeps, check: ForwardingCheck) {
  const [organization, settings] = await Promise.all([
    deps.getOrganization(check.organizationId),
    deps.orgSettings(check.organizationId),
  ]);
  if (!organization) return false;
  const send = (toEmail: string, language: "en" | "fr", who: string) => {
    const fr = language === "fr";
    const ctaUrl = deps.settingsUrl(language);
    return deps.sendEmail({
      toEmail,
      idempotencyKey: `forwarding-off-${check.id}-${who}`,
      subject: fr
        ? "Vos appels ne sont plus renvoyés à TradeCatch"
        : "Your calls are no longer forwarded to TradeCatch",
      title: organization.name,
      status: {
        tone: "action",
        label: fr ? "Le renvoi d’appels semble désactivé" : "Call forwarding looks turned off",
        detail: fr
          ? "Deux vérifications de suite ne nous sont pas parvenues. Réactivez le renvoi chez votre fournisseur, puis relancez une vérification."
          : "Two checks in a row did not reach us. Turn forwarding back on with your carrier, then run a new check.",
      },
      lines: [
        { label: fr ? "Numéro vérifié" : "Number checked", value: check.businessE164 },
        { label: fr ? "Numéro TradeCatch" : "TradeCatch number", value: check.tradecatchE164 },
      ],
      ...(ctaUrl ? { ctaUrl, ctaLabel: fr ? "Voir les étapes" : "See the steps" } : {}),
    });
  };
  const [customer] = await Promise.all([
    settings.notifyEmail ? send(settings.notifyEmail, settings.localeDefault, "customer") : null,
    deps.operatorEmail ? send(deps.operatorEmail, "en", "operator") : null,
  ]);
  return customer?.sent === true;
}

/** Records one result, once, and does what follows from it. */
async function settle(deps: ForwardingCheckDeps, check: ForwardingCheck, status: SettledStatus) {
  const now = deps.now();
  if (!(await deps.checks.settle(check.id, status, now.toISOString()))) return;
  const passed = status === "passed";
  if (passed) await updateLine(deps, check, true);
  const monitor = await deps.checks.getMonitor(check.organizationId);
  if (!monitor?.enabled) return;
  const save = (patch: Partial<ForwardingMonitor>) =>
    deps.checks.saveMonitor({ ...monitor, ...patch }, "forwarding-check", now.toISOString());
  if (passed) return save({ failures: 0, alertedAt: null });
  if (check.trigger !== "scheduled" || !provesFailure(status, check.mode)) return;
  const failures = monitor.failures + 1;
  if (failures === 1) {
    // One failure can be bad luck: try once more before telling anyone.
    const timezone = (await deps.getOrganization(check.organizationId))?.timezone;
    return save({
      failures,
      nextDueAt: nextCheckAt(now, 2 * HOUR, timezone || "America/Toronto"),
    });
  }
  await updateLine(deps, check, false);
  const told = monitor.alertedAt ? true : await alertForwardingOff(deps, check);
  // An email that did not leave is tried again with the next failed check.
  await save({ failures, alertedAt: monitor.alertedAt ?? (told ? now.toISOString() : null) });
}

/**
 * A call reached a TradeCatch line. True when it is TradeCatch's own checking
 * call, which must never be answered, recorded or notified as a customer.
 */
export async function takeForwardingCheckCall(
  deps: () => ForwardingCheckDeps,
  call: { from: string | null | undefined; to: string },
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!isForwardingCheckCaller(call.from, env)) return false;
  try {
    const d = deps();
    const check = await d.checks.pendingForNumber(normalizeContactE164(call.to) ?? call.to);
    if (check) await settle(d, check, "passed");
  } catch (error) {
    console.error("[forwarding-check] arrival not recorded", error);
  }
  return true;
}

/** Ask the provider how a call that did not come back ended. */
async function resolve(deps: ForwardingCheckDeps, check: ForwardingCheck) {
  const age = deps.now().getTime() - Date.parse(check.startedAt);
  let status: SettledStatus | null = null;
  if (check.callSid && deps.caller) {
    try {
      status = outcomeOf(await deps.caller.read(check.callSid));
    } catch (error) {
      console.error("[forwarding-check] call status unavailable", error);
    }
  }
  if (!status && age > GIVE_UP_MS) status = "failed";
  if (status) await settle(deps, check, status);
}

export async function loadForwardingCheckView(
  deps: ForwardingCheckDeps,
  organizationId: string,
): Promise<ForwardingCheckView> {
  if (!deps.checkNumber || !deps.caller) {
    return {
      available: false,
      latest: null,
      weekly: { enabled: false, nextDueAt: null },
      canEnableWeekly: false,
    };
  }
  let latest = await deps.checks.latest(organizationId);
  if (latest?.status === "pending") {
    await resolve(deps, latest);
    latest = await deps.checks.latest(organizationId);
  }
  const [monitor, proven] = await Promise.all([
    deps.checks.getMonitor(organizationId),
    passedOnThisSetup(deps, organizationId),
  ]);
  return {
    available: true,
    latest: latest && {
      status: latest.status,
      trigger: latest.trigger,
      mode: latest.mode,
      startedAt: latest.startedAt,
      finishedAt: latest.finishedAt,
    },
    weekly: {
      enabled: monitor?.enabled ?? false,
      nextDueAt: monitor?.enabled ? monitor.nextDueAt : null,
    },
    canEnableWeekly: proven,
  };
}

export async function setWeeklyCheck(
  deps: ForwardingCheckDeps,
  organization: SetupOrganization,
  input: { enabled: boolean; actor: string },
): Promise<SetupResult> {
  if (input.enabled) {
    if (!deps.checkNumber || !deps.caller) return fail(503, "check_not_configured");
    if (!(await passedOnThisSetup(deps, organization.id))) return fail(409, "check_first");
  }
  const now = deps.now();
  await deps.checks.saveMonitor(
    {
      organizationId: organization.id,
      enabled: input.enabled,
      nextDueAt: input.enabled ? nextCheckAt(now, WEEK_MS, organization.timezone) : null,
      failures: 0,
      alertedAt: null,
    },
    input.actor,
    now.toISOString(),
  );
  return { ok: true };
}

/** Every 15 minutes: finish open checks, then start the weekly ones that are due. */
export async function runForwardingChecks(deps: ForwardingCheckDeps) {
  if (!deps.checkNumber || !deps.caller) return { skipped: "not_configured" as const };
  let failed = 0;
  const each = async <T>(items: T[], work: (item: T) => Promise<unknown>) => {
    for (const item of items) {
      try {
        await work(item);
      } catch (error) {
        failed += 1;
        console.error("[forwarding-check] scheduled work failed", error);
      }
    }
  };
  const open = await deps.checks.pending(SETTLE_LIMIT);
  await each(open, (check) => resolve(deps, check));

  const now = deps.now();
  const until = new Date(now.getTime() + WEEK_MS).toISOString();
  const due = await deps.checks.claimDue(now.toISOString(), until, DUE_LIMIT);
  let started = 0;
  await each(due, async (monitor) => {
    const organization = await deps.getOrganization(monitor.organizationId);
    if (!organization) return;
    const save = (patch: Partial<ForwardingMonitor>) =>
      deps.checks.saveMonitor({ ...monitor, ...patch }, "forwarding-check", now.toISOString());
    // A late run must not ring a phone in the evening.
    if (!mayCallNow(now, organization.timezone)) {
      return save({ nextDueAt: nextCheckAt(now, 0, organization.timezone) });
    }
    await save({ nextDueAt: nextCheckAt(now, WEEK_MS, organization.timezone) });
    const result = await startForwardingCheck(deps, organization, {
      trigger: "scheduled",
      actor: "weekly-check",
    });
    if (result.ok) started += 1;
    // The business no longer forwards its calls: there is nothing left to watch.
    else if (result.code === "not_forwarding") await save({ enabled: false, nextDueAt: null });
  });
  return { open: open.length, due: due.length, started, failed };
}
