# Product - starter

Supports starter-plan lead capture and follow-up workflows.

**Source:** 8 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 1 import(s). Example: `src/product/starter/services.ts:188` → `src/product/crm/bridge.ts`.
- [[Product - growth]] — 2 import(s). Example: `src/product/starter/org-context.ts:6` → `src/product/growth/runtime.ts`.
- [[Product - missed-call]] — 5 import(s). Example: `src/product/starter/org-context.ts:1` → `src/product/missed-call/twilio.ts`.
- [[Product - saas]] — 4 import(s). Example: `src/product/starter/org-context.ts:3` → `src/product/saas/runtime.ts`.
- [[Product - sms-automation]] — 3 import(s). Example: `src/product/starter/services.ts:112` → `src/product/sms-automation/hooks.ts`.
- [[Shared libraries]] — 6 import(s). Example: `src/product/starter/postgres-store.ts:1` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - app]] — 7 import(s).
- [[API - growth]] — 3 import(s).
- [[API - starter]] — 2 import(s).
- [[API - twilio]] — 1 import(s).
- [[API - website-leads]] — 3 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - crm]] — 1 import(s).
- [[Product - demo]] — 1 import(s).
- [[Product - email-automation]] — 1 import(s).
- [[Product - growth]] — 2 import(s).
- [[Product - receptionist]] — 2 import(s).
- [[Product - sms-automation]] — 1 import(s).
- [[Product - sms-receptionist]] — 3 import(s).
- [[Web pages]] — 5 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
