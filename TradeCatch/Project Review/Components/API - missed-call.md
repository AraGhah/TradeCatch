# API - missed-call

API route handlers for missed-call: receive requests and call project services.

**Source:** 8 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 10 import(s). Example: `src/app/api/missed-call/leads/route.ts:8` → `src/product/missed-call/runtime.ts`.
- [[Product - privacy]] — 1 import(s). Example: `src/app/api/missed-call/retention/tick/route.ts:6` → `src/product/privacy/retention.ts`.
- [[Product - referrals]] — 2 import(s). Example: `src/app/api/missed-call/ops/provision-organization/route.ts:11` → `src/product/referrals/code.ts`.
- [[Product - saas]] — 7 import(s). Example: `src/app/api/missed-call/ops/link-organization/route.ts:11` → `src/product/saas/runtime.ts`.
- [[Product - sms-receptionist]] — 1 import(s). Example: `src/app/api/missed-call/escalations/tick/route.ts:7` → `src/product/sms-receptionist/inbox-runtime.ts`.
- [[Shared libraries]] — 19 import(s). Example: `src/app/api/missed-call/leads/route.ts:2` → `src/lib/ops-auth.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
