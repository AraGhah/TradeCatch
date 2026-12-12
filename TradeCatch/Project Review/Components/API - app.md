# API - app

API route handlers for app: receive requests and call project services.

**Source:** 39 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 3 import(s). Example: `src/app/api/app/bookings/route.ts:6` → `src/product/crm/phone.ts`.
- [[Product - email-automation]] — 2 import(s). Example: `src/app/api/app/email-automation/route.ts:6` → `src/product/email-automation/services.ts`.
- [[Product - gmail]] — 24 import(s). Example: `src/app/api/app/gmail/callback/route.ts:3` → `src/product/gmail/errors.ts`.
- [[Product - growth]] — 10 import(s). Example: `src/app/api/app/analytics/route.ts:3` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 8 import(s). Example: `src/app/api/app/analytics/route.ts:4` → `src/product/missed-call/revenue-analytics.ts`.
- [[Product - receptionist]] — 11 import(s). Example: `src/app/api/app/receptionist/route.ts:6` → `src/product/receptionist/profile.ts`.
- [[Product - referrals]] — 3 import(s). Example: `src/app/api/app/referrals/link/route.ts:3` → `src/product/referrals/links.ts`.
- [[Product - saas]] — 46 import(s). Example: `src/app/api/app/analytics/route.ts:2` → `src/product/saas/tenant.ts`.
- [[Product - scheduling]] — 4 import(s). Example: `src/app/api/app/bookings/route.ts:7` → `src/product/scheduling/http.ts`.
- [[Product - security]] — 22 import(s). Example: `src/app/api/app/api-keys/route.ts:3` → `src/product/security/access.ts`.
- [[Product - starter]] — 7 import(s). Example: `src/app/api/app/api-keys/route.ts:8` → `src/product/starter/runtime.ts`.
- [[Product - website-services]] — 3 import(s). Example: `src/app/api/app/website-services/route.ts:11` → `src/product/website-services/model.ts`.
- [[Shared libraries]] — 33 import(s). Example: `src/app/api/app/api-keys/route.ts:1` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
