/**
 * Saving when a business is open. Both plans have the full editor: per-day
 * hours, closed days, holidays and the time zone. What the AI does with those
 * hours is the answering mode, which is saved elsewhere and gated by plan.
 */
import { z } from "zod";
import { isValidTimeZone } from "@/lib/time-zone";
import type { ClientAccount } from "@/product/missed-call/types";
import {
  defaultProfileSettings,
  validateProfile,
  type ProfileSettings,
} from "@/product/receptionist/profile";
import type { ProfileStore } from "@/product/receptionist/profile-store";
import { voiceCapabilitiesForPlan } from "@/product/receptionist/plan-limits";
import type { PlanId } from "@/product/saas/entitlements";
import { businessHoursSchema, type BusinessHours } from "./model";

/** Shown until a business sets its own hours; the same as a new phone client. */
export const DEFAULT_BUSINESS_HOURS: BusinessHours = {
  start: "08:00",
  end: "17:00",
  days: [1, 2, 3, 4, 5],
};

/** The hours and time zone the live line reads (same order as buildProfileConfig). */
export function effectiveHours(input: {
  settings: Pick<ProfileSettings, "businessHours" | "timezone">;
  client: Pick<ClientAccount, "businessHours" | "timezone"> | null;
  organizationTimezone: string;
}): { businessHours: BusinessHours; timezone: string; saved: boolean } {
  const { settings, client } = input;
  return {
    businessHours: settings.businessHours ?? client?.businessHours ?? DEFAULT_BUSINESS_HOURS,
    timezone: settings.timezone ?? client?.timezone ?? input.organizationTimezone,
    saved: Boolean(settings.businessHours),
  };
}

export const businessHoursUpdateSchema = z
  .object({
    businessHours: businessHoursSchema,
    timezone: z.string().trim().refine(isValidTimeZone, "invalid_timezone"),
  })
  .strict();

export type HoursIssue = { field: string; code: string };

export async function saveBusinessHours(
  profiles: ProfileStore,
  input: {
    organizationId: string;
    plan: PlanId;
    client: ClientAccount | null;
    body: unknown;
    actor: string;
  },
): Promise<
  | { ok: true; businessHours: BusinessHours; timezone: string }
  | { ok: false; issues: HoursIssue[] }
> {
  const parsed = businessHoursUpdateSchema.safeParse(input.body);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ field: i.path.join("."), code: i.message })),
    };
  }
  const { businessHours, timezone } = parsed.data;
  const profile = await profiles.getProfile(input.organizationId);
  const settings = {
    ...(profile?.settings ?? defaultProfileSettings()),
    businessHours,
    timezone,
  };
  // A live line must never be left with settings it cannot be built from. What was
  // already missing (a line still being set up) is no reason to refuse new hours.
  if (input.client && profile) {
    const options = {
      client: input.client,
      capabilities: voiceCapabilitiesForPlan(input.plan),
    };
    const fields = (candidate: typeof settings) => {
      const checked = validateProfile({ ...profile, settings: candidate }, options);
      return checked.ok ? [] : checked.issues.map((i) => i.field);
    };
    const known = new Set(fields(profile.settings as typeof settings));
    const introduced = fields(settings).filter((field) => !known.has(field));
    if (introduced.length > 0) {
      return { ok: false, issues: introduced.map((field) => ({ field, code: "invalid" })) };
    }
  }
  await profiles.saveSettings(input.organizationId, settings, input.actor);
  return { ok: true, businessHours, timezone };
}
