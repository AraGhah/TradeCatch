#!/usr/bin/env node
/**
 * Creates (or verifies) the Stripe Prices for the two launch plans and the
 * optional website service:
 *
 *   Essential      $249.99 CAD / month   + $1,999.99 CAD one-time setup
 *   Professional   $349.99 CAD / month   + $1,999.99 CAD one-time setup
 *   Website service $699.99 CAD one-time (optional add-on, only charged when the
 *                  customer ticks it at checkout)
 *
 * It only ADDS. It never edits, archives or deletes an existing product, price,
 * customer or subscription, so legacy Starter / Growth / Receptionist products
 * and the subscriptions on them are untouched. Before creating anything it looks
 * for an existing active price with the same product, currency, amount and
 * recurrence, so running it twice creates no duplicates.
 *
 * This script is NEVER run automatically. The repository owner runs it by hand,
 * after reviewing the amounts, with their own Stripe secret key.
 *
 *   Dry run (reads Stripe, creates nothing, prints what it would do):
 *     STRIPE_TEST_SECRET_KEY=sk_test_... node scripts/stripe-setup-plan-prices.js --dry-run
 *   Test mode (default):
 *     STRIPE_TEST_SECRET_KEY=sk_test_... node scripts/stripe-setup-plan-prices.js
 *   Live mode (only after the dry run looks right):
 *     STRIPE_SECRET_KEY=sk_live_... node scripts/stripe-setup-plan-prices.js --live
 *
 * Products are found by exact name ("TradeCatch Essential", "TradeCatch
 * Professional"). If the account already sells these plans under different
 * product names, reuse those products instead of creating new ones:
 *     --product-essential prod_xxx --product-professional prod_yyy
 * Each id is checked to exist and be active; no product is created or edited.
 *
 * It prints the resulting Price IDs for the environment (STRIPE_PRICE_*,
 * STRIPE_PRICE_INSTALL_*, STRIPE_PRICE_WEBSITE_SERVICE, or the TEST_ variants).
 * It does not write to .env itself.
 */
const PLANS = {
  ESSENTIAL: { product: "TradeCatch Essential", installCents: 199999, monthlyCents: 24999 },
  PROFESSIONAL: { product: "TradeCatch Professional", installCents: 199999, monthlyCents: 34999 },
};
const WEBSITE = { product: "TradeCatch Website Service", oneTimeCents: 69999 };

async function stripe(key, method, path, body) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Stripe-Version": "2025-02-24.acacia",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body ? new URLSearchParams(body) : undefined,
  });
  const json = await response.json();
  if (!response.ok) {
    // Stripe's 401/403 messages can quote part of the key: never print them.
    const reason =
      response.status === 401
        ? "the API key is invalid, expired or revoked"
        : response.status === 403
          ? "the API key lacks a permission (this script needs product_write and plan_write)"
          : json.error?.message || json.error?.code || "unknown error";
    throw new Error(`Stripe ${method} ${path} failed (${response.status}): ${reason}`);
  }
  return json;
}

function argValue(name) {
  const at = process.argv.indexOf(name);
  if (at < 0) return undefined;
  const value = process.argv[at + 1];
  // A flag without its value must not silently fall back to creating a product.
  if (!value || value.startsWith("--")) throw new Error(`${name} needs a Stripe product id (prod_...).`);
  return value;
}

/** Reuses a product the owner named by id. Read-only: it only checks that it exists and is active. */
async function useExistingProduct(key, id, label) {
  if (!/^prod_[A-Za-z0-9]+$/.test(id || "")) {
    throw new Error(`${label}: "${id}" is not a Stripe product id (prod_...).`);
  }
  const product = await stripe(key, "GET", `products/${id}`);
  if (!product.active) throw new Error(`${label}: product ${id} is archived.`);
  console.info(`  using existing product: ${product.name} -> ${id}`);
  return id;
}

async function findOrCreateProduct(key, name, dryRun) {
  const existing = await stripe(
    key,
    "GET",
    `products/search?query=${encodeURIComponent(`name:'${name}' AND active:'true'`)}`,
  );
  if (existing.data?.length) {
    console.info(`  product exists: ${name} -> ${existing.data[0].id}`);
    return existing.data[0].id;
  }
  if (dryRun) {
    console.info(`  [dry run] would create product: ${name}`);
    return null;
  }
  const created = await stripe(key, "POST", "products", { name });
  console.info(`  created product: ${name} -> ${created.id}`);
  return created.id;
}

async function findOrCreatePrice(key, productId, params, label, dryRun) {
  if (productId) {
    const existing = await stripe(key, "GET", `prices?product=${productId}&active=true&limit=100`);
    const match = (existing.data || []).find((price) => {
      if (price.currency !== "cad" || price.unit_amount !== Number(params.unit_amount)) return false;
      const wantsRecurring = Boolean(params["recurring[interval]"]);
      return wantsRecurring ? price.recurring?.interval === "month" : !price.recurring;
    });
    if (match) {
      console.info(`  already exists: ${label} -> ${match.id}`);
      return match.id;
    }
  }
  if (dryRun || !productId) {
    console.info(`  [dry run] would create price: ${label} (${params.unit_amount} cents CAD)`);
    return null;
  }
  const created = await stripe(key, "POST", "prices", {
    product: productId,
    currency: "cad",
    ...params,
  });
  console.info(`  created: ${label} -> ${created.id}`);
  return created.id;
}

async function main() {
  const live = process.argv.includes("--live");
  const dryRun = process.argv.includes("--dry-run");
  const key = (live ? process.env.STRIPE_SECRET_KEY : process.env.STRIPE_TEST_SECRET_KEY)?.trim();
  if (!key || !(live ? /^(sk|rk)_live_\w+$/ : /^(sk|rk)_test_\w+$/).test(key)) {
    console.error(
      `Set ${live ? "STRIPE_SECRET_KEY (sk_live_... or rk_live_...)" : "STRIPE_TEST_SECRET_KEY (sk_test_... or rk_test_...)"} first.`,
    );
    process.exit(1);
  }
  console.info(
    `Mode: ${live ? "LIVE (creates real billable prices)" : "TEST"}${dryRun ? ", DRY RUN (creates nothing)" : ""}`,
  );
  const envPrefix = live ? "" : "TEST_";
  const results = {};
  const productOverride = {
    ESSENTIAL: argValue("--product-essential"),
    PROFESSIONAL: argValue("--product-professional"),
  };
  for (const [plan, cfg] of Object.entries(PLANS)) {
    console.info(`\n${cfg.product}`);
    const productId = productOverride[plan]
      ? await useExistingProduct(key, productOverride[plan], cfg.product)
      : await findOrCreateProduct(key, cfg.product, dryRun);
    results[`STRIPE_${envPrefix}PRICE_INSTALL_${plan}`] = await findOrCreatePrice(
      key,
      productId,
      { unit_amount: String(cfg.installCents), "metadata[kind]": "installation" },
      "setup (one-time)",
      dryRun,
    );
    results[`STRIPE_${envPrefix}PRICE_${plan}`] = await findOrCreatePrice(
      key,
      productId,
      {
        unit_amount: String(cfg.monthlyCents),
        "recurring[interval]": "month",
        "metadata[kind]": "subscription",
      },
      "monthly (recurring)",
      dryRun,
    );
  }
  console.info(`\n${WEBSITE.product}`);
  const websiteProduct = await findOrCreateProduct(key, WEBSITE.product, dryRun);
  results[`STRIPE_${envPrefix}PRICE_WEBSITE_SERVICE`] = await findOrCreatePrice(
    key,
    websiteProduct,
    { unit_amount: String(WEBSITE.oneTimeCents), "metadata[kind]": "website_service" },
    "website service (one-time)",
    dryRun,
  );

  console.info("\nEnvironment variables (.env / platform secrets):\n");
  for (const [name, value] of Object.entries(results)) {
    console.info(`${name}=${value ?? "(not created in a dry run)"}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
