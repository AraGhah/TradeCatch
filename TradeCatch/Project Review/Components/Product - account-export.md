# Product - account-export

Contains account-data export behavior.

**Source:** 4 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 1 import(s). Example: `src/product/account-export/sources.ts:2` → `src/product/crm/runtime.ts`.
- [[Product - growth]] — 1 import(s). Example: `src/product/account-export/sources.ts:4` → `src/product/growth/runtime.ts`.
- [[Product - missed-call]] — 1 import(s). Example: `src/product/account-export/sources.ts:6` → `src/product/missed-call/runtime.ts`.
- [[Product - receptionist]] — 1 import(s). Example: `src/product/account-export/sources.ts:7` → `src/product/receptionist/runtime.ts`.
- [[Product - saas]] — 1 import(s). Example: `src/product/account-export/sources.ts:1` → `src/product/saas/types.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/account-export/sources.ts:3` → `src/product/scheduling/runtime.ts`.
- [[Product - starter]] — 1 import(s). Example: `src/product/account-export/sources.ts:5` → `src/product/starter/runtime.ts`.
- [[Product - support]] — 1 import(s). Example: `src/product/account-export/sources.ts:8` → `src/product/support/runtime.ts`.

## Incoming connections

- [[API - businesses]] — 2 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
