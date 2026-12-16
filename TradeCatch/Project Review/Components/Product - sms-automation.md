# Product - sms-automation

Contains automated SMS follow-up logic.

**Source:** 12 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 4 import(s). Example: `src/product/sms-automation/postgres-store.ts:2` → `src/product/crm/phone.ts`.
- [[Product - missed-call]] — 9 import(s). Example: `src/product/sms-automation/hooks.ts:1` → `src/product/missed-call/recovery-switch.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/product/sms-automation/runtime.ts:195` → `src/product/notifications/hooks.ts`.
- [[Product - saas]] — 3 import(s). Example: `src/product/sms-automation/access.ts:1` → `src/product/saas/tenant.ts`.
- [[Product - security]] — 1 import(s). Example: `src/product/sms-automation/access.ts:2` → `src/product/security/permissions.ts`.
- [[Product - starter]] — 1 import(s). Example: `src/product/sms-automation/runtime.ts:10` → `src/product/starter/runtime.ts`.
- [[Shared libraries]] — 7 import(s). Example: `src/product/sms-automation/http.ts:2` → `src/lib/api-error.ts`.

## Incoming connections

- [[API - automations]] — 1 import(s).
- [[API - businesses]] — 32 import(s).
- [[API - twilio]] — 1 import(s).
- [[Product - missed-call]] — 1 import(s).
- [[Product - notifications]] — 2 import(s).
- [[Product - qa]] — 2 import(s).
- [[Product - receptionist]] — 2 import(s).
- [[Product - scheduling]] — 2 import(s).
- [[Product - sms-receptionist]] — 3 import(s).
- [[Product - starter]] — 3 import(s).
- [[Product - support]] — 1 import(s).
- [[UI components]] — 12 import(s).
- [[Web pages]] — 12 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
