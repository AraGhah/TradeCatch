import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
  changeSubscription,
  createStripeHttp,
  loadPlanPrices,
} from "../../src/product/admin-console/stripe-admin";
import { redactAuditDetail } from "../../src/product/security/permissions";
import {
  describeStripeKey,
  findStripeKey,
  logStripeKeyRefusal,
  stripePermissionFor,
  stripeSecretKey,
} from "../../src/product/saas/stripe-key";

const saved = { ...process.env };
beforeEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_TEST_SECRET_KEY;
});
afterEach(() => {
  mock.restoreAll();
  process.env = { ...saved };
});

describe("Stripe API key selection", () => {
  it("accepts secret and restricted keys in their own mode only", () => {
    for (const kind of ["sk", "rk"]) {
      process.env.STRIPE_SECRET_KEY = ` ${kind}_live_abc `;
      process.env.STRIPE_TEST_SECRET_KEY = `${kind}_test_abc`;
      assert.equal(stripeSecretKey(true), `${kind}_live_abc`);
      assert.equal(stripeSecretKey(false), `${kind}_test_abc`);
      process.env.STRIPE_SECRET_KEY = `${kind}_test_abc`;
      process.env.STRIPE_TEST_SECRET_KEY = `${kind}_live_abc`;
      assert.throws(() => stripeSecretKey(true));
      assert.throws(() => stripeSecretKey(false));
      // A test key may sit in the main variable; it still never serves live mode.
      delete process.env.STRIPE_TEST_SECRET_KEY;
      assert.equal(stripeSecretKey(false), `${kind}_test_abc`);
    }
  });

  it("refuses everything else without quoting it", () => {
    for (const bad of [
      "pk_live_LEAK", "whsec_LEAK", "rk_LEAK", "RK_live_LEAK", "xrk_live_LEAK",
      "rk_live_", "rk_live_LEAK\nX: 1", "rk_live_LEAK LEAK", "Bearer rk_live_LEAK",
    ]) {
      assert.equal(describeStripeKey(bad), null, bad);
      assert.equal(findStripeKey(true, { STRIPE_SECRET_KEY: bad }), null, bad);
      process.env.STRIPE_SECRET_KEY = bad;
      assert.throws(() => stripeSecretKey(true), (e: Error) => !e.message.includes("LEAK"));
    }
  });

  it("redacts restricted keys from audit details without touching ordinary words", () => {
    assert.equal(redactAuditDetail("key rk_live_LEAK used"), "key [secret] used");
    assert.equal(redactAuditDetail("network_error"), "network_error");
  });
});

describe("a key Stripe refuses", () => {
  const refuse = (status: number): typeof fetch => async () =>
    Response.json({ error: { message: "key rk_live_***LEAK on acct_LEAK" } }, { status });

  it("logs the reason and permission, never Stripe's message or an object id", () => {
    const log = mock.method(console, "error", () => {});
    logStripeKeyRefusal(403, "POST", "subscriptions/sub_LEAK");
    logStripeKeyRefusal(401, "GET", "customers/cus_LEAK");
    logStripeKeyRefusal(500, "GET", "customers/cus_LEAK");
    assert.equal(log.mock.callCount(), 2);
    const text = JSON.stringify(log.mock.calls.map((c) => c.arguments));
    assert.match(text, /missing_permission.*subscription_write.*invalid_key/);
    assert.doesNotMatch(text, /LEAK/);
    assert.equal(stripePermissionFor("GET", "subscriptions?limit=1"), "subscription_read");
    assert.equal(stripePermissionFor("POST", "invoiceitems"), "invoice_write");
    assert.equal(stripePermissionFor("GET", "payouts"), "unknown");
  });

  it("changes nothing in the admin console and says the key is the problem", async () => {
    const log = mock.method(console, "error", () => {});
    const subscription = {
      id: "sub_abcdef", status: "active", livemode: false, customer: "cus_a",
      cancel_at_period_end: false, items: { data: [{ id: "si_a", price: { id: "price_a" } }] },
    };
    // Refused on the read, then (a key without subscription_write) on the write.
    const readOnly: typeof fetch = async (input, init) =>
      init?.method === "POST" ? refuse(403)(input, init) : Response.json(subscription);
    for (const fetchImpl of [refuse(401), refuse(403), readOnly]) {
      let synchronized = false;
      const result = await changeSubscription(
        { subscriptionId: "sub_abcdef", action: "cancel_at_period_end", confirm: "cancel" },
        {
          http: createStripeHttp("rk_test_LEAK", fetchImpl),
          livemode: false,
          env: {},
          organizationForCustomer: async () => "org_a",
          synchronize: async () => { synchronized = true; return { synchronized: true }; },
          organizationPlan: async () => null,
        },
      );
      assert.deepEqual(result, { ok: false, error: "stripe_key_refused" });
      assert.equal(synchronized, false);
    }
    const prices = await loadPlanPrices(createStripeHttp("rk_test_LEAK", refuse(403)), false, {
      STRIPE_TEST_PRICE_ESSENTIAL: "price_a",
    });
    assert.match(prices[0]!.error ?? "", /may not read prices/);
    assert.doesNotMatch(JSON.stringify([prices, log.mock.calls.map((c) => c.arguments)]), /LEAK/);
  });
});
