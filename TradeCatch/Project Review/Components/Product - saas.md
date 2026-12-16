# Product - saas

Manages customer organizations, users, sessions, plans, entitlements and workspace access.

**Source:** 43 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 1 import(s). Example: `src/product/saas/dashboard-load.ts:149` → `src/product/crm/runtime.ts`.
- [[Product - demo]] — 4 import(s). Example: `src/product/saas/org-mapping.ts:1` → `src/product/demo/types.ts`.
- [[Product - growth]] — 2 import(s). Example: `src/product/saas/dashboard-load.ts:264` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 3 import(s). Example: `src/product/saas/analytics.ts:1` → `src/product/missed-call/types.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/product/saas/dashboard-load.ts:315` → `src/product/notifications/runtime.ts`.
- [[Product - receptionist]] — 2 import(s). Example: `src/product/saas/dashboard-load.ts:1` → `src/product/receptionist/call-history.ts`.
- [[Product - referrals]] — 3 import(s). Example: `src/product/saas/stripe-billing.ts:5` → `src/product/referrals/billing-hooks.ts`.
- [[Product - scheduling]] — 2 import(s). Example: `src/product/saas/dashboard-load.ts:216` → `src/product/scheduling/runtime.ts`.
- [[Product - security]] — 5 import(s). Example: `src/product/saas/tenant.ts:94` → `src/product/security/runtime.ts`.
- [[Shared libraries]] — 24 import(s). Example: `src/product/saas/billing-summary.ts:7` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 15 import(s).
- [[API - app]] — 46 import(s).
- [[API - auth]] — 35 import(s).
- [[API - billing]] — 7 import(s).
- [[API - businesses]] — 18 import(s).
- [[API - email]] — 1 import(s).
- [[API - growth]] — 1 import(s).
- [[API - missed-call]] — 7 import(s).
- [[API - receptionist]] — 2 import(s).
- [[API - twilio]] — 6 import(s).
- [[API - webhooks]] — 2 import(s).
- [[API - website-leads]] — 3 import(s).
- [[API - website-requests]] — 1 import(s).
- [[Other source]] — 2 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - admin]] — 5 import(s).
- [[Product - admin-console]] — 9 import(s).
- [[Product - agent-tools]] — 3 import(s).
- [[Product - crm]] — 3 import(s).
- [[Product - demo]] — 7 import(s).
- [[Product - email-automation]] — 2 import(s).
- [[Product - gmail]] — 1 import(s).
- [[Product - growth]] — 1 import(s).
- [[Product - missed-call]] — 1 import(s).
- [[Product - notifications]] — 4 import(s).
- [[Product - qa]] — 1 import(s).
- [[Product - receptionist]] — 16 import(s).
- [[Product - referrals]] — 8 import(s).
- [[Product - scheduling]] — 9 import(s).
- [[Product - security]] — 6 import(s).
- [[Product - sms-automation]] — 3 import(s).
- [[Product - sms-receptionist]] — 5 import(s).
- [[Product - starter]] — 4 import(s).
- [[Product - support]] — 5 import(s).
- [[Product - telephony]] — 2 import(s).
- [[Product - website-services]] — 1 import(s).
- [[Shared libraries]] — 10 import(s).
- [[UI components]] — 7 import(s).
- [[Web pages]] — 89 import(s).
- [[Worker]] — 1 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
