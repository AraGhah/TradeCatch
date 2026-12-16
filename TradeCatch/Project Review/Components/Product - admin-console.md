# Product - admin-console

Contains administrative console logic.

**Source:** 8 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 1 import(s). Example: `src/product/admin-console/businesses.ts:3` → `src/product/crm/phone.ts`.
- [[Product - gmail]] — 1 import(s). Example: `src/product/admin-console/businesses.ts:238` → `src/product/gmail/runtime.ts`.
- [[Product - missed-call]] — 1 import(s). Example: `src/product/admin-console/businesses.ts:209` → `src/product/missed-call/runtime.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/product/admin-console/businesses.ts:4` → `src/product/notifications/daily-summary.ts`.
- [[Product - receptionist]] — 1 import(s). Example: `src/product/admin-console/businesses.ts:216` → `src/product/receptionist/runtime.ts`.
- [[Product - reliability]] — 4 import(s). Example: `src/product/admin-console/health.ts:1` → `src/product/reliability/service.ts`.
- [[Product - saas]] — 9 import(s). Example: `src/product/admin-console/billing-views.ts:1` → `src/product/saas/store.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/admin-console/businesses.ts:226` → `src/product/scheduling/runtime.ts`.
- [[Product - security]] — 3 import(s). Example: `src/product/admin-console/audit.ts:2` → `src/product/security/audit-changes.ts`.
- [[Shared libraries]] — 4 import(s). Example: `src/product/admin-console/audit.ts:1` → `src/lib/admin-rbac.ts`.

## Incoming connections

- [[API - admin]] — 20 import(s).
- [[API - webhooks]] — 1 import(s).
- [[UI components]] — 8 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
