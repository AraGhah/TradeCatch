# API - billing

API route handlers for billing: receive requests and call project services.

**Source:** 4 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - saas]] — 7 import(s). Example: `src/app/api/billing/checkout/route.ts:3` → `src/product/saas/tenant.ts`.
- [[Product - security]] — 3 import(s). Example: `src/app/api/billing/checkout/route.ts:10` → `src/product/security/hooks.ts`.
- [[Shared libraries]] — 9 import(s). Example: `src/app/api/billing/checkout/route.ts:1` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
