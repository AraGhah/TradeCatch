# API - website-requests

API route handlers for website-requests: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - saas]] — 1 import(s). Example: `src/app/api/website-requests/route.ts:12` → `src/product/saas/tenant.ts`.
- [[Product - website-services]] — 2 import(s). Example: `src/app/api/website-requests/route.ts:13` → `src/product/website-services/notify.ts`.
- [[Shared libraries]] — 7 import(s). Example: `src/app/api/website-requests/route.ts:2` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
