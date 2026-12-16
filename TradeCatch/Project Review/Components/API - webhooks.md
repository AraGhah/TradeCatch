# API - webhooks

API route handlers for webhooks: receive requests and call project services.

**Source:** 7 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[API - twilio]] — 3 import(s). Example: `src/app/api/webhooks/twilio/dial-result/route.ts:2` → `src/app/api/twilio/voice/receptionist/[step]/route.ts`.
- [[Product - admin-console]] — 1 import(s). Example: `src/app/api/webhooks/stripe/route.ts:3` → `src/product/admin-console/billing-db.ts`.
- [[Product - gmail]] — 4 import(s). Example: `src/app/api/webhooks/gmail/route.ts:3` → `src/product/gmail/push-auth.ts`.
- [[Product - missed-call]] — 1 import(s). Example: `src/app/api/webhooks/twilio/relay-ended/route.ts:3` → `src/product/missed-call/twilio-webhook-auth.ts`.
- [[Product - receptionist]] — 4 import(s). Example: `src/app/api/webhooks/twilio/relay-ended/route.ts:2` → `src/product/receptionist/diagnostics.ts`.
- [[Product - referrals]] — 1 import(s). Example: `src/app/api/webhooks/stripe/route.ts:14` → `src/product/referrals/billing-hooks.ts`.
- [[Product - reliability]] — 1 import(s). Example: `src/app/api/webhooks/stripe/route.ts:7` → `src/product/reliability/hooks.ts`.
- [[Product - saas]] — 2 import(s). Example: `src/app/api/webhooks/stripe/route.ts:9` → `src/product/saas/stripe-billing.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/app/api/webhooks/google-calendar/route.ts:4` → `src/product/scheduling/runtime.ts`.
- [[Product - security]] — 1 import(s). Example: `src/app/api/webhooks/stripe/route.ts:8` → `src/product/security/stripe-webhook.ts`.
- [[Product - telephony]] — 2 import(s). Example: `src/app/api/webhooks/twilio/relay-ended/route.ts:7` → `src/product/telephony/call-events.ts`.
- [[Shared libraries]] — 4 import(s). Example: `src/app/api/webhooks/gmail/route.ts:2` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
