import { sendBusinessNotifyEmail } from "@/lib/business-notifications";
import { getPgPool } from "@/lib/postgres-pool";
import { getGrowthStore } from "@/product/growth";
import { ensureMissedCallReady, getMissedCallReadStore } from "@/product/missed-call/runtime";
import { selectPrivacyStoreKind } from "@/product/privacy/runtime";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { getSaasStore } from "@/product/saas/runtime";
import { livekitHandoffReady } from "@/product/telephony/livekit-handoff";
import { checkNumberRouting } from "@/product/telephony/number-routing-check";
import {
  createMemoryPhoneSetupStore,
  createPostgresPhoneSetupStore,
  type PhoneSetupStore,
} from "./store";
import type { NumberDeps, PhoneSetupDeps } from "./service";
import { createTwilioForwardingCaller, forwardingCheckNumber } from "./forwarding-call";
import type { ForwardingCheckDeps } from "./forwarding-check";
import {
  createMemoryForwardingCheckStore,
  createPostgresForwardingCheckStore,
  type ForwardingCheckStore,
} from "./forwarding-check-store";

const globalForPhoneSetup = globalThis as unknown as {
  __tradecatchPhoneSetup?: PhoneSetupStore;
  __tradecatchForwardingChecks?: ForwardingCheckStore;
};

/** Durable exactly when accounts are: same rule as the privacy settings store. */
export function getPhoneSetupStore(): PhoneSetupStore {
  return (globalForPhoneSetup.__tradecatchPhoneSetup ??=
    selectPrivacyStoreKind() === "postgres"
      ? createPostgresPhoneSetupStore(getPgPool(String(process.env.DATABASE_URL).trim()))
      : createMemoryPhoneSetupStore());
}

export function getForwardingCheckStore(): ForwardingCheckStore {
  return (globalForPhoneSetup.__tradecatchForwardingChecks ??=
    selectPrivacyStoreKind() === "postgres"
      ? createPostgresForwardingCheckStore(getPgPool(String(process.env.DATABASE_URL).trim()))
      : createMemoryForwardingCheckStore());
}

export function forwardingCheckDeps(): ForwardingCheckDeps {
  const runtime = getReceptionistRuntime();
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  return {
    checks: getForwardingCheckStore(),
    profiles: runtime.profileStore,
    refresh: () => runtime.refresh(true),
    getOrganization: (id) => getSaasStore().getOrganization(id),
    orgSettings: (id) => getGrowthStore().getOrgSettings(id),
    checkNumber: forwardingCheckNumber(),
    caller: createTwilioForwardingCaller(),
    sendEmail: sendBusinessNotifyEmail,
    operatorEmail:
      process.env.ADMIN_ALERT_EMAIL?.trim() || process.env.RESEND_NOTIFY_EMAIL?.trim() || null,
    settingsUrl: (language) => (site ? `${site}/${language}/app/calls/settings` : undefined),
    now: () => new Date(),
  };
}

export function phoneSetupDeps(): PhoneSetupDeps {
  const runtime = getReceptionistRuntime();
  return {
    setups: getPhoneSetupStore(),
    profiles: runtime.profileStore,
    getClient: (id) => getMissedCallReadStore().getClient(id),
    refresh: () => runtime.refresh(true),
    orgSettings: {
      get: (id) => getGrowthStore().getOrgSettings(id),
      save: (id, patch) => getGrowthStore().upsertOrgSettings(id, patch),
    },
    livekitHandoffReady: () => livekitHandoffReady(),
    now: () => new Date(),
  };
}

export async function phoneNumberDeps(): Promise<NumberDeps> {
  const { store } = await ensureMissedCallReady();
  return {
    ...phoneSetupDeps(),
    missedCallStore: store,
    linkMissedCallClient: (organizationId, clientId) =>
      getSaasStore().linkMissedCallClient(organizationId, clientId),
    checkNumberRouting: (number) => checkNumberRouting(number),
  };
}
