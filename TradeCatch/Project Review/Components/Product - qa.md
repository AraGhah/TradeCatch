# Product - qa

Supports project quality-assurance workflows.

**Source:** 4 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - reliability]] — 2 import(s). Example: `src/product/qa/catalog.ts:15` → `src/product/reliability/service.ts`.
- [[Product - saas]] — 1 import(s). Example: `src/product/qa/catalog.ts:2` → `src/product/saas/entitlements.ts`.
- [[Product - scheduling]] — 2 import(s). Example: `src/product/qa/catalog.ts:3` → `src/product/scheduling/store.ts`.
- [[Product - security]] — 4 import(s). Example: `src/product/qa/catalog.ts:11` → `src/product/security/store.ts`.
- [[Product - sms-automation]] — 2 import(s). Example: `src/product/qa/catalog.ts:9` → `src/product/sms-automation/store.ts`.
- [[Shared libraries]] — 2 import(s). Example: `src/product/qa/runtime.ts:1` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 1 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
