# Product - admin

Provides administration domain behavior.

**Source:** 4 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - growth]] — 1 import(s). Example: `src/product/admin/platform-snapshot.ts:108` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 1 import(s). Example: `src/product/admin/platform-snapshot.ts:86` → `src/product/missed-call/runtime.ts`.
- [[Product - receptionist]] — 1 import(s). Example: `src/product/admin/platform-snapshot.ts:95` → `src/product/receptionist/runtime.ts`.
- [[Product - reliability]] — 1 import(s). Example: `src/product/admin/platform-snapshot.ts:127` → `src/product/reliability/runtime.ts`.
- [[Product - saas]] — 5 import(s). Example: `src/product/admin/account-actions.ts:1` → `src/product/saas/types.ts`.
- [[Product - security]] — 1 import(s). Example: `src/product/admin/platform-snapshot.ts:163` → `src/product/security/runtime.ts`.
- [[Shared libraries]] — 2 import(s). Example: `src/product/admin/platform-snapshot.ts:1` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 11 import(s).
- [[Web pages]] — 4 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
