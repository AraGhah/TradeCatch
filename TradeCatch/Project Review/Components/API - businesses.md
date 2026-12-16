# API - businesses

API route handlers for businesses: receive requests and call project services.

**Source:** 74 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - account-export]] — 2 import(s). Example: `src/app/api/businesses/[id]/account/export/route.ts:7` → `src/product/account-export/archive.ts`.
- [[Product - crm]] — 12 import(s). Example: `src/app/api/businesses/[id]/appointments/route.ts:4` → `src/product/crm/phone.ts`.
- [[Product - demo]] — 1 import(s). Example: `src/app/api/businesses/[id]/route.ts:6` → `src/product/demo/business-service.ts`.
- [[Product - launch]] — 1 import(s). Example: `src/app/api/businesses/[id]/feedback/route.ts:5` → `src/product/launch/runtime.ts`.
- [[Product - missed-call]] — 5 import(s). Example: `src/app/api/businesses/[id]/_shared.ts:3` → `src/product/missed-call/runtime.ts`.
- [[Product - notifications]] — 29 import(s). Example: `src/app/api/businesses/[id]/escalation-rules/route.ts:4` → `src/product/notifications/access.ts`.
- [[Product - privacy]] — 2 import(s). Example: `src/app/api/businesses/[id]/privacy/route.ts:7` → `src/product/privacy/runtime.ts`.
- [[Product - receptionist]] — 46 import(s). Example: `src/app/api/businesses/[id]/ai-call-handling/route.ts:4` → `src/product/receptionist/plan-limits.ts`.
- [[Product - reliability]] — 1 import(s). Example: `src/app/api/businesses/[id]/fallback-settings/route.ts:6` → `src/product/reliability/runtime.ts`.
- [[Product - saas]] — 18 import(s). Example: `src/app/api/businesses/[id]/route.ts:7` → `src/product/saas/runtime.ts`.
- [[Product - scheduling]] — 48 import(s). Example: `src/app/api/businesses/[id]/route.ts:9` → `src/product/scheduling/http.ts`.
- [[Product - security]] — 35 import(s). Example: `src/app/api/businesses/[id]/route.ts:3` → `src/product/security/permissions.ts`.
- [[Product - sms-automation]] — 32 import(s). Example: `src/app/api/businesses/[id]/automation-history/route.ts:2` → `src/product/sms-automation/access.ts`.
- [[Product - support]] — 17 import(s). Example: `src/app/api/businesses/[id]/diagnostics/route.ts:5` → `src/product/support/errors.ts`.
- [[Product - telephony]] — 12 import(s). Example: `src/app/api/businesses/[id]/ai-call-handling/route.ts:13` → `src/product/telephony/ai-call-handling-service.ts`.
- [[Shared libraries]] — 56 import(s). Example: `src/app/api/businesses/[id]/route.ts:1` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
