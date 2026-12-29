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

const globalForPhoneSetup = globalThis as unknown as {
  __tradecatchPhoneSetup?: PhoneSetupStore;
};

/** Durable exactly when accounts are: same rule as the privacy settings store. */
export function getPhoneSetupStore(): PhoneSetupStore {
  return (globalForPhoneSetup.__tradecatchPhoneSetup ??=
    selectPrivacyStoreKind() === "postgres"
      ? createPostgresPhoneSetupStore(getPgPool(String(process.env.DATABASE_URL).trim()))
      : createMemoryPhoneSetupStore());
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
