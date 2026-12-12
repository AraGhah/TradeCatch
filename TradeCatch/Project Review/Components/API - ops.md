# API - ops

API route handlers for ops: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - demo]] — 1 import(s). Example: `src/app/api/ops/demo/reset/route.ts:12` → `src/product/demo/reset-demo-data.ts`.
- [[Shared libraries]] — 3 import(s). Example: `src/app/api/ops/demo/reset/route.ts:1` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
