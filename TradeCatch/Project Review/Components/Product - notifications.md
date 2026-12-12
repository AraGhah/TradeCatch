# Product - notifications

Handles delivery of business notifications and summaries.

**Source:** 12 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 1 import(s). Example: `src/product/notifications/runtime.ts:8` → `src/product/missed-call/twilio.ts`.
- [[Product - saas]] — 4 import(s). Example: `src/product/notifications/access.ts:1` → `src/product/saas/tenant.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/notifications/daily-summary.ts:3` → `src/product/scheduling/slots.ts`.
- [[Product - security]] — 1 import(s). Example: `src/product/notifications/access.ts:2` → `src/product/security/permissions.ts`.
- [[Product - sms-automation]] — 2 import(s). Example: `src/product/notifications/daily-summary.ts:1` → `src/product/sms-automation/window.ts`.
- [[Shared libraries]] — 8 import(s). Example: `src/product/notifications/job-auth.ts:2` → `src/lib/ops-auth.ts`.

## Incoming connections

- [[API - admin]] — 3 import(s).
- [[API - businesses]] — 29 import(s).
- [[API - notifications]] — 4 import(s).
- [[API - twilio]] — 1 import(s).
- [[Product - admin-console]] — 1 import(s).
- [[Product - agent-tools]] — 3 import(s).
- [[Product - crm]] — 1 import(s).
- [[Product - gmail]] — 3 import(s).
- [[Product - receptionist]] — 3 import(s).
- [[Product - saas]] — 1 import(s).
- [[Product - scheduling]] — 1 import(s).
- [[Product - sms-automation]] — 1 import(s).
- [[Product - sms-receptionist]] — 1 import(s).
- [[Product - support]] — 1 import(s).
- [[UI components]] — 4 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
