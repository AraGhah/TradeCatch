# Product - gmail

Handles connected Gmail inbox functionality.

**Source:** 13 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Localization]] — 1 import(s). Example: `src/product/gmail/http.ts:2` → `src/i18n/pathname.ts`.
- [[Product - notifications]] — 3 import(s). Example: `src/product/gmail/notifications.ts:2` → `src/product/notifications/types.ts`.
- [[Product - saas]] — 1 import(s). Example: `src/product/gmail/runtime.ts:9` → `src/product/saas/runtime.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/gmail/oauth.ts:2` → `src/product/scheduling/crypto.ts`.
- [[Shared libraries]] — 9 import(s). Example: `src/product/gmail/cron-auth.ts:1` → `src/lib/ops-auth.ts`.

## Incoming connections

- [[API - app]] — 24 import(s).
- [[API - gmail]] — 2 import(s).
- [[API - webhooks]] — 4 import(s).
- [[Product - admin-console]] — 1 import(s).
- [[UI components]] — 7 import(s).
- [[Web pages]] — 6 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
