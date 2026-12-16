# API - monitoring

API route handlers for monitoring: receive requests and call project services.

**Source:** 3 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - reliability]] — 4 import(s). Example: `src/app/api/monitoring/ingest/route.ts:5` → `src/product/reliability/runtime.ts`.
- [[Shared libraries]] — 8 import(s). Example: `src/app/api/monitoring/ingest/route.ts:3` → `src/lib/postgres-pool.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
