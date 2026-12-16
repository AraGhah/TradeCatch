# Product - demo

Supports demo businesses and sample flows.

**Source:** 3 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 2 import(s). Example: `src/product/demo/business-service.ts:374` → `src/product/crm/runtime.ts`.
- [[Product - growth]] — 1 import(s). Example: `src/product/demo/business-service.ts:2` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 4 import(s). Example: `src/product/demo/business-service.ts:3` → `src/product/missed-call/fixtures.ts`.
- [[Product - receptionist]] — 1 import(s). Example: `src/product/demo/business-service.ts:6` → `src/product/receptionist/custom-voice/runtime.ts`.
- [[Product - saas]] — 7 import(s). Example: `src/product/demo/business-service.ts:7` → `src/product/saas/ids.ts`.
- [[Product - scheduling]] — 2 import(s). Example: `src/product/demo/business-service.ts:267` → `src/product/scheduling/runtime.ts`.
- [[Product - starter]] — 1 import(s). Example: `src/product/demo/business-service.ts:11` → `src/product/starter/index.ts`.
- [[Shared libraries]] — 2 import(s). Example: `src/product/demo/business-service.ts:5` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 4 import(s).
- [[API - businesses]] — 1 import(s).
- [[API - ops]] — 1 import(s).
- [[Product - saas]] — 4 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
