# Product - growth

Contains growth-plan follow-up and customer-management services.

**Source:** 5 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 2 import(s). Example: `src/product/growth/index.ts:1` → `src/product/missed-call/twilio.ts`.
- [[Product - saas]] — 1 import(s). Example: `src/product/growth/memory-store.ts:1` → `src/product/saas/ids.ts`.
- [[Product - starter]] — 2 import(s). Example: `src/product/growth/memory-store.ts:2` → `src/product/starter/qualification.ts`.
- [[Shared libraries]] — 5 import(s). Example: `src/product/growth/postgres-store.ts:1` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - app]] — 10 import(s).
- [[API - growth]] — 4 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - admin]] — 1 import(s).
- [[Product - agent-tools]] — 1 import(s).
- [[Product - demo]] — 1 import(s).
- [[Product - email-automation]] — 1 import(s).
- [[Product - receptionist]] — 2 import(s).
- [[Product - saas]] — 2 import(s).
- [[Product - starter]] — 2 import(s).
- [[UI components]] — 1 import(s).
- [[Web pages]] — 6 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
