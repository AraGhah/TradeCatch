# API - email

API route handlers for email: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - email-automation]] — 2 import(s). Example: `src/app/api/email/unsubscribe/route.ts:2` → `src/product/email-automation/runtime.ts`.
- [[Product - saas]] — 1 import(s). Example: `src/app/api/email/unsubscribe/route.ts:4` → `src/product/saas/tenant.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
