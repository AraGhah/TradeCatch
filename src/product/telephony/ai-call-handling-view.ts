import { effectiveHours } from "@/product/business-hours/service";
import { getMissedCallReadStore } from "@/product/missed-call/runtime";
import { defaultProfileSettings } from "@/product/receptionist/profile";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import type { Membership, Organization } from "@/product/saas/types";
import { allows } from "@/product/security/permissions";
import { buildAiCallHandlingView } from "./ai-call-handling-service";
import { livekitHandoffReady } from "./livekit-handoff";
import { parsePhoneSettings } from "./phone-settings";

type Profile = Awaited<
  ReturnType<ReturnType<typeof getReceptionistRuntime>["profileStore"]["getProfile"]>
>;

/** What the answering-mode controls show, wherever in the dashboard they appear. */
export async function loadAiCallHandlingView(
  organization: Organization,
  membership: Pick<Membership, "role">,
  profile: Profile,
) {
  const settings = profile?.settings ?? defaultProfileSettings();
  const phone = parsePhoneSettings(settings.phoneSettings);
  const client = organization.missedCallClientId
    ? await getMissedCallReadStore()
        .getClient(organization.missedCallClientId)
        .catch(() => null)
    : null;
  return buildAiCallHandlingView({
    ...effectiveHours({ settings, client, organizationTimezone: organization.timezone }),
    plan: organization.plan,
    activated: profile?.activated ?? false,
    tradecatchNumberE164: phone.tradecatchNumberE164 || profile?.phoneNumberE164,
    phone,
    canEdit: allows(membership.role, "manage_settings", false),
    livekitHandoffReady: livekitHandoffReady(),
    transferTargets: [
      settings.emergencyTransferE164,
      settings.fallbackTransferE164,
      settings.transferSettings?.primaryTransferE164,
      settings.transferSettings?.secondaryTransferE164,
      ...(settings.transferSettings?.additionalTransferE164s ?? []),
      phone.humanTransferE164,
      phone.backupTransferE164,
      ...settings.routing.map((r) => r.phoneE164),
    ],
  });
}
