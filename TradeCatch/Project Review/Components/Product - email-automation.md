# Product - email-automation

Contains email automation and follow-up logic.

**Source:** 9 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - growth]] — 1 import(s). Example: `src/product/email-automation/runtime.ts:71` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 1 import(s). Example: `src/product/email-automation/services.ts:2` → `src/product/missed-call/types.ts`.
- [[Product - saas]] — 2 import(s). Example: `src/product/email-automation/runtime.ts:5` → `src/product/saas/tenant.ts`.
- [[Product - starter]] — 1 import(s). Example: `src/product/email-automation/runtime.ts:70` → `src/product/starter/org-context.ts`.
- [[Shared libraries]] — 6 import(s). Example: `src/product/email-automation/postgres-store.ts:2` → `src/lib/id.ts`.

## Incoming connections

- [[API - app]] — 2 import(s).
- [[API - email]] — 2 import(s).
- [[API - growth]] — 1 import(s).
- [[API - website-leads]] — 1 import(s).
- [[UI components]] — 1 import(s).
- [[Web pages]] — 1 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
