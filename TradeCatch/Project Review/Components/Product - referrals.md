# Product - referrals

Contains referral functionality.

**Source:** 10 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Localization]] — 1 import(s). Example: `src/product/referrals/links.ts:1` → `src/i18n/pathname.ts`.
- [[Product - saas]] — 8 import(s). Example: `src/product/referrals/billing-hooks.ts:12` → `src/product/saas/plan-catalog.ts`.
- [[Shared libraries]] — 2 import(s). Example: `src/product/referrals/postgres-store.ts:2` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 5 import(s).
- [[API - app]] — 3 import(s).
- [[API - missed-call]] — 2 import(s).
- [[API - webhooks]] — 1 import(s).
- [[Product - saas]] — 3 import(s).
- [[Shared libraries]] — 3 import(s).
- [[UI components]] — 1 import(s).
- [[Web pages]] — 8 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
