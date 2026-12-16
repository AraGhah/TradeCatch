# Product - support

Contains support workflows.

**Source:** 10 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - notifications]] — 1 import(s). Example: `src/product/support/runtime.ts:21` → `src/product/notifications/hooks.ts`.
- [[Product - reliability]] — 1 import(s). Example: `src/product/support/diagnostics.ts:81` → `src/product/reliability/runtime.ts`.
- [[Product - saas]] — 5 import(s). Example: `src/product/support/access.ts:1` → `src/product/saas/types.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/support/diagnostics.ts:61` → `src/product/scheduling/runtime.ts`.
- [[Product - security]] — 1 import(s). Example: `src/product/support/service.ts:2` → `src/product/security/permissions.ts`.
- [[Product - sms-automation]] — 1 import(s). Example: `src/product/support/diagnostics.ts:71` → `src/product/sms-automation/runtime.ts`.
- [[Shared libraries]] — 4 import(s). Example: `src/product/support/help.ts:1` → `src/lib/launch-flags.ts`.

## Incoming connections

- [[API - admin]] — 5 import(s).
- [[API - businesses]] — 17 import(s).
- [[API - help]] — 2 import(s).
- [[Product - account-export]] — 1 import(s).
- [[UI components]] — 3 import(s).
- [[Web pages]] — 6 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
