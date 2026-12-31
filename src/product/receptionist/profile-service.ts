/**
 * Owner + ops operations on receptionist profiles, independent of HTTP so the
 * rules (roles, validation, activation guard, number conflicts) are unit-tested.
 * The route handlers only authenticate and translate `{ status, body }`.
 */

import type { ClientAccount } from "@/product/missed-call/types";
import type { PlanId } from "@/product/saas/entitlements";
import {
  lockedVoiceSettingChanges,
  lockedVoiceSettingsBody,
  voiceCapabilitiesForPlan,
} from "./plan-limits";
import {
  defaultProfileSettings,
  profileSettingsSchema,
  validateProfile,
  type ProfileIssue,
} from "./profile";
import { parsePhoneSettings } from "@/product/telephony/phone-settings";
import { isProfileConflict, type ProfileStore } from "./profile-store";

export type ServiceResult = { status: number; body: Record<string, unknown> };

export type OwnerSaveDeps = {
  profiles: ProfileStore;
  getClient(clientAccountId: string): Promise<ClientAccount | null>;
  /** Re-read tenant profiles so new calls use the change immediately here. */
  refresh(force: boolean): Promise<void>;
  addTimeline?(input: {
    organizationId: string;
    actor: string;
    at: string;
  }): Promise<unknown>;
  env?: NodeJS.ProcessEnv;
};

export async function saveOwnerSettings(
  deps: OwnerSaveDeps,
  input: {
    /** `plan` limits what can be switched on or reconfigured. */
    organization: {
      id: string;
      missedCallClientId: string | null;
      plan: PlanId;
    };
    role: "owner" | "admin" | "member" | "viewer";
    userEmail: string;
    body: unknown;
  },
): Promise<ServiceResult> {
  if (input.role !== "owner" && input.role !== "admin") {
    return {
      status: 403,
      body: { error: "Only an owner or admin can change the receptionist." },
    };
  }

  // A save names the fields its page edits. Everything else (phone
  // settings, voices, what to collect...) is kept as saved, never reset to
  // defaults by a page that does not show it.
  const existing = await deps.profiles.getProfile(input.organization.id);
  const body =
    existing &&
    input.body &&
    typeof input.body === "object" &&
    !Array.isArray(input.body)
      ? { ...existing.settings, ...(input.body as Record<string, unknown>) }
      : input.body;
  const parsed = profileSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: "Invalid settings.",
        issues: parsed.error.issues.map((i): ProfileIssue => ({
          field: i.path.join("."),
          message: i.message,
        })),
      },
    };
  }

  const capabilities = voiceCapabilitiesForPlan(input.organization.plan);
  // Nobody can switch on or reconfigure what the plan does not include.
  // Anything saved before a downgrade is kept but not used at runtime; see
  // plan-limits.ts.
  const locked = lockedVoiceSettingChanges(
    input.organization.plan,
    existing?.settings ?? defaultProfileSettings(),
    parsed.data,
  );
  if (locked.length > 0) {
    return { status: 403, body: lockedVoiceSettingsBody(locked) };
  }

  const client = input.organization.missedCallClientId
    ? await deps.getClient(input.organization.missedCallClientId)
    : null;
  if (!client) {
    return {
      status: 409,
      body: {
        error:
          "Your phone client is not linked yet. Ask the founder to connect it.",
      },
    };
  }

  const checked = validateProfile(
    {
      organizationId: input.organization.id,
      phoneNumberE164: existing?.phoneNumberE164,
      activated: existing?.activated ?? false,
      settings: parsed.data,
      updatedAt: new Date().toISOString(),
    },
    { client, env: deps.env, capabilities },
  );
  if (!checked.ok) {
    return {
      status: 400,
      body: { error: "Invalid settings.", issues: checked.issues },
    };
  }

  // Ops fields (number, activation) are never taken from the owner's payload.
  const saved = await deps.profiles.saveSettings(
    input.organization.id,
    parsed.data,
    input.userEmail,
  );
  await deps.refresh(true);
  try {
    await deps.addTimeline?.({
      organizationId: input.organization.id,
      actor: input.userEmail,
      at: saved.updatedAt,
    });
  } catch (err) {
    console.warn("[receptionist] timeline write failed", err);
  }

  return {
    status: 200,
    body: {
      ok: true,
      activated: saved.activated,
      settings: saved.settings,
      updatedAt: saved.updatedAt,
    },
  };
}

export type ActivateDeps = {
  profiles: ProfileStore;
  getOrganization(id: string): Promise<{
    id: string;
    missedCallClientId: string | null;
    /** Decides what the line may do; there is no "no limits" default. */
    plan: PlanId;
  } | null>;
  getClient(clientAccountId: string): Promise<ClientAccount | null>;
  refresh(force: boolean): Promise<void>;
  /** True when the profile is now answering calls (after refresh). */
  isAnswering(organizationId: string): boolean;
  env?: NodeJS.ProcessEnv;
};

/**
 * Owner/admin toggle: activates routing for the org's assigned (or business)
 * phone number. Does not invent a Twilio number — uses the existing ops-assigned
 * number, else the organization / Module A SMS number as a staging/demo target.
 */
export async function ownerToggleActivation(
  deps: ActivateDeps & {
    getOrgPhone?(
      organizationId: string,
    ): Promise<string | null | undefined>;
  },
  input: {
    organization: { id: string; missedCallClientId: string | null };
    role: "owner" | "admin" | "member" | "viewer";
    userEmail: string;
    activated: boolean;
    /** Optional explicit number (ops / admin). Owners cannot override an existing ops number. */
    phoneNumberE164?: string;
  },
): Promise<ServiceResult> {
  if (input.role !== "owner" && input.role !== "admin") {
    return {
      status: 403,
      body: { error: "Only an owner or admin can activate the receptionist." },
    };
  }

  // Switching off never goes through the activation checks (a linked client,
  // a plan with voice, a number): an owner can always turn their receptionist
  // off, and nothing is invented to make that possible.
  if (!input.activated) {
    return deactivateProfile(deps, {
      organizationId: input.organization.id,
      actor: input.userEmail,
    });
  }

  const existing = await deps.profiles.getProfile(input.organization.id);
  let phone =
    input.phoneNumberE164?.trim() ||
    existing?.phoneNumberE164 ||
    (await deps.getOrgPhone?.(input.organization.id)) ||
    undefined;

  if (!phone && input.organization.missedCallClientId) {
    const client = await deps.getClient(input.organization.missedCallClientId);
    phone = client?.smsFromNumber;
  }

  if (!phone) {
    return {
      status: 409,
      body: {
        error:
          "No phone number is assigned yet. Link a business number or ask ops to assign one before activating.",
      },
    };
  }

  const result = await activateProfile(deps, {
    organizationId: input.organization.id,
    phoneNumberE164: phone,
    activated: true,
    actor: input.userEmail,
  });
  // Already on and answering: report it instead of rewriting the row.
  if (result.status === 200 && existing?.activated) {
    result.body.changed = false;
  } else if (result.status === 200) {
    result.body.changed = true;
  }
  return result;
}

/**
 * Switch a receptionist off: persists `activated = false` (the number,
 * settings, call history, customers and appointments are untouched), re-reads
 * the live profile set so this server stops answering at once, and reports
 * what is really true afterwards. Repeating it is harmless (`changed: false`).
 */
export async function deactivateProfile(
  deps: Pick<ActivateDeps, "profiles" | "refresh" | "isAnswering">,
  input: { organizationId: string; actor: string },
): Promise<ServiceResult> {
  const existing = await deps.profiles.getProfile(input.organizationId);
  if (!existing || !existing.activated) {
    return {
      status: 200,
      body: {
        ok: true,
        changed: false,
        organizationId: input.organizationId,
        activated: false,
        phoneNumberE164: existing?.phoneNumberE164 ?? null,
        answering: false,
      },
    };
  }
  const profile = await deps.profiles.deactivate(
    input.organizationId,
    input.actor,
  );
  await deps.refresh(true);
  const answering = deps.isAnswering(input.organizationId);
  // The store said "off" but this server still has the line loaded: do not
  // report success for something that is not true yet.
  if (!profile || profile.activated || answering) {
    return {
      status: 500,
      body: {
        error:
          "The receptionist could not be switched off. Nothing was changed on your account. Please try again.",
      },
    };
  }
  return {
    status: 200,
    body: {
      ok: true,
      changed: true,
      organizationId: input.organizationId,
      activated: false,
      phoneNumberE164: profile.phoneNumberE164 ?? null,
      answering: false,
    },
  };
}

export async function activateProfile(
  deps: ActivateDeps,
  input: {
    organizationId: string;
    phoneNumberE164: string;
    activated: boolean;
    actor: string;
  },
): Promise<ServiceResult> {
  const org = await deps.getOrganization(input.organizationId);
  if (!org) return { status: 404, body: { error: "Organization not found." } };
  if (!org.missedCallClientId) {
    return {
      status: 409,
      body: { error: "Link the organization to a missed-call client first." },
    };
  }
  const client = await deps.getClient(org.missedCallClientId);
  if (!client)
    return { status: 404, body: { error: "Missed-call client not found." } };

  const capabilities = voiceCapabilitiesForPlan(org.plan);
  // Backend gate: the phone line is only switched on for a plan that includes
  // the voice receptionist. Switching it off is always allowed.
  if (input.activated && !capabilities.voice) {
    return {
      status: 403,
      body: {
        error:
          "The voice receptionist is not part of your current plan.",
        code: "plan_upgrade_required",
        feature: "AI_RECEPTIONIST_VOICE",
      },
    };
  }

  if (input.activated) {
    // Never go live with settings that would not pass the production checks.
    const existing = await deps.profiles.getProfile(input.organizationId);
    const settings = existing?.settings ?? defaultProfileSettings();
    const phone = parsePhoneSettings(settings.phoneSettings);
    // A new line on a backup plan starts as a backup: without a chosen mode the
    // receptionist would answer every call. A line already live is left alone.
    if (!existing?.activated && !phone.aiCallMode && !capabilities.immediateAnswering) {
      settings.phoneSettings = {
        ...phone,
        aiCallMode: "missed_calls_only",
        inboundStrategy: phone.routingMethod === "carrier_forwarding" ? "ai_first" : "human_first",
      };
      await deps.profiles.saveSettings(input.organizationId, settings, input.actor);
    }
    const checked = validateProfile(
      {
        organizationId: input.organizationId,
        phoneNumberE164: input.phoneNumberE164,
        activated: true,
        settings,
        updatedAt: new Date().toISOString(),
      },
      { client, env: deps.env, capabilities },
    );
    if (!checked.ok) {
      return {
        status: 400,
        body: {
          error: "Profile is not ready to activate.",
          issues: checked.issues,
        },
      };
    }
  }

  try {
    const profile = await deps.profiles.setActivation(
      input.organizationId,
      { phoneNumberE164: input.phoneNumberE164, activated: input.activated },
      input.actor,
    );
    await deps.refresh(true);
    return {
      status: 200,
      body: {
        ok: true,
        organizationId: input.organizationId,
        activated: profile.activated,
        phoneNumberE164: profile.phoneNumberE164,
        answering: deps.isAnswering(input.organizationId),
      },
    };
  } catch (err) {
    if (isProfileConflict(err)) {
      const message =
        err instanceof Error ? err.message : "Number already in use";
      return { status: 409, body: { error: message } };
    }
    throw err;
  }
}
