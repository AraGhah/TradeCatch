# Stripe subscription synchronization

`POST /api/webhooks/stripe` verifies the raw-body signature and reconciles current
Stripe subscriptions into the Supabase PostgreSQL organization record. Backend
authorization loads that record on each request, so existing sessions immediately
receive the updated plan and account status.

## Configuration

Apply migration `021_stripe_billing` using `npm run db:schema`. The webhook requires
`DATABASE_URL` and either `SAAS_DURABLE_STORE=1` or `MISSED_CALL_DURABLE_STORE=1`.
It never uses the memory store.

For live billing configure these server secrets/variables:

- `STRIPE_SECRET_KEY`: the account's live API key, secret (`sk_live_`) or
  restricted (`rk_live_`). See [API keys and permissions](#api-keys-and-permissions).
- `STRIPE_WEBHOOK_SECRET`: the live endpoint's signing secret.
- `STRIPE_PRICE_ESSENTIAL` and `STRIPE_PRICE_PROFESSIONAL`: the monthly recurring
  Price IDs of the two plans on sale (see [Plans](#plans-names-prices-and-the-legacy-mapping)).
- `STRIPE_PRICE_INSTALL_ESSENTIAL` and `STRIPE_PRICE_INSTALL_PROFESSIONAL`: the
  one-time setup-fee Prices charged by the self-serve checkout.
- `STRIPE_PRICE_WEBSITE_SERVICE`: the optional one-time website add-on.
- `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_GROWTH`, `STRIPE_PRICE_RECEPTIONIST`:
  **retired** plans. Keep their Price IDs for as long as any subscription still
  uses them. Comma-separated values support several Prices per plan (the first
  is the one new checkouts use; later ones are retired Prices still mapped).
  A price must map to exactly one plan. Unknown or mixed-plan subscription items
  fail with HTTP 503 and do not change access.

Register a **snapshot** webhook endpoint at
`https://tradecatch.ca/api/webhooks/stripe`, with these events:

- `checkout.session.completed` — **required**. When a customer pays the setup
  fee, this event is what creates their deferred monthly subscription. Without it
  the customer pays once and is never billed monthly.
- `customer.subscription.created`, `customer.subscription.updated`,
  `customer.subscription.deleted`, `customer.subscription.paused`,
  `customer.subscription.resumed`
- `invoice.paid`, `invoice.payment_succeeded`, `invoice.payment_failed`,
  `invoice.payment_action_required`
- `charge.refunded`, `charge.dispute.created` — **referral program only**
  ([docs/product/referral-program.md](../product/referral-program.md)). They reject or flag the
  referral reward a payment earned and never change subscription or access
  state. Optional: a reward is also re-verified against Stripe at approval.

The server reads Stripe using API version `2025-02-24.acacia`. Event snapshots are
only routing hints; each delivery retrieves current customer/subscription state.
This also supports invoice events whose subscription reference moved between
Stripe API versions.

Before a customer's first subscription, set the Stripe **Customer** metadata
`organization_id` to the existing TradeCatch organization ID using your trusted
server integration or Stripe Dashboard. The first successful synchronization
persists a unique customer-to-organization binding. Emails, subscription amounts,
and metadata claiming a plan cannot grant permissions. Changing customer metadata
cannot reassign an existing binding. Each organization has one billing customer;
multiple subscriptions for that customer are reconciled together. An unrelated
customer with no mapping is acknowledged without modifying an account. Connect
events are unsupported and cannot modify platform organizations.

For testing, configure `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_WEBHOOK_SECRET`,
and the `STRIPE_TEST_PRICE_*` / `STRIPE_TEST_PRICE_INSTALL_*` variants of every
price above separately. A test key
in `STRIPE_SECRET_KEY` can serve as the test API key fallback, but cannot process
live events. Test signatures cannot authorize live events. Test subscriptions
may only change organizations whose `account_type` is `demo`. Never use test
billing to activate a production organization.

## API keys and permissions

Every Stripe call takes its key from `src/product/saas/stripe-key.ts`. It accepts
`sk_live_` / `rk_live_` for live and `sk_test_` / `rk_test_` for test. A key of the
other mode, a publishable key or anything malformed is refused before a request is
made. Prefer a restricted key in production: a leaked one can do far less.

Minimum permissions of the application's restricted key. Write includes read; leave
everything else at **None**. Names are from Stripe's
[permissions reference](https://docs.stripe.com/keys/permissions-reference).

| Permission               | Calls                                                                                      | Why                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `customer_write`         | `GET` and `POST customers/{id}`; expanded on subscriptions                                 | webhook sync; default card after the setup payment     |
| `subscription_write`     | `GET subscriptions`, `GET` and `POST subscriptions/{id}`, `POST subscriptions`             | monthly subscription, sync, administrator changes      |
| `checkout_session_write` | `POST checkout/sessions`, `GET checkout/sessions/{id}`                                     | setup-fee checkout; referral payment check             |
| `customer_portal_write`  | `POST billing_portal/sessions`                                                             | customer billing portal                                |
| `plan_read`              | `GET prices/{id}`, `GET prices` (health check)                                             | catalog price check before checkout; admin console     |
| `product_read`           | expanded on `GET prices/{id}`                                                              | product names in the admin console                     |
| `payment_intent_read`    | `GET payment_intents/{id}`; expanded on the checkout session                               | saved card; referral payment check                     |
| `charge_read`            | `latest_charge`, expanded on the checkout session                                          | refund and dispute state for referral rewards          |
| `invoice_read`           | `GET invoices`                                                                             | admin payments page                                    |

Only when needed:

- `invoice_write` instead of `invoice_read`, once `OVERAGE_INVOICING=1`
  (`POST invoiceitems`).
- `webhook_read`, for `npm run billing:audit` only. Give it to a separate audit key
  with the read level of every row above, not to the application.
- `product_write` and `plan_write`, for `scripts/stripe-setup-plan-prices.js` only.
  Use a temporary key and revoke it afterwards.

The application never creates a refund, so it needs no refund permission: refunds are
made in the Stripe Dashboard and only read here.

Stripe's reference does not list `GET` / `POST customers/{id}` and
`GET payment_intents/{id}` separately, and does not say what `expand` needs. Those
rows follow the resource's own permission. **Before the live switch, run the whole
flow with an `rk_test_` key holding exactly these permissions**: checkout, webhook,
portal, admin plan change, referral approval. A missing write permission shows only
when used, and the costly one is `subscription_write`: the customer has already paid
the setup fee when the webhook needs it (the webhook then answers 503 and Stripe
retries; nothing is lost if the permission is added before the retries stop).

When Stripe refuses the key, nothing is granted or changed: customers get the usual
generic error, the webhook answers 503, and the admin console says the key is invalid
or lacks a permission. The server logs `[stripe] Stripe refused the configured API
key` with `invalid_key` (401) or `missing_permission` (403) and the permission name.
Stripe's own message is not logged.

## Plans: names, prices and the legacy mapping

Two plans are on sale, each with the same one-time setup fee. All amounts are CAD.

| Customer-facing name | Internal id    | Monthly | Setup     | Env (monthly / setup)                                             |
| -------------------- | -------------- | ------- | --------- | ----------------------------------------------------------------- |
| Essential            | `essential`    | $249.99 | $1,999.99 | `STRIPE_PRICE_ESSENTIAL` / `STRIPE_PRICE_INSTALL_ESSENTIAL`       |
| Professional         | `professional` | $349.99 | $1,999.99 | `STRIPE_PRICE_PROFESSIONAL` / `STRIPE_PRICE_INSTALL_PROFESSIONAL` |

The single source for these amounts is `PLAN_PRICES` in `src/lib/plans.ts`; names
and the legacy mapping live in `src/lib/plan-names.ts`; features in
`src/product/saas/plan-catalog.ts` and entitlements in
`src/product/saas/entitlements.ts`. The website, the dashboard and the checkout
all read those, and the checkout refuses to create a Stripe Checkout Session when
a configured Price does not match them (`assertPriceMatchesCatalog`), so a wrong
Price fails closed instead of charging the wrong amount.

**Retired plan ids stay as they are.** Database rows, Stripe Price mappings and
entitlements keep using `starter`, `growth` and `receptionist`; renaming them
would risk billing and access. Only the label changes:

| Internal id    | Shown to the customer as | Price shown                                   |
| -------------- | ------------------------ | --------------------------------------------- |
| `starter`      | Essential                | none ("price stays as agreed when you signed up") |
| `growth`       | Professional             | none (same)                                   |
| `receptionist` | Professional             | none (same)                                   |

The label is label-only. A customer on a retired plan keeps exactly the features
that plan was sold with (the dashboard lists them from the real entitlements, not
from the public plan they are labelled with), so relabelling cannot grant or
remove anything. The catalog price is never shown for a retired plan, because
those customers pay what they signed up at. Whether a retired plan should instead
be moved onto the new plan and its entitlements is a business decision that
needs per-customer billing review.

### Changing a price

Stripe Prices are immutable. To change an amount, create a **new** Price and
point the variable at it; never edit or delete the old one.

1. `node scripts/stripe-setup-plan-prices.js --dry-run` (add `--live` for the live
   account). The script only adds: it creates a Price only when none with that
   exact amount exists on the product, and never touches existing Prices,
   customers or subscriptions. It finds products by the exact names "TradeCatch
   Essential" and "TradeCatch Professional". If the account already sells the
   plans under other names (the live account calls them "TradeCatch Essentials"
   and "TradeCatch AI Receptionist"), the dry run prints `would create product`:
   pass the existing products instead with
   `--product-essential prod_... --product-professional prod_...` (ids from the
   Stripe Dashboard product catalogue). Each id is checked to exist and be active.
2. Run it without `--dry-run` once the plan looks right, then set the printed
   `STRIPE_PRICE_*` values. If any subscription still uses the old Price, keep it
   in the same variable **after** the new one (`price_new,price_old`) so it keeps
   mapping to its plan; existing subscriptions keep the amount they signed up at.
3. Re-run the audit below.

### Auditing the configuration

```
npm run billing:audit -- --env-file <file>            # test mode
npm run billing:audit -- --env-file <file> --live     # live account, live key
```

Read-only: it only sends GET requests, prints Price ids, amounts, event names and
counts (never a key, secret, customer or subscription id), loads no env file
unless you name one, and exits non-zero when a check fails. It verifies each
configured Price against the catalog (amount, CAD, monthly vs one-time, active,
mode), that the key can read everything the application reads (write access cannot be
proven read-only, so for a restricted key it is listed for you to confirm), that every existing subscription's Price maps to a plan, that the webhook
endpoint carries every event the application acts on (including
`checkout.session.completed`), the portal's plan-change setting, and it flags
misspelt variable names such as `STRIPE_WEBHOOK_SEKRET`. Pass `--names A,B,C`
(for example the names from `wrangler secret list`) to spell-check Worker bindings.

## Access policy

| Current Stripe state                                    | Organization access                                   |
| ------------------------------------------------------- | ----------------------------------------------------- |
| `active` or `trialing`                                  | Active with the mapped plan                           |
| Active, cancellation scheduled at period end            | Retain plan/access until Stripe ends the subscription |
| `past_due`, `unpaid`, `incomplete`, or `paused`         | Suspended; product access removed, plan kept          |
| All subscriptions canceled/expired, or customer deleted | Churned; product access removed, plan kept            |
| Payment recovered and subscription becomes active       | Restore the mapped plan/access                        |

When one customer holds several subscriptions the most capable plan wins
(Receptionist, Professional, Growth, Essential, Starter), so cancelling an old
subscription cannot revoke access provided by its active replacement. An upgrade
or downgrade is therefore just Stripe moving the subscription to another Price:
the next event rewrites the recorded plan, and the dashboard follows.
Suspension starts immediately on `past_due`; Stripe remains responsible for
payment retries and customer billing communications. This webhook does not change
Stripe's retry settings or charge a customer.

## Delivery safety

Private, RLS-protected tables store customer bindings, subscription status, and
processed event IDs. An event receipt and its organization changes commit in the
same transaction. Database/API/configuration failures return HTTP 503, roll back
the receipt, and allow Stripe to retry. Historical `tc_webhook_receipts` are not
used for billing deduplication because the earlier handler acknowledged events
without updating subscriptions; old events can therefore be replayed for repair.

A customer lock serializes reconciliation before reading Stripe. Refreshing
current subscriptions handles late, reordered, and same-second events without
sorting by event timestamps. Duplicate committed event IDs return HTTP 200 with
`duplicate: true`. No event payload, key, card details, or customer email is logged.

Cloudflare sockets cannot be reused across requests. The billing, tenant, and
Growth database adapters retain a facade that opens query/transaction connections
inside the current Worker request and closes them after use. Ordinary Node servers
retain connection pooling. This prevents a successful first request from leaving
a socket that causes a later permission check or webhook to hang.

Replay an undelivered event through Stripe Workbench after correcting a missing
configuration or database issue. A previously synchronized event is deduplicated;
use a later event or a fresh Stripe subscription update to refresh its state.

References: [subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks),
[event ordering and retries](https://docs.stripe.com/webhooks), and
[Stripe test PaymentMethods](https://docs.stripe.com/testing).

## Overage invoicing (built, switched off)

Usage past a plan's written allowance is metered (`tc_usage_counters`) and, the
first time an allowance is passed in a month, a `pending` confirmation is opened
and the owner is emailed (`tc_usage_overage_confirmations`). A pending or declined
overage bills nothing. Allowances in `src/lib/plans.ts` are still marked
provisional.

`POST|GET /api/billing/overage-invoices/tick` (ops bearer, same as the other
ticks) turns last month's **owner-confirmed** overage into one pending Stripe
invoice item per business and metric, which Stripe rolls into the customer's next
subscription invoice. It is **not scheduled**: nothing calls it until someone does.

It does nothing unless every one of these is set:

| Variable                          | Meaning                                              |
| --------------------------------- | ---------------------------------------------------- |
| `OVERAGE_INVOICING`               | must be exactly `1`                                  |
| `OVERAGE_RATE_SMS_SEGMENT_CENTS`  | whole cents per SMS segment past the allowance (CAD) |
| `OVERAGE_RATE_VOICE_MINUTE_CENTS` | whole cents per call minute past the allowance (CAD) |

There are deliberately no default rates. With the flag off or a rate missing the
route answers `{ ok: true, enabled: false, reason }` without reading the database
or calling Stripe.

How it stays safe:

- **Only confirmed units.** Units come from `confirmedOverageUnits()`, which is 0
  for a pending, declined or never-opened overage. A confirmed or declined answer
  cannot be changed afterwards.
- **Closed months only.** The month before "now" is billed; the month still
  accruing never is.
- **Claim, then send.** A row in `tc_usage_overage_invoices` (primary key
  organization + metric + month) is inserted first with the units, rate and amount
  frozen. A month with a row is never recalculated, so usage that arrives after
  the month closed is not billed on top.
- **Idempotent Stripe call.** The invoice item is created with the idempotency
  key `overage:{organization}:{sms_segments|voice_minutes}:{YYYY-MM-01}`, so a
  retry after a crash or a timeout cannot create a second charge.
- **Stale claims go to a person.** A claim still `pending` after 20 hours (inside
  Stripe's 24-hour idempotency window) is marked `needs_review` instead of being
  retried blindly. Resolve it in Stripe, then update the row by hand.
- **No Stripe customer, no claim.** A business without a customer row is skipped
  and picked up on a later run once it has one.
- **Test and live stay separate.** The invoice item uses the key matching the
  customer's stored `livemode`.

Before enabling: the owner must approve the allowances, the per-unit rates and the
customer-facing overage terms; apply the schema (`npm run db:schema` creates the
table); then set the three variables and call the tick once for the month. Check
the pending items in Stripe before the next invoice finalizes.

Verified with a fake Stripe in `tests/unit/overage-invoicing.test.ts` and with the
real SQL (concurrent counters, single overage open, claims, retries, constraints)
in `tests/unit/usage-billing-postgres.test.ts`, which needs a disposable `*_staging`
database in `USAGE_BILLING_TEST_DATABASE_URL`. No real Stripe call has been made.

## TC-009 / TC-010 — Subscription checks and customer billing portal

TC-009 repeats the subscription-sync finding originally fixed as Problem 3.
The current webhook already covers creation, updates, cancellation, payment
failure and recovery. Its PostgreSQL suite is now mandatory in the quality job,
using a disposable PostgreSQL 16 service and fictional data. It no longer skips
that suite in GitHub Actions. Local validation ran 50 focused tests with zero
failures/skips against isolated PostgreSQL, covering billing, portal access and
login confirmation.

TC-010 replaces STRIPE_BILLING_PORTAL_URL with POST /api/billing/portal.
Owners/admins of the signed-in organization can create a fresh Stripe session.
The endpoint reads customer_id and livemode from tc_stripe_customers, never from
the browser, an email address, a URL parameter or organization metadata supplied
by the caller. Unlinked businesses receive HTTP 409; provider/storage/configuration
failures return a generic HTTP 503. No customer is automatically created.

The existing live/test API keys are reused. Demo organizations require test-mode
bindings, and production organizations require live-mode bindings. The portal
uses the Stripe account's default Billing Portal configuration in the matching
mode: enable the desired invoice, payment-method and subscription features in
Stripe's portal settings before customer use. A missing/default inactive portal
configuration fails visibly; it never falls back to a shared static URL.

The server fixes return_url to /billing (French /fr/facturation) on the configured
NEXT_PUBLIC_SITE_URL origin. Browser-supplied return URLs and customer/mode/org
overrides are rejected. JSON clients receive the validated Stripe session URL
and navigate there; ordinary form POSTs receive a 303 redirect. The only allowed
destination is an HTTPS billing.stripe.com portal session. Responses are private
and not cached. Session URLs/tokens and provider response bodies are not logged
or included in audit events.

The endpoint verifies a signed, unexpired, non-revoked session and current
membership. It requires the organization's own owner/admin role; platform-admin
status alone grants no billing override. It rejects cross-site cookie writes and
oversized/invalid bodies, limits requests to five per user/business per ten
minutes, and records billing_portal_created / billing_portal_failed audit events.

Billing recovery is available outside /app. Inactive owners/admins may complete
normal magic-link confirmation and reach the billing page; inactive members
cannot sign in. Billing access returns no product features for inactive accounts.
All normal tenant/feature helpers still reject inactive organizations, and only
the webhook can restore the plan/access after Stripe confirms an active state.
The page and button are available in English and French, with retryable errors.

Focused tests cover authorization, tenant isolation, forged/revoked/expired and
mismatched sessions, POST/303 behavior, CSRF, input bounds, mode separation, bad
provider responses, missing bindings, recovery restrictions and rate limits.
Browser coverage exercises missing-link/provider errors and a fake Stripe portal
redirect without contacting payment providers. Full CI remains the release gate.

No new database migration or Stripe package is required. The customer-binding
tables from migration 021_stripe_billing remain the system of record.

Portal API reference:
[Create a portal session](https://docs.stripe.com/api/customer_portal/sessions/create).

Optional server-only configuration selectors: STRIPE_BILLING_PORTAL_CONFIGURATION
(live) and STRIPE_TEST_BILLING_PORTAL_CONFIGURATION (test). Set a bpc_ ID to use
an API-created configuration instead of Stripe's dashboard default. Test-mode
sessions never fall back to the live configuration selector. A dedicated test
configuration was provisioned for verification; it enables invoice history,
payment-method updates and cancellation at period end. No live configuration
or live credential was created or changed.
