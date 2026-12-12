# Product - security

Contains security and access-control capabilities.

**Source:** 10 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - saas]] — 6 import(s). Example: `src/product/security/access.ts:2` → `src/product/saas/tenant.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/security/service.ts:1` → `src/product/scheduling/crypto.ts`.
- [[Shared libraries]] — 2 import(s). Example: `src/product/security/runtime.ts:2` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 10 import(s).
- [[API - app]] — 22 import(s).
- [[API - auth]] — 2 import(s).
- [[API - billing]] — 3 import(s).
- [[API - businesses]] — 35 import(s).
- [[API - webhooks]] — 1 import(s).
- [[Product - admin]] — 1 import(s).
- [[Product - admin-console]] — 3 import(s).
- [[Product - notifications]] — 1 import(s).
- [[Product - privacy]] — 2 import(s).
- [[Product - qa]] — 4 import(s).
- [[Product - saas]] — 5 import(s).
- [[Product - scheduling]] — 1 import(s).
- [[Product - sms-automation]] — 1 import(s).
- [[Product - support]] — 1 import(s).
- [[Shared libraries]] — 2 import(s).
- [[UI components]] — 1 import(s).
- [[Web pages]] — 4 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
