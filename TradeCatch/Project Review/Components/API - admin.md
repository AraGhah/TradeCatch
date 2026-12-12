# API - admin

API route handlers for admin: receive requests and call project services.

**Source:** 49 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - admin]] — 11 import(s). Example: `src/app/api/admin/announcements/route.ts:5` → `src/product/admin/announcements.ts`.
- [[Product - admin-console]] — 20 import(s). Example: `src/app/api/admin/businesses/route.ts:8` → `src/product/admin-console/audit.ts`.
- [[Product - demo]] — 4 import(s). Example: `src/app/api/admin/demo-businesses/route.ts:4` → `src/product/demo/business-service.ts`.
- [[Product - installations]] — 2 import(s). Example: `src/app/api/admin/installations/route.ts:6` → `src/product/installations/model.ts`.
- [[Product - launch]] — 5 import(s). Example: `src/app/api/admin/launch-readiness/route.ts:3` → `src/product/launch/runtime.ts`.
- [[Product - notifications]] — 3 import(s). Example: `src/app/api/admin/announcements/route.ts:7` → `src/product/notifications/runtime.ts`.
- [[Product - qa]] — 1 import(s). Example: `src/app/api/admin/qa/route.ts:4` → `src/product/qa/runtime.ts`.
- [[Product - referrals]] — 5 import(s). Example: `src/app/api/admin/referrals/route.ts:7` → `src/product/referrals/code.ts`.
- [[Product - reliability]] — 22 import(s). Example: `src/app/api/admin/deployments/route.ts:3` → `src/product/reliability/runtime.ts`.
- [[Product - saas]] — 15 import(s). Example: `src/app/api/admin/account-recovery/route.ts:3` → `src/product/saas/auth/account-recovery.ts`.
- [[Product - sales-crm]] — 1 import(s). Example: `src/app/api/admin/sales-leads/route.ts:4` → `src/product/sales-crm/service.ts`.
- [[Product - security]] — 10 import(s). Example: `src/app/api/admin/announcements/route.ts:8` → `src/product/security/hooks.ts`.
- [[Product - support]] — 5 import(s). Example: `src/app/api/admin/support/tickets/route.ts:3` → `src/product/support/runtime.ts`.
- [[Product - website-services]] — 7 import(s). Example: `src/app/api/admin/overview/route.ts:8` → `src/product/website-services/runtime.ts`.
- [[Shared libraries]] — 83 import(s). Example: `src/app/api/admin/account-recovery/route.ts:2` → `src/lib/admin-auth.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
