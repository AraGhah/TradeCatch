/**
 * Phone setup operations, independent of HTTP so every safety rule is tested:
 *
 * - saving or submitting a request never touches a line that answers calls;
 * - a line that answers calls is switched only by an explicit apply, and only
 *   when nothing blocks the new setup (no silent change of answering mode, no
 *   forwarding loop); the previous settings are kept so it can be undone;
 * - a number is bought only by an authorized action holding the purchase lock;
 * - a number that belongs to another business is never handed over;
 * - no number is ever released here.
 */

import {
  buildClientAccount,
  provisionOrganizationSmsNumber,
  type OrganizationForProvisioning,
} from "@/product/missed-call/provision-organization";
import { NumberProvisioningError } from "@/product/missed-call/number-provisioning";
import { validateClientConfig } from "@/product/missed-call/client-config";
import type { MissedCallStore } from "@/product/missed-call/store";
import type { ClientAccount } from "@/product/missed-call/types";
import {
  selectableAnsweringModes,
  voiceCapabilitiesForPlan,
} from "@/product/receptionist/plan-limits";
import {
  defaultProfileSettings,
  validateProfile,
  type ReceptionistProfile,
} from "@/product/receptionist/profile";
import { isProfileConflict, type ProfileStore } from "@/product/receptionist/profile-store";
import type { PlanId } from "@/product/saas/entitlements";
import {
  evaluateAiCallHandling,
  type NumberRouting,
} from "@/product/telephony/ai-call-handling";
import { applyAiCallHandlingUpdate } from "@/product/telephony/ai-call-handling-service";
import { parsePhoneSettings } from "@/product/telephony/phone-settings";
import type { PhoneSettings } from "@/product/telephony/types";
import {
  buildPhoneSetupView,
  mustTurnForwardingOff,
  submitIssues,
  type PhoneSetupRecord,
  type PhoneSetupRequest,
  type PhoneSetupView,
  type SetupIssue,
} from "./model";
import type { PhoneSetupStore } from "./store";

/** A purchase that has not finished after this long needs a person to check it. */
export const PURCHASE_STALE_MS = 5 * 60 * 1000;

export type SetupOrganization = {
  id: string;
  name: string;
  plan: PlanId;
  timezone: string;
  phoneE164: string | null;
  missedCallClientId: string | null;
};

export type PhoneSetupDeps = {
  setups: PhoneSetupStore;
  profiles: ProfileStore;
  getClient(clientId: string): Promise<ClientAccount | null>;
  refresh(): Promise<void>;
  orgSettings: {
    get(organizationId: string): Promise<{ notifyEmail?: string; localeDefault: "en" | "fr" }>;
    save(
      organizationId: string,
      patch: { notifyEmail?: string; localeDefault?: "en" | "fr" },
    ): Promise<unknown>;
  };
  livekitHandoffReady(): boolean;
  now(): Date;
};

export type NumberDeps = PhoneSetupDeps & {
  missedCallStore: MissedCallStore;
  linkMissedCallClient(organizationId: string, clientId: string): Promise<unknown>;
  checkNumberRouting(numberE164: string): Promise<NumberRouting>;
  env?: NodeJS.ProcessEnv;
};

export type SetupResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; status: number; code: string; issues?: SetupIssue[]; blockers?: string[] };

const fail = (
  status: number,
  code: string,
  extra: { issues?: SetupIssue[]; blockers?: string[] } = {},
): SetupResult<never> => ({ ok: false, status, code, ...extra });

async function load(deps: PhoneSetupDeps, organization: SetupOrganization) {
  const [record, profile, settings, client] = await Promise.all([
    deps.setups.get(organization.id),
    deps.profiles.getProfile(organization.id),
    deps.orgSettings.get(organization.id),
    organization.missedCallClientId ? deps.getClient(organization.missedCallClientId) : null,
  ]);
  const phone = parsePhoneSettings(profile?.settings.phoneSettings);
  // Same order as the live line (buildProfileConfig): a number bought before the
  // receptionist was set up exists only on the client record.
  const number =
    phone.tradecatchNumberE164 || profile?.phoneNumberE164 || client?.smsFromNumber || undefined;
  return { record, profile, settings, phone, number, client };
}

/** The live settings the request would produce. */
function candidatePhone(
  live: PhoneSettings,
  request: PhoneSetupRequest,
  number: string | undefined,
  now: Date,
): { ok: true; phone: PhoneSettings } | { ok: false; issues: SetupIssue[] } {
  const applied = applyAiCallHandlingUpdate({
    previous: live,
    update: {
      aiCallMode: request.mode!,
      aiSchedule: request.aiSchedule,
      ringTimeoutSeconds: request.ringTimeoutSeconds,
      routingMethod: request.method!,
      contractorPhoneE164: request.contractorPhoneE164 ?? live.contractorPhoneE164,
      businessPhoneE164: request.existingNumberE164,
      personalCallTransferE164: live.personalCallTransferE164,
    },
    tradecatchNumberE164: number,
    now,
  });
  return applied.ok ? { ok: true, phone: applied.phone } : applied;
}

/** Why a submitted setup may not be switched on yet. Empty means it may. */
function blockersFor(input: {
  request: PhoneSetupRequest;
  live: PhoneSettings;
  profile: ReceptionistProfile | null;
  number: string | undefined;
  plan: PlanId;
  livekitHandoffReady: boolean;
  now: Date;
}): string[] {
  const candidate = candidatePhone(input.live, input.request, input.number, input.now);
  if (!candidate.ok) return candidate.issues.map((i) => i.code);
  const blockers: string[] = [];
  // The plan may have changed since the setup was submitted.
  if (!selectableAnsweringModes(input.plan).includes(input.request.mode!)) blockers.push("mode_not_in_plan");
  if (mustTurnForwardingOff(input.live, input.request)) blockers.push("turn_off_forwarding");
  // Nothing answers yet: there is no working setup to protect.
  if (!input.profile?.activated) return blockers;
  const routing = input.live.numberRoutingCheck?.result ?? "unknown";
  const state = evaluateAiCallHandling({
    plan: input.plan,
    activated: true,
    tradecatchNumberE164: input.number,
    phone: candidate.phone,
    numberRouting: routing,
    livekitHandoffReady: input.livekitHandoffReady,
  });
  blockers.push(...state.issues);
  // "My phone rings first" needs proof that the number can do it: without a
  // check the calls could go straight to the receptionist instead.
  if (
    input.request.method === "tradecatch_number" &&
    input.request.mode !== "ai_answers_all" &&
    routing === "unknown"
  ) {
    blockers.push("routing_not_checked");
  }
  return blockers;
}

export async function loadPhoneSetupView(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  options: { canEdit: boolean },
): Promise<PhoneSetupView> {
  const { record, profile, settings, phone, number } = await load(deps, organization);
  const now = deps.now();
  const stale =
    record.provisionState === "purchasing" &&
    record.provisionAt !== null &&
    now.getTime() - Date.parse(record.provisionAt) > PURCHASE_STALE_MS;
  return buildPhoneSetupView({
    record: stale ? { ...record, provisionState: "uncertain" } : record,
    phone,
    plan: organization.plan,
    activated: profile?.activated ?? false,
    tradecatchNumberE164: number,
    livekitHandoffReady: deps.livekitHandoffReady(),
    blockers:
      record.requestStatus === "submitted" && record.request.method && record.request.mode
        ? blockersFor({
            request: record.request,
            live: phone,
            profile,
            number,
            plan: organization.plan,
            livekitHandoffReady: deps.livekitHandoffReady(),
            now,
          })
        : [],
    notifyEmail: settings.notifyEmail,
    language: settings.localeDefault,
    canEdit: options.canEdit,
  });
}

async function putOnLine(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  input: {
    record: PhoneSetupRecord;
    profile: ReceptionistProfile | null;
    live: PhoneSettings;
    number: string | undefined;
    client: ClientAccount | null;
    actor: string;
  },
): Promise<SetupResult> {
  const now = deps.now();
  const { record, profile, live, client } = input;
  const candidate = candidatePhone(live, record.request, input.number, now);
  if (!candidate.ok) return fail(409, "not_ready", { issues: candidate.issues });
  const settings = {
    ...(profile?.settings ?? defaultProfileSettings()),
    phoneSettings: candidate.phone,
  };
  if (client) {
    const checked = validateProfile(
      {
        organizationId: organization.id,
        phoneNumberE164: profile?.phoneNumberE164,
        activated: profile?.activated ?? false,
        settings,
        updatedAt: now.toISOString(),
      },
      { client, capabilities: voiceCapabilitiesForPlan(organization.plan) },
    );
    if (!checked.ok) {
      return fail(409, "not_ready", {
        issues: checked.issues.map((i) => ({ field: i.field, code: "invalid" })),
      });
    }
  }
  await deps.profiles.saveSettings(organization.id, settings, input.actor);
  await deps.setups.markApplied({
    organizationId: organization.id,
    version: record.version,
    applied: record.request,
    previousPhone: profile?.activated ? live : null,
    actor: input.actor,
    at: now.toISOString(),
  });
  await deps.refresh();
  return { ok: true };
}

/**
 * Save a draft or submit the setup. On a business whose line is not answering
 * calls yet, a submitted setup is written to its settings at once. On a live
 * line it waits, and callers keep getting exactly what they get today.
 */
export async function savePhoneSetup(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  input: {
    expectedVersion: number;
    request: PhoneSetupRequest;
    submit: boolean;
    notifyEmail?: string;
    language?: "en" | "fr";
    actor: string;
  },
): Promise<SetupResult<{ waiting: boolean }>> {
  const { record, profile, settings, phone, number, client } = await load(deps, organization);
  if (record.version !== input.expectedVersion) return fail(409, "conflict");
  if (
    input.request.mode &&
    !selectableAnsweringModes(organization.plan).includes(input.request.mode)
  ) {
    return fail(403, "plan_upgrade_required", { issues: [{ field: "mode", code: "not_in_plan" }] });
  }
  if (input.submit) {
    const issues = submitIssues(input.request, {
      tradecatchNumberE164: number,
      notifyEmail: input.notifyEmail ?? settings.notifyEmail,
    });
    if (issues.length > 0) return fail(400, "invalid", { issues });
  }
  const saved = await deps.setups.saveRequest({
    organizationId: organization.id,
    expectedVersion: input.expectedVersion,
    request: input.request,
    submit: input.submit,
    actor: input.actor,
    at: deps.now().toISOString(),
  });
  if (!saved.ok) return fail(409, "conflict");
  const patch = {
    ...(input.notifyEmail && input.notifyEmail !== settings.notifyEmail
      ? { notifyEmail: input.notifyEmail }
      : {}),
    ...(input.language && input.language !== settings.localeDefault
      ? { localeDefault: input.language }
      : {}),
  };
  if (Object.keys(patch).length > 0) await deps.orgSettings.save(organization.id, patch);

  if (!input.submit) return { ok: true, waiting: false };
  if (profile?.activated || mustTurnForwardingOff(phone, input.request)) {
    return { ok: true, waiting: true };
  }
  const applied = await putOnLine(deps, organization, {
    record: saved.record,
    profile,
    live: phone,
    number,
    client,
    actor: input.actor,
  });
  // The request is saved either way; staff see what still blocks it.
  return { ok: true, waiting: !applied.ok };
}

/** Staff: switch the live line to the submitted setup. */
export async function applyPhoneSetup(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  actor: string,
): Promise<SetupResult> {
  const { record, profile, phone, number, client } = await load(deps, organization);
  if (record.requestStatus !== "submitted") return fail(409, "nothing_to_apply");
  const blockers = blockersFor({
    request: record.request,
    live: phone,
    profile,
    number,
    plan: organization.plan,
    livekitHandoffReady: deps.livekitHandoffReady(),
    now: deps.now(),
  });
  if (blockers.length > 0) return fail(409, "not_ready", { blockers });
  return putOnLine(deps, organization, { record, profile, live: phone, number, client, actor });
}

/** Staff: put back the settings that were live before the last switch. */
export async function restorePhoneSetup(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  actor: string,
): Promise<SetupResult> {
  const { record, profile, phone } = await load(deps, organization);
  if (!profile || !record.previousPhone || record.requestStatus !== "applied") {
    return fail(409, "nothing_to_restore");
  }
  const before = parsePhoneSettings(record.previousPhone);
  if (
    before.aiCallMode &&
    before.aiCallMode !== phone.aiCallMode &&
    !selectableAnsweringModes(organization.plan).includes(before.aiCallMode)
  ) {
    return fail(409, "not_ready", { blockers: ["mode_not_in_plan"] });
  }
  const now = deps.now().toISOString();
  // Only what the switch changed goes back; later edits elsewhere are kept.
  const restored: PhoneSettings = {
    ...phone,
    aiCallMode: before.aiCallMode,
    aiSchedule: before.aiSchedule,
    humanRingTimeoutSeconds: before.humanRingTimeoutSeconds,
    routingMethod: before.routingMethod,
    contractorPhoneE164: before.contractorPhoneE164,
    businessPhoneE164: before.businessPhoneE164,
    inboundStrategy: before.inboundStrategy,
    // The line changed again, so an earlier test call no longer proves it.
    modeUpdatedAt: now,
    routingTestStartedAt: undefined,
  };
  await deps.profiles.saveSettings(
    organization.id,
    { ...profile.settings, phoneSettings: restored },
    actor,
  );
  await deps.setups.markRestored(organization.id, actor, now);
  await deps.refresh();
  return { ok: true };
}

/** The customer says forwarding is on. This never counts as verification. */
export async function confirmForwarding(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  actor: string,
): Promise<SetupResult> {
  const { phone, number, profile } = await load(deps, organization);
  if (phone.routingMethod !== "carrier_forwarding" || !number || !profile?.activated) {
    return fail(409, "not_forwarding");
  }
  await deps.setups.confirmForwarding(organization.id, actor, deps.now().toISOString());
  return { ok: true };
}

/** True when any other business holds this number, live or not. */
export async function heldByAnother(
  deps: Pick<NumberDeps, "profiles" | "missedCallStore">,
  organization: Pick<SetupOrganization, "id" | "missedCallClientId">,
  number: string,
) {
  const [latest, active, client] = await Promise.all([
    deps.profiles.findProfileByNumber(number),
    deps.profiles.listActivatedProfiles(),
    deps.missedCallStore.findClientBySmsFromNumber(number),
  ]);
  if (latest && latest.organizationId !== organization.id) return true;
  if (
    active.some(
      (p) =>
        p.organizationId !== organization.id &&
        (p.phoneNumberE164 === number || p.settings.phoneSettings?.tradecatchNumberE164 === number),
    )
  ) {
    return true;
  }
  return Boolean(client && client.id !== organization.missedCallClientId);
}

async function recordNumber(
  deps: NumberDeps,
  organization: SetupOrganization,
  number: string,
  actor: string,
) {
  await deps.profiles.setActivation(
    organization.id,
    { phoneNumberE164: number, activated: false },
    actor,
  );
  const profile = await deps.profiles.getProfile(organization.id);
  if (!profile) return;
  const phone = parsePhoneSettings(profile.settings.phoneSettings);
  const result = await deps.checkNumberRouting(number);
  await deps.profiles.saveSettings(
    organization.id,
    {
      ...profile.settings,
      phoneSettings: {
        ...phone,
        ...(phone.tradecatchNumberE164 ? { tradecatchNumberE164: number } : {}),
        numberRoutingCheck: { result, checkedAt: deps.now().toISOString() },
      },
    },
    actor,
  );
  await deps.refresh();
}

/**
 * Staff: give this business a number TradeCatch already owns. Buys nothing and
 * changes nothing at the carrier. A business that is answering calls keeps its
 * number: replacing a live number is not something a form may do.
 */
export async function assignExistingNumber(
  deps: NumberDeps,
  organization: SetupOrganization,
  input: { numberE164: string; actor: string },
): Promise<SetupResult> {
  const { profile, number: current, record } = await load(deps, organization);
  if (profile?.activated) return fail(409, "line_is_live");
  if (current === input.numberE164) return fail(409, "already_assigned");
  if (await heldByAnother(deps, organization, input.numberE164)) {
    return fail(409, "number_in_use");
  }
  const loop = [record.request.contractorPhoneE164, record.request.existingNumberE164, organization.phoneE164];
  if (loop.includes(input.numberE164)) return fail(409, "customer_own_number");
  if (!organization.missedCallClientId) {
    const ownerPhone =
      organization.phoneE164 ??
      record.request.contractorPhoneE164 ??
      record.request.existingNumberE164;
    if (!ownerPhone) return fail(409, "owner_phone_missing");
    const client = buildClientAccount({
      organization: { ...organization, phoneE164: ownerPhone },
      smsFromNumber: input.numberE164,
    });
    const checked = validateClientConfig(client);
    if (!checked.ok) return fail(409, "invalid_number");
    await deps.missedCallStore.saveClient(client);
    await deps.linkMissedCallClient(organization.id, client.id);
  }
  try {
    await recordNumber(deps, organization, input.numberE164, input.actor);
  } catch (error) {
    if (isProfileConflict(error)) return fail(409, "number_in_use");
    throw error;
  }
  return { ok: true };
}

/**
 * Buy one number under the purchase lock. Every purchase in the product goes
 * through here. When the provider's answer is not clear (a timeout, a crash
 * after the order), the lock stays "uncertain" and blocks another purchase
 * until a person has looked at the account.
 */
export async function purchaseNumberOnce(
  deps: Pick<NumberDeps, "setups" | "missedCallStore" | "linkMissedCallClient" | "now" | "env">,
  organization: OrganizationForProvisioning,
  input: { areaCode?: string; actor: string },
) {
  const at = () => deps.now().toISOString();
  if (!(await deps.setups.claimPurchase(organization.id, input.actor, at()))) {
    throw new NumberProvisioningError(
      "A number was already purchased, or a purchase is in progress or under review, for this organization.",
      409,
    );
  }
  try {
    const result = await provisionOrganizationSmsNumber(
      {
        store: deps.missedCallStore,
        linkMissedCallClient: deps.linkMissedCallClient,
        env: deps.env,
      },
      { organization, areaCode: input.areaCode },
    );
    await deps.setups.settlePurchase(organization.id, "purchased", input.actor, at());
    return result;
  } catch (error) {
    // 4xx and "not configured" are refusals made before any order was placed.
    const nothingBought =
      error instanceof NumberProvisioningError &&
      (error.status < 500 || error.status === 503 || /number search failed/.test(error.message));
    await deps.setups.settlePurchase(
      organization.id,
      nothingBought ? "idle" : "uncertain",
      input.actor,
      at(),
    );
    throw error;
  }
}

/** Staff: buy a local number for a business that submitted its setup. */
export async function provisionNumber(
  deps: NumberDeps,
  organization: SetupOrganization,
  input: { areaCode?: string; actor: string },
): Promise<SetupResult<{ numberE164: string }>> {
  const { record, number } = await load(deps, organization);
  if (number) return fail(409, "already_assigned");
  if (record.requestStatus === "draft") return fail(409, "setup_not_submitted");
  if (record.provisionState !== "idle") return fail(409, "purchase_locked");
  try {
    const result = await purchaseNumberOnce(
      deps,
      {
        ...organization,
        phoneE164:
          organization.phoneE164 ??
          record.request.contractorPhoneE164 ??
          record.request.existingNumberE164 ??
          null,
      },
      { areaCode: input.areaCode ?? record.request.preferredAreaCode, actor: input.actor },
    );
    await recordNumber(deps, organization, result.smsFromNumber, input.actor);
    return { ok: true, numberE164: result.smsFromNumber };
  } catch (error) {
    if (!(error instanceof NumberProvisioningError)) throw error;
    // The provider's own message can carry account details: codes only.
    return fail(
      error.status,
      error.status === 503
        ? "provider_not_configured"
        : error.status === 409
          ? "no_number_available"
          : "provider_failed",
    );
  }
}

/** Staff: they looked at the provider account and no number was bought. */
export async function releasePurchaseLock(
  deps: PhoneSetupDeps,
  organization: SetupOrganization,
  actor: string,
): Promise<SetupResult> {
  const view = await loadPhoneSetupView(deps, organization, { canEdit: true });
  if (view.provisionState !== "uncertain") return fail(409, "no_purchase_to_review");
  await deps.setups.settlePurchase(organization.id, "idle", actor, deps.now().toISOString());
  return { ok: true };
}

/** Staff: read (never change) where the number's calls go. */
export async function checkRouting(
  deps: NumberDeps,
  organization: SetupOrganization,
  actor: string,
): Promise<SetupResult> {
  const { profile, phone, number } = await load(deps, organization);
  if (!number) return fail(409, "no_number");
  if (!profile?.phoneNumberE164 && !profile?.activated) {
    // Known only from the client record so far: write it down, then read it.
    await recordNumber(deps, organization, number, actor);
    return { ok: true };
  }
  const result = await deps.checkNumberRouting(number);
  await deps.profiles.saveSettings(
    organization.id,
    {
      ...profile.settings,
      phoneSettings: {
        ...phone,
        numberRoutingCheck: { result, checkedAt: deps.now().toISOString() },
      },
    },
    actor,
  );
  await deps.refresh();
  return { ok: true };
}
