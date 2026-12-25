/**
 * The one place that decides whether a string is a usable Stripe server key.
 *
 * Both key kinds are accepted: a secret key (`sk_`) and a restricted key
 * (`rk_`), which can do only what it was granted. The mode in the prefix must be
 * the mode asked for, so a test key can never serve live billing or the reverse.
 * Publishable keys, webhook secrets and anything malformed are refused.
 *
 * No message here ever contains a key, or any part of one.
 */
type EnvLike = Readonly<Record<string, string | undefined>>;

export type StripeKeyInfo = { kind: "secret" | "restricted"; livemode: boolean };

// Anchored and without whitespace: a key with a stray newline would otherwise be
// refused by fetch() with an error that quotes the whole Authorization header.
const KEY = /^(sk|rk)_(live|test)_[A-Za-z0-9_]+$/;

/** What kind of key this is, or null when it is not a Stripe server key. */
export function describeStripeKey(value: string | undefined): StripeKeyInfo | null {
  const match = KEY.exec(value?.trim() ?? "");
  if (!match) return null;
  return {
    kind: match[1] === "rk" ? "restricted" : "secret",
    livemode: match[2] === "live",
  };
}

/** The configured key for a mode, or null. A test key may sit in either variable. */
export function findStripeKey(
  livemode: boolean,
  env: EnvLike = process.env,
): string | null {
  const key = (
    livemode
      ? env.STRIPE_SECRET_KEY
      : env.STRIPE_TEST_SECRET_KEY || env.STRIPE_SECRET_KEY
  )?.trim();
  return key && describeStripeKey(key)?.livemode === livemode ? key : null;
}

export function stripeSecretKey(livemode: boolean): string {
  const key = findStripeKey(livemode);
  if (!key) throw new Error("Stripe API key is missing or has the wrong mode.");
  return key;
}

export type StripePermission = {
  /** Stripe's permission name without its _read / _write suffix. */
  name: string;
  /** The API path below /v1/ that the permission covers. */
  path: string;
  level: "read" | "write";
  usedFor: string;
};

/**
 * Everything the running application asks of Stripe, and nothing more. Write
 * includes read. Names come from https://docs.stripe.com/keys/permissions-reference.
 * Adding a Stripe call means adding its permission here and to the live key;
 * docs/integrations/stripe-billing.md explains each row.
 */
export const REQUIRED_STRIPE_PERMISSIONS: readonly StripePermission[] = [
  { name: "customer", path: "customers", level: "write", usedFor: "webhook sync; default card after the setup payment" },
  { name: "subscription", path: "subscriptions", level: "write", usedFor: "monthly subscription after setup; sync; administrator changes" },
  { name: "checkout_session", path: "checkout/sessions", level: "write", usedFor: "setup-fee checkout; referral payment check" },
  { name: "customer_portal", path: "billing_portal", level: "write", usedFor: "customer billing portal" },
  { name: "plan", path: "prices", level: "read", usedFor: "catalog price check before checkout; admin console" },
  { name: "product", path: "products", level: "read", usedFor: "product names in the admin console" },
  { name: "payment_intent", path: "payment_intents", level: "read", usedFor: "saved card after the setup payment; referral payment check" },
  { name: "charge", path: "charges", level: "read", usedFor: "refund and dispute state for referral rewards" },
  { name: "invoice", path: "invoices", level: "read", usedFor: "admin payments page" },
];

/** Needed only once OVERAGE_INVOICING=1. */
export const OVERAGE_STRIPE_PERMISSION: StripePermission = {
  name: "invoice",
  path: "invoiceitems",
  level: "write",
  usedFor: "overage invoice items",
};

/** Needed only by `npm run billing:audit`, never by the application. */
export const AUDIT_STRIPE_PERMISSION: StripePermission = {
  name: "webhook",
  path: "webhook_endpoints",
  level: "read",
  usedFor: "webhook endpoint check in the billing audit",
};

/** `subscription_write` for POST subscriptions/sub_123. Never echoes an object id. */
export function stripePermissionFor(method: "GET" | "POST", path: string): string {
  const match = [
    ...REQUIRED_STRIPE_PERMISSIONS,
    OVERAGE_STRIPE_PERMISSION,
    AUDIT_STRIPE_PERMISSION,
  ].find((p) => path === p.path || path.startsWith(`${p.path}/`) || path.startsWith(`${p.path}?`));
  return match ? `${match.name}_${method === "GET" ? "read" : "write"}` : "unknown";
}

/** Stripe answers 401 for a bad, expired or revoked key and 403 for a missing permission. */
export function stripeKeyRefusal(status: number): "invalid_key" | "missing_permission" | null {
  return status === 401 ? "invalid_key" : status === 403 ? "missing_permission" : null;
}

/**
 * Tells the operator why Stripe refused the key. The customer still gets the
 * generic error, and Stripe's own message is never logged: it can quote part of
 * the key and the account id.
 */
export function logStripeKeyRefusal(status: number, method: "GET" | "POST", path: string): void {
  const reason = stripeKeyRefusal(status);
  if (!reason) return;
  console.error("[stripe] Stripe refused the configured API key", {
    reason,
    status,
    ...(reason === "missing_permission" ? { permission: stripePermissionFor(method, path) } : {}),
  });
}
