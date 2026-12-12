# API - health

API route handlers for health: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 2 import(s). Example: `src/app/api/health/route.ts:17` → `src/product/missed-call/client-config.ts`.
- [[Product - receptionist]] — 1 import(s). Example: `src/app/api/health/route.ts:23` → `src/product/receptionist/runtime.ts`.
- [[Shared libraries]] — 5 import(s). Example: `src/app/api/health/route.ts:2` → `src/lib/config.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
