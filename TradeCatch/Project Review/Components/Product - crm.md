# Product - crm

Holds CRM contacts, activity and service logic.

**Source:** 11 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 4 import(s). Example: `src/product/crm/bridge.ts:6` → `src/product/missed-call/types.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/product/crm/bridge.ts:83` → `src/product/notifications/hooks.ts`.
- [[Product - receptionist]] — 1 import(s). Example: `src/product/crm/bridge.ts:7` → `src/product/receptionist/types.ts`.
- [[Product - saas]] — 3 import(s). Example: `src/product/crm/bridge.ts:22` → `src/product/saas/runtime.ts`.
- [[Product - starter]] — 1 import(s). Example: `src/product/crm/reactivation-service.ts:100` → `src/product/starter/org-context.ts`.
- [[Shared libraries]] — 7 import(s). Example: `src/product/crm/memory-store.ts:1` → `src/lib/id.ts`.

## Incoming connections

- [[API - app]] — 3 import(s).
- [[API - businesses]] — 12 import(s).
- [[API - growth]] — 1 import(s).
- [[API - twilio]] — 3 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - admin-console]] — 1 import(s).
- [[Product - agent-tools]] — 2 import(s).
- [[Product - demo]] — 2 import(s).
- [[Product - receptionist]] — 3 import(s).
- [[Product - saas]] — 1 import(s).
- [[Product - scheduling]] — 1 import(s).
- [[Product - sms-automation]] — 4 import(s).
- [[Product - sms-receptionist]] — 3 import(s).
- [[Product - starter]] — 1 import(s).
- [[UI components]] — 3 import(s).
- [[Web pages]] — 6 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
