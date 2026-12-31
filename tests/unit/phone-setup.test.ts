/**
 * Phone setup: both plans choose between a dedicated number and their existing
 * number, and no choice, refresh or double click can change a live line, buy a
 * number twice or hand over someone else's. Everything here is in memory or on
 * PGlite with a mocked provider: no real number, call or message.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import { createPglite, pgliteAvailable, poolOf, type PgliteDb } from "../support/pglite-pool";
import { NumberProvisioningError } from "../../src/product/missed-call/number-provisioning";
import { createMemoryStore } from "../../src/product/missed-call/store";
import {
  CARRIER_GUIDES,
  CARRIERS,
  forwardingInstructions,
} from "../../src/product/phone-setup/carriers";
import {
  phoneSetupRequestSchema,
  submitIssues,
  type PhoneSetupRequest,
} from "../../src/product/phone-setup/model";
import {
  applyPhoneSetup,
  assignExistingNumber,
  checkRouting,
  confirmForwarding,
  heldByAnother,
  loadPhoneSetupView,
  provisionNumber,
  purchaseNumberOnce,
  releasePurchaseLock,
  restorePhoneSetup,
  savePhoneSetup,
  type NumberDeps,
  type SetupOrganization,
} from "../../src/product/phone-setup/service";
import {
  createMemoryPhoneSetupStore,
  createPostgresPhoneSetupStore,
  type PhoneSetupStore,
} from "../../src/product/phone-setup/store";
import { defaultProfileSettings } from "../../src/product/receptionist/profile";
import { createMemoryProfileStore } from "../../src/product/receptionist/profile-store";
import type { PlanId } from "../../src/product/saas/entitlements";
import type { NumberRouting } from "../../src/product/telephony/ai-call-handling";
import {
  defaultPhoneSettings,
  parsePhoneSettings,
} from "../../src/product/telephony/phone-settings";
import type { PhoneSettings } from "../../src/product/telephony/types";

const CELL = "+15142010142";
const SHOP = "+15142010100";
const TC = "+14382010188";
const OTHER_TC = "+14382010199";
const EDIT = { canEdit: true };
const PLANS: PlanId[] = ["essential", "professional"];

const dedicated: PhoneSetupRequest = {
  method: "tradecatch_number",
  mode: "ai_answers_all",
  preferredCity: "Montréal",
  preferredAreaCode: "514",
  contractorPhoneE164: CELL,
};
const forwarding: PhoneSetupRequest = {
  method: "carrier_forwarding",
  mode: "missed_calls_only",
  existingNumberE164: SHOP,
  carrier: "rogers",
  device: "iphone",
  usedForPersonal: false,
};

function org(plan: PlanId = "professional", over: Partial<SetupOrganization> = {}): SetupOrganization {
  return {
    id: "org_1",
    name: "Bea's Plumbing",
    plan,
    timezone: "America/Toronto",
    phoneE164: null,
    missedCallClientId: null,
    ...over,
  };
}

function harness(routing: NumberRouting = "webhook") {
  let clock = Date.parse("2026-12-28T15:00:00Z");
  const settings = new Map<string, { notifyEmail?: string; localeDefault: "en" | "fr" }>();
  const missedCallStore = createMemoryStore();
  const linked: string[] = [];
  const deps: NumberDeps = {
    setups: createMemoryPhoneSetupStore(),
    profiles: createMemoryProfileStore(),
    getClient: (id) => missedCallStore.getClient(id),
    refresh: async () => undefined,
    orgSettings: {
      get: async (id) => settings.get(id) ?? { localeDefault: "fr" },
      save: async (id, patch) =>
        settings.set(id, { localeDefault: "fr", ...settings.get(id), ...patch }),
    },
    livekitHandoffReady: () => true,
    now: () => new Date((clock += 1000)),
    missedCallStore,
    linkMissedCallClient: async (_org, client) => linked.push(client),
    checkNumberRouting: async () => routing,
    env: {
      NODE_ENV: "test",
      TWILIO_ACCOUNT_SID: "AC_test",
      TWILIO_AUTH_TOKEN: "token_test",
      MISSED_CALL_PUBLIC_WEBHOOK_BASE: "https://tradecatch.test",
    } as unknown as NodeJS.ProcessEnv,
  };
  return { deps, linked, settings, advance: (ms: number) => (clock += ms) };
}

async function submit(deps: NumberDeps, o: SetupOrganization, request: PhoneSetupRequest) {
  const { version } = await deps.setups.get(o.id);
  return savePhoneSetup(deps, o, {
    expectedVersion: version,
    request,
    submit: true,
    notifyEmail: "owner@example.com",
    actor: "owner@example.com",
  });
}

/** A line that answers calls today, on `number`, with `phone`. */
async function live(deps: NumberDeps, o: SetupOrganization, phone: Partial<PhoneSettings>, number = TC) {
  await deps.profiles.saveSettings(
    o.id,
    { ...defaultProfileSettings(), phoneSettings: { ...defaultPhoneSettings(), ...phone } },
    "seed",
  );
  await deps.profiles.setActivation(o.id, { phoneNumberE164: number, activated: true }, "seed");
}
const phoneOf = async (deps: NumberDeps, id = "org_1") =>
  parsePhoneSettings((await deps.profiles.getProfile(id))?.settings.phoneSettings);

describe("phone setup: both plans, both options", () => {
  for (const plan of PLANS) {
    for (const request of [dedicated, forwarding]) {
      for (const mode of ["ai_answers_all", "missed_calls_only"] as const) {
        if (plan === "essential" && mode === "ai_answers_all") {
          it(`${plan} cannot choose ${request.method} with ${mode}, as a draft or submitted`, async () => {
            const { deps } = harness();
            for (const submitted of [false, true]) {
              const result = await savePhoneSetup(deps, org(plan), {
                expectedVersion: 0,
                request: { ...request, mode },
                submit: submitted,
                notifyEmail: "owner@example.com",
                actor: "owner@example.com",
              });
              assert.ok(!result.ok && result.code === "plan_upgrade_required" && result.status === 403);
            }
            assert.equal(await deps.profiles.getProfile("org_1"), null);
          });
          continue;
        }
        it(`${plan} can choose ${request.method} with ${mode}`, async () => {
          const { deps } = harness();
          const result = await submit(deps, org(plan), { ...request, mode });
          assert.deepEqual(result, { ok: true, waiting: false });
          const view = await loadPhoneSetupView(deps, org(plan), EDIT);
          assert.equal(view.current.method, request.method);
          assert.equal(view.current.mode, mode);
          assert.equal(view.requestStatus, "applied");
          assert.equal(
            view.stage,
            request.method === "tradecatch_number" ? "setup_pending" : "awaiting_configuration",
          );
          assert.ok(view.outstanding.includes("assign_number"));
        });
      }
    }
  }

  it("a half-finished setup is kept and resumes where it was", async () => {
    const { deps } = harness();
    const draft: PhoneSetupRequest = { method: "carrier_forwarding", carrier: "fizz" };
    const saved = await savePhoneSetup(deps, org(), {
      expectedVersion: 0,
      request: draft,
      submit: false,
      actor: "owner",
    });
    assert.ok(saved.ok);
    const view = await loadPhoneSetupView(deps, org(), EDIT);
    assert.equal(view.requestStatus, "draft");
    assert.deepEqual(view.request, draft);
    assert.equal(await deps.profiles.getProfile("org_1"), null, "a draft reaches no phone line");
  });

  it("two windows cannot overwrite each other", async () => {
    const { deps } = harness();
    const save = () =>
      savePhoneSetup(deps, org(), { expectedVersion: 0, request: {}, submit: false, actor: "o" });
    assert.ok((await save()).ok);
    const second = await save();
    assert.ok(!second.ok && second.code === "conflict");
  });

  it("submitting needs the fields of the chosen option, and refuses a loop", () => {
    const missing = (r: PhoneSetupRequest) =>
      submitIssues(r, { notifyEmail: "a@example.com" }).map((i) => i.field);
    assert.deepEqual(missing({}), ["method", "mode"]);
    assert.deepEqual(missing({ method: "tradecatch_number", mode: "ai_answers_all" }), [
      "preferredAreaCode",
      "contractorPhoneE164",
    ]);
    assert.deepEqual(missing({ method: "carrier_forwarding", mode: "ai_answers_all" }), [
      "existingNumberE164",
      "carrier",
      "device",
      "usedForPersonal",
    ]);
    const loop = submitIssues(
      { ...forwarding, existingNumberE164: TC },
      { tradecatchNumberE164: TC, notifyEmail: "a@example.com" },
    );
    assert.deepEqual(loop, [{ field: "existingNumberE164", code: "loop_tradecatch_number" }]);
  });

  it("only Canadian numbers and area codes are accepted, and unknown fields are refused", () => {
    assert.equal(
      phoneSetupRequestSchema.parse({ contractorPhoneE164: "514 201-0142" }).contractorPhoneE164,
      CELL,
    );
    for (const bad of [
      { preferredAreaCode: "212" },
      { contractorPhoneE164: "+12125550100" },
      { existingNumberE164: "123" },
      { tradecatchNumberE164: TC },
      { method: "sip_trunk" },
    ]) {
      assert.equal(phoneSetupRequestSchema.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });
});

describe("phone setup: a line that answers calls is protected", () => {
  it("a new request leaves the live settings byte for byte the same", async () => {
    const { deps } = harness();
    await live(deps, org(), { aiCallMode: "ai_answers_all", contractorPhoneE164: CELL });
    const before = structuredClone(await deps.profiles.getProfile("org_1"));
    const result = await submit(deps, org(), forwarding);
    assert.deepEqual(result, { ok: true, waiting: true });
    assert.deepEqual(await deps.profiles.getProfile("org_1"), before);
    const view = await loadPhoneSetupView(deps, org(), EDIT);
    assert.equal(view.changePending, true);
    assert.equal(view.current.method, "tradecatch_number");
    assert.ok(view.outstanding.includes("apply_setup"));
  });

  it("staff apply it, then can put the previous setup back", async () => {
    const { deps } = harness();
    await live(deps, org(), {
      aiCallMode: "ai_answers_all",
      routingMethod: "tradecatch_number",
      contractorPhoneE164: CELL,
    });
    await submit(deps, org(), { ...forwarding, mode: "ai_answers_all" });
    assert.deepEqual(await applyPhoneSetup(deps, org(), "staff"), { ok: true });
    let phone = await phoneOf(deps);
    assert.equal(phone.routingMethod, "carrier_forwarding");
    assert.equal(phone.businessPhoneE164, SHOP);
    assert.equal(phone.routingVerification, undefined, "nothing is verified without a test call");
    assert.equal((await deps.profiles.getProfile("org_1"))?.phoneNumberE164, TC);

    assert.deepEqual(await restorePhoneSetup(deps, org(), "staff"), { ok: true });
    phone = await phoneOf(deps);
    assert.equal(phone.routingMethod, "tradecatch_number");
    assert.equal(phone.contractorPhoneE164, CELL);
    assert.equal((await loadPhoneSetupView(deps, org(), EDIT)).changePending, true);
    const again = await restorePhoneSetup(deps, org(), "staff");
    assert.ok(!again.ok && again.code === "nothing_to_restore");
  });

  for (const [routing, blocker, support] of [
    ["sip_trunk", "number_routed_to_sip_trunk", "unavailable"],
    ["unknown", "routing_not_checked", "pending"],
  ] as const) {
    it(`"phone rings first" on a number routed ${routing} is refused, never turned into "answer all"`, async () => {
      const { deps } = harness(routing);
      await live(deps, org(), {
        aiCallMode: "ai_answers_all",
        numberRoutingCheck:
          routing === "unknown" ? undefined : { result: routing, checkedAt: "2026-12-01T00:00:00Z" },
      });
      await submit(deps, org(), { ...dedicated, mode: "missed_calls_only" });
      const view = await loadPhoneSetupView(deps, org(), EDIT);
      assert.equal(view.modeSupport, support);
      assert.ok(view.blockers.includes(blocker), view.blockers.join());
      const applied = await applyPhoneSetup(deps, org(), "staff");
      assert.ok(!applied.ok && applied.blockers?.includes(blocker));
      assert.equal(view.request.mode, "missed_calls_only");
      assert.equal((await phoneOf(deps)).aiCallMode, "ai_answers_all");
    });
  }

  it("moving off forwarding to the same phone waits until forwarding is off", async () => {
    const { deps } = harness();
    await live(deps, org(), {
      aiCallMode: "missed_calls_only",
      routingMethod: "carrier_forwarding",
      businessPhoneE164: CELL,
      numberRoutingCheck: { result: "webhook", checkedAt: "2026-12-01T00:00:00Z" },
    });
    const wanted: PhoneSetupRequest = { ...dedicated, mode: "missed_calls_only" };
    await submit(deps, org(), wanted);
    const view = await loadPhoneSetupView(deps, org(), EDIT);
    assert.ok(view.outstanding.includes("turn_off_forwarding"));
    const refused = await applyPhoneSetup(deps, org(), "staff");
    assert.ok(!refused.ok && refused.blockers?.includes("turn_off_forwarding"));
    await submit(deps, org(), { ...wanted, forwardingOff: true });
    assert.deepEqual(await applyPhoneSetup(deps, org(), "staff"), { ok: true });
  });
});

describe("phone setup: after a downgrade", () => {
  it("the live line keeps working until the business is moved to backup answering", async () => {
    const { deps } = harness();
    await live(deps, org("professional"), {
      aiCallMode: "ai_answers_all",
      routingMethod: "tradecatch_number",
      contractorPhoneE164: CELL,
      numberRoutingCheck: { result: "webhook", checkedAt: "2026-12-01T00:00:00Z" },
    });
    await submit(deps, org("professional"), { ...dedicated, mode: "after_hours_only" });
    const after = org("essential");
    const refused = await applyPhoneSetup(deps, after, "staff");
    assert.ok(!refused.ok && refused.blockers?.includes("mode_not_in_plan"));
    assert.equal((await phoneOf(deps)).aiCallMode, "ai_answers_all", "nothing changed by itself");
    const view = await loadPhoneSetupView(deps, after, EDIT);
    assert.deepEqual(view.allowedModes, ["missed_calls_only"]);
    assert.equal(view.upgradePlan, "professional");

    await submit(deps, after, { ...dedicated, mode: "missed_calls_only" });
    assert.deepEqual(await applyPhoneSetup(deps, after, "staff"), { ok: true });
    const restored = await restorePhoneSetup(deps, after, "staff");
    assert.ok(!restored.ok, "restore cannot bring back a mode the plan lacks");
    assert.equal((await phoneOf(deps)).aiCallMode, "missed_calls_only");
  });
});

describe("phone setup: status comes from facts", () => {
  it("forwarding: a customer's word moves it to 'awaiting test call', only a call verifies", async () => {
    const { deps } = harness();
    await submit(deps, org(), forwarding);
    const early = await confirmForwarding(deps, org(), "owner");
    assert.ok(!early.ok && early.code === "not_forwarding", "nothing to forward to yet");
    const activate = (activated: boolean) =>
      deps.profiles.setActivation("org_1", { phoneNumberE164: TC, activated }, "staff");
    await activate(false);
    const waiting = await loadPhoneSetupView(deps, org(), EDIT);
    assert.equal(waiting.stage, "awaiting_configuration");
    assert.equal(waiting.instructions?.ready, false);
    assert.ok(waiting.instructions?.steps.every((s) => s.activate === null), "no code before the line answers");
    await activate(true);
    const stage = async () => (await loadPhoneSetupView(deps, org(), EDIT)).stage;
    assert.equal(await stage(), "carrier_action_required");
    assert.deepEqual(await confirmForwarding(deps, org(), "owner"), { ok: true });
    assert.equal(await stage(), "awaiting_test_call");

    const profile = (await deps.profiles.getProfile("org_1"))!;
    const phone = parsePhoneSettings(profile.settings.phoneSettings);
    const verifiedAt = "2026-12-28T16:00:00.000Z";
    await deps.profiles.saveSettings(
      "org_1",
      {
        ...profile.settings,
        phoneSettings: {
          ...phone,
          routingVerification: {
            verifiedAt,
            mode: "missed_calls_only",
            method: "carrier_forwarding",
            path: "forwarded_by_carrier",
          },
        },
      },
      "test call",
    );
    const view = await loadPhoneSetupView(deps, org(), EDIT);
    assert.equal(view.stage, "active");
    assert.equal(view.lastVerifiedAt, verifiedAt);
  });

  it("dedicated: assigned, routed, then verification required; never active by itself", async () => {
    const { deps } = harness("webhook");
    const o = org();
    await submit(deps, o, dedicated);
    const stage = async () => (await loadPhoneSetupView(deps, o, EDIT)).stage;
    assert.deepEqual(await assignExistingNumber(deps, o, { numberE164: TC, actor: "staff" }), { ok: true });
    assert.equal(await stage(), "routing_configured");
    await deps.profiles.setActivation(o.id, { phoneNumberE164: TC, activated: true }, "staff");
    assert.equal(await stage(), "verification_required");
  });

  it("a number whose calls go elsewhere is only 'assigned'", async () => {
    const { deps } = harness("elsewhere");
    await submit(deps, org(), dedicated);
    await assignExistingNumber(deps, org(), { numberE164: TC, actor: "staff" });
    const view = await loadPhoneSetupView(deps, org(), EDIT);
    assert.equal(view.stage, "number_assigned");
    assert.deepEqual(await checkRouting(deps, org(), "staff"), { ok: true });
  });
});

describe("phone setup: numbers", () => {
  afterEach(() => mock.restoreAll());

  function provider(purchase: () => Promise<Response>) {
    const calls = { search: 0, purchase: 0, release: 0 };
    mock.method(globalThis, "fetch", async (url: unknown, init?: RequestInit) => {
      if (String(url).includes("AvailablePhoneNumbers")) {
        calls.search += 1;
        return Response.json({ available_phone_numbers: [{ phone_number: TC, friendly_name: TC }] });
      }
      if (init?.method === "DELETE") {
        calls.release += 1;
        return new Response(null, { status: 204 });
      }
      calls.purchase += 1;
      return purchase();
    });
    return calls;
  }
  const bought = async () => Response.json({ sid: "PN_test", phone_number: TC });

  it("choosing, saving and refreshing never contact the provider", async () => {
    const calls = provider(bought);
    const { deps } = harness();
    await submit(deps, org(), dedicated);
    await loadPhoneSetupView(deps, org(), EDIT);
    await loadPhoneSetupView(deps, org(), EDIT);
    assert.deepEqual(calls, { search: 0, purchase: 0, release: 0 });
  });

  it("a double click buys one number, and it cannot be bought again", async () => {
    const calls = provider(bought);
    const { deps, linked } = harness();
    await submit(deps, org(), dedicated);
    const results = await Promise.all([
      provisionNumber(deps, org(), { actor: "a" }),
      provisionNumber(deps, org(), { actor: "b" }),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(calls.purchase, 1);
    assert.deepEqual(linked, ["org_org_1"]);
    const third = await provisionNumber(deps, org(), { actor: "a" });
    assert.ok(!third.ok && third.code === "already_assigned");
    await assert.rejects(
      purchaseNumberOnce(deps, { ...org(), phoneE164: CELL }, { actor: "ops" }),
      (e) => e instanceof NumberProvisioningError && e.status === 409,
      "the ops route shares the lock",
    );
    assert.equal(calls.purchase, 1);
  });

  it("an unclear answer blocks every further purchase until a person has checked", async () => {
    const calls = provider(async () => {
      throw new TypeError("socket closed");
    });
    const { deps } = harness();
    await submit(deps, org(), dedicated);
    await assert.rejects(provisionNumber(deps, org(), { actor: "a" }));
    const view = await loadPhoneSetupView(deps, org(), EDIT);
    assert.equal(view.provisionState, "uncertain");
    assert.ok(view.outstanding.includes("review_purchase"));
    const again = await provisionNumber(deps, org(), { actor: "a" });
    assert.ok(!again.ok && again.code === "purchase_locked");
    assert.equal(calls.purchase, 1);
    assert.deepEqual(await releasePurchaseLock(deps, org(), "a"), { ok: true });
    assert.equal((await deps.setups.get("org_1")).provisionState, "idle");
  });

  it("a purchase that never reported back becomes 'uncertain' instead of hanging", async () => {
    const { deps, advance } = harness();
    await submit(deps, org(), dedicated);
    await deps.setups.claimPurchase("org_1", "a", deps.now().toISOString());
    const early = await releasePurchaseLock(deps, org(), "a");
    assert.ok(!early.ok, "a running purchase cannot be unlocked");
    advance(6 * 60 * 1000);
    assert.equal((await loadPhoneSetupView(deps, org(), EDIT)).provisionState, "uncertain");
  });

  it("no provider configured: nothing is bought and the lock is free again", async () => {
    const { deps } = harness();
    deps.env = { NODE_ENV: "test" } as unknown as NodeJS.ProcessEnv;
    await submit(deps, org(), dedicated);
    const result = await provisionNumber(deps, org(), { actor: "a" });
    assert.ok(!result.ok && result.code === "provider_not_configured");
    assert.equal((await deps.setups.get("org_1")).provisionState, "idle");
  });

  it("a number held by another business is refused, live or not", async () => {
    const { deps } = harness();
    await live(deps, org("professional", { id: "org_2" }), {}, OTHER_TC);
    await deps.profiles.setActivation("org_3", { phoneNumberE164: TC, activated: false }, "seed");
    for (const numberE164 of [OTHER_TC, TC]) {
      assert.equal(await heldByAnother(deps, org(), numberE164), true);
      const result = await assignExistingNumber(deps, org("professional", { phoneE164: CELL }), {
        numberE164,
        actor: "staff",
      });
      assert.ok(!result.ok && result.code === "number_in_use");
    }
    assert.equal((await deps.profiles.getProfile("org_2"))?.phoneNumberE164, OTHER_TC);
  });

  it("the number of a live line is never replaced, and a customer's own number is never assigned", async () => {
    const { deps } = harness();
    await submit(deps, org(), forwarding);
    const own = await assignExistingNumber(deps, org(), { numberE164: SHOP, actor: "staff" });
    assert.ok(!own.ok && own.code === "customer_own_number");
    await live(deps, org(), {});
    const replaced = await assignExistingNumber(deps, org(), { numberE164: OTHER_TC, actor: "s" });
    assert.ok(!replaced.ok && replaced.code === "line_is_live");
  });
});

describe("carrier instructions", () => {
  const steps = (carrier: (typeof CARRIERS)[number], mode: "ai_answers_all" | "missed_calls_only") =>
    forwardingInstructions({ carrier, device: "iphone", mode, tradecatchNumberE164: TC });

  it("every carrier with codes names the official page they come from", () => {
    for (const id of CARRIERS) {
      const guide = CARRIER_GUIDES[id];
      if (guide.kind === "contact") assert.equal(guide.codes, undefined, id);
      else assert.match(guide.source ?? "", /^https:\/\//, id);
      if (guide.kind !== "codes") assert.equal(guide.codes, undefined, id);
    }
  });

  it("uses each carrier's own codes, never one carrier's for another", () => {
    assert.deepEqual(steps("rogers", "ai_answers_all").steps, [
      { case: "all", activate: "*21*4382010188#", cancel: "##21#", status: "*#21#" },
    ]);
    assert.equal(steps("telus", "missed_calls_only").steps[0]!.cancel, "#61#");
    assert.equal(steps("telus", "ai_answers_all").steps[0]!.activate, null);
    assert.ok(steps("telus", "ai_answers_all").notes.includes("all_calls_ask_carrier"));
    for (const id of ["bell", "virgin_plus", "videotron", "fizz", "voip", "other"] as const) {
      assert.ok(steps(id, "missed_calls_only").steps.every((s) => !s.activate && !s.cancel), id);
    }
  });

  it("shows no mobile code for a landline, an office system or before a number exists", () => {
    const at = (device: "landline" | "business_system" | "voip" | "android", number: string | null) =>
      forwardingInstructions({ carrier: "rogers", device, mode: "ai_answers_all", tradecatchNumberE164: number });
    for (const device of ["landline", "business_system", "voip"] as const) {
      assert.deepEqual(at(device, TC).steps, []);
      assert.equal(at(device, TC).kind, "contact");
    }
    assert.equal(at("android", null).steps[0]!.activate, null);
  });
});

describe(
  "phone setup SQL (065_phone_setups on PGlite)",
  { skip: !pgliteAvailable() && "PGlite is not installed" },
  () => {
    let db: PgliteDb;
    let store: PhoneSetupStore;
    const at = "2026-12-28T15:00:00.000Z";
    before(async () => {
      db = await createPglite();
      await db.exec(`CREATE TABLE tc_organizations (id TEXT PRIMARY KEY);`);
      const sql = readFileSync("src/product/phone-setup/schema.sql", "utf8");
      await db.exec(sql);
      await db.exec(sql); // safe to run again
      store = createPostgresPhoneSetupStore(poolOf(db));
    });
    beforeEach(async () => {
      await db.exec(`TRUNCATE tc_organizations CASCADE; INSERT INTO tc_organizations VALUES ('org_1');`);
    });
    after(() => db?.close());

    it("keeps drafts, submits, applies and restores like the memory store", async () => {
      const save = (expectedVersion: number, submitNow: boolean) =>
        store.saveRequest({
          organizationId: "org_1",
          expectedVersion,
          request: dedicated,
          submit: submitNow,
          actor: "o",
          at,
        });
      assert.equal((await store.get("org_1")).version, 0);
      assert.ok((await save(0, false)).ok);
      assert.equal((await save(0, false)).ok, false, "a second first save is a conflict");
      const submitted = await save(1, true);
      assert.ok(submitted.ok && submitted.record.requestStatus === "submitted");
      assert.equal((await save(1, true)).ok, false);
      const applied = await store.markApplied({
        organizationId: "org_1",
        version: 2,
        applied: dedicated,
        previousPhone: { aiCallMode: "ai_answers_all" },
        actor: "s",
        at,
      });
      assert.equal(applied.requestStatus, "applied");
      assert.deepEqual(applied.previousPhone, { aiCallMode: "ai_answers_all" });
      assert.deepEqual((await store.get("org_1")).request, dedicated);
      assert.equal((await store.markRestored("org_1", "s", at)).previousPhone, null);
      assert.equal((await store.confirmForwarding("org_1", "o", at)).forwardingConfirmedAt, at);
    });

    it("the purchase lock is granted once", async () => {
      const claims = await Promise.all([1, 2, 3].map((n) => store.claimPurchase("org_1", `a${n}`, at)));
      assert.deepEqual(claims.filter(Boolean).length, 1);
      await store.settlePurchase("org_1", "uncertain", "a", at);
      assert.equal(await store.claimPurchase("org_1", "a", at), false);
      await store.settlePurchase("org_1", "idle", "a", at);
      assert.equal(await store.claimPurchase("org_1", "a", at), true);
    });

    it("is deleted with its business", async () => {
      await store.claimPurchase("org_1", "a", at);
      await db.exec(`DELETE FROM tc_organizations`);
      assert.equal((await store.get("org_1")).version, 0);
    });
  },
);
