# API - website-leads

API route handlers for website-leads: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - email-automation]] — 1 import(s). Example: `src/app/api/website-leads/route.ts:164` → `src/product/email-automation/runtime.ts`.
- [[Product - saas]] — 3 import(s). Example: `src/app/api/website-leads/route.ts:4` → `src/product/saas/ids.ts`.
- [[Product - starter]] — 3 import(s). Example: `src/app/api/website-leads/route.ts:10` → `src/product/starter/runtime.ts`.
- [[Shared libraries]] — 4 import(s). Example: `src/app/api/website-leads/route.ts:2` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
