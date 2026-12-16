# API - installations

API route handlers for installations: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - installations]] — 2 import(s). Example: `src/app/api/installations/verify/route.ts:5` → `src/product/installations/model.ts`.
- [[Shared libraries]] — 2 import(s). Example: `src/app/api/installations/verify/route.ts:3` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
