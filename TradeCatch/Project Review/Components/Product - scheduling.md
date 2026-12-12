# Product - scheduling

Manages appointment availability, reservations and related scheduling behavior.

**Source:** 24 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 1 import(s). Example: `src/product/scheduling/runtime.ts:6` → `src/product/crm/runtime.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/product/scheduling/runtime.ts:8` → `src/product/notifications/hooks.ts`.
- [[Product - reliability]] — 1 import(s). Example: `src/product/scheduling/service.ts:1017` → `src/product/reliability/hooks.ts`.
- [[Product - saas]] — 9 import(s). Example: `src/product/scheduling/access.ts:1` → `src/product/saas/entitlements.ts`.
- [[Product - security]] — 1 import(s). Example: `src/product/scheduling/access.ts:4` → `src/product/security/permissions.ts`.
- [[Product - sms-automation]] — 2 import(s). Example: `src/product/scheduling/runtime.ts:10` → `src/product/sms-automation/runtime.ts`.
- [[Shared libraries]] — 9 import(s). Example: `src/product/scheduling/availability.ts:1` → `src/lib/config.ts`.

## Incoming connections

- [[API - app]] — 4 import(s).
- [[API - businesses]] — 48 import(s).
- [[API - calendar]] — 6 import(s).
- [[API - scheduling]] — 1 import(s).
- [[API - webhooks]] — 1 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - admin-console]] — 1 import(s).
- [[Product - agent-tools]] — 2 import(s).
- [[Product - demo]] — 2 import(s).
- [[Product - gmail]] — 1 import(s).
- [[Product - notifications]] — 1 import(s).
- [[Product - qa]] — 2 import(s).
- [[Product - receptionist]] — 6 import(s).
- [[Product - saas]] — 2 import(s).
- [[Product - security]] — 1 import(s).
- [[Product - sms-receptionist]] — 1 import(s).
- [[Product - support]] — 1 import(s).
- [[UI components]] — 1 import(s).
- [[Web pages]] — 7 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
