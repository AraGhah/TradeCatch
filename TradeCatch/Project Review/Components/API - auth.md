# API - auth

API route handlers for auth: receive requests and call project services.

**Source:** 12 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - saas]] — 35 import(s). Example: `src/app/api/auth/account-recovery/route.ts:7` → `src/product/saas/auth/account-recovery.ts`.
- [[Product - security]] — 2 import(s). Example: `src/app/api/auth/admin-token/route.ts:10` → `src/product/security/runtime.ts`.
- [[Shared libraries]] — 33 import(s). Example: `src/app/api/auth/account-recovery/route.ts:3` → `src/lib/rate-limit.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
