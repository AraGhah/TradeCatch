/**
 * New accounts can only be created on a plan sold today. Legacy plans stay
 * valid for the customers who already have them.
 */
import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { GET as listDemos, POST as createDemo } from "../../src/app/api/admin/demo-businesses/route";
import { PATCH as patchBusiness } from "../../src/app/api/businesses/[id]/route";
import { POST as provision } from "../../src/app/api/missed-call/ops/provision-organization/route";
import { createDemoBusinessSchema } from "../../src/product/demo/business-service";
import { resetGrowthRuntimeForTests } from "../../src/product/growth/runtime";
import { LEGACY_PLAN_IDS, PUBLIC_PLAN_IDS } from "../../src/product/saas/entitlements";
import { getSaasStore, resetSaasRuntimeForTests } from "../../src/product/saas/runtime";
import { resetStarterRuntimeForTests } from "../../src/product/starter/runtime";

const KEYS = ["MISSED_CALL_OPS_SECRET", "DATABASE_URL", "MISSED_CALL_DURABLE_STORE", "MISSED_CALL_ALLOW_DEMO"] as const;
const original = new Map(KEYS.map((key) => [key, process.env[key]]));
const REFUSED = [...LEGACY_PLAN_IDS, "enterprise", "", "Professional", null, 1];

function resetStores() {
  resetSaasRuntimeForTests();
  resetStarterRuntimeForTests();
  resetGrowthRuntimeForTests();
}

function request(method: string, path: string, body?: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: "Bearer unit-test-ops-secret",
      "x-ops-actor": "unit-test",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

type Body = {
  created: boolean;
  business: { subscriptionPlan: string };
  businesses: { id: string; subscriptionPlan: string }[];
  organization: { id: string; plan: string };
};
const read = async (response: Response) => (await response.json()) as Body;

const demoBody = (email: string) => ({
  businessName: "Plan Demo",
  industry: "plumbing",
  ownerEmail: email,
  language: "en",
});
const customerBody = (email: string, plan: unknown) => ({
  email,
  organizationName: "Plan Customer",
  ownerName: "Plan Owner",
  locale: "fr",
  plan,
});

describe("plans offered to new accounts", () => {
  beforeEach(() => {
    process.env.MISSED_CALL_OPS_SECRET = "unit-test-ops-secret";
    process.env.MISSED_CALL_ALLOW_DEMO = "1";
    delete process.env.DATABASE_URL;
    delete process.env.MISSED_CALL_DURABLE_STORE;
    resetStores();
  });
  after(() => {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetStores();
  });

  it("both creation routes accept every plan sold today", async () => {
    for (const plan of PUBLIC_PLAN_IDS) {
      const demo = await createDemo(
        request("POST", "/api/admin/demo-businesses", { ...demoBody(`demo-${plan}@example.test`), subscriptionPlan: plan }),
      );
      assert.equal(demo.status, 201);
      assert.equal((await read(demo)).business.subscriptionPlan, plan);

      const customer = await provision(
        request("POST", "/api/missed-call/ops/provision-organization", customerBody(`owner-${plan}@example.test`, plan)),
      );
      assert.equal(customer.status, 201);
      assert.equal((await read(customer)).organization.plan, plan);
    }
  });

  it("a demo created without a plan still gets Professional", () => {
    assert.equal(createDemoBusinessSchema.parse(demoBody("default@example.test")).subscriptionPlan, "professional");
  });

  it("both creation routes refuse legacy and unknown plans and create nothing", async () => {
    for (const plan of REFUSED) {
      const demo = await createDemo(
        request("POST", "/api/admin/demo-businesses", { ...demoBody("refused@example.test"), subscriptionPlan: plan }),
      );
      assert.equal(demo.status, 400, `demo ${plan}`);
      const customer = await provision(
        request("POST", "/api/missed-call/ops/provision-organization", customerBody("refused@example.test", plan)),
      );
      assert.equal(customer.status, 400, `customer ${plan}`);
      assert.equal(await getSaasStore().getUserByEmail("refused@example.test"), null, String(plan));
    }
  });

  for (const plan of LEGACY_PLAN_IDS) {
    it(`an existing ${plan} account keeps its plan when listed, edited or provisioned again`, async () => {
      const store = getSaasStore();
      const email = `legacy-${plan}@example.test`;
      const { organization } = await store.createOrganizationWithOwner({
        name: `Legacy ${plan}`,
        ownerEmail: email,
        ownerName: "Legacy Owner",
        locale: "en",
        plan,
        accountType: "demo",
      });

      const listed = await read(await listDemos(request("GET", "/api/admin/demo-businesses")));
      assert.deepEqual(
        listed.businesses.map((row) => [row.id, row.subscriptionPlan]),
        [[organization.id, plan]],
      );

      const edited = await patchBusiness(request("PATCH", `/api/businesses/${organization.id}`, { city: "Laval" }), {
        params: Promise.resolve({ id: organization.id }),
      });
      assert.equal(edited.status, 200);
      assert.equal((await read(edited)).business.subscriptionPlan, plan);

      const repeated = await provision(
        request("POST", "/api/missed-call/ops/provision-organization", customerBody(email, plan)),
      );
      assert.equal(repeated.status, 200);
      const body = await read(repeated);
      assert.equal(body.created, false);
      assert.equal(body.organization.id, organization.id);

      const stored = await store.getOrganization(organization.id);
      assert.equal(stored?.plan, plan);
    });
  }
});
