# Product - sms-receptionist

Contains SMS receptionist behavior.

**Source:** 6 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 3 import(s). Example: `src/product/sms-receptionist/inbound.ts:5` → `src/product/crm/runtime.ts`.
- [[Product - missed-call]] — 8 import(s). Example: `src/product/sms-receptionist/inbound.ts:1` → `src/product/missed-call/runtime.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/product/sms-receptionist/inbound.ts:147` → `src/product/notifications/hooks.ts`.
- [[Product - receptionist]] — 12 import(s). Example: `src/product/sms-receptionist/reply.ts:11` → `src/product/receptionist/booking.ts`.
- [[Product - saas]] — 5 import(s). Example: `src/product/sms-receptionist/inbound.ts:3` → `src/product/saas/runtime.ts`.
- [[Product - scheduling]] — 1 import(s). Example: `src/product/sms-receptionist/runtime.ts:125` → `src/product/scheduling/runtime.ts`.
- [[Product - sms-automation]] — 3 import(s). Example: `src/product/sms-receptionist/inbound.ts:139` → `src/product/sms-automation/runtime.ts`.
- [[Product - starter]] — 3 import(s). Example: `src/product/sms-receptionist/inbound.ts:6` → `src/product/starter/runtime.ts`.
- [[Shared libraries]] — 5 import(s). Example: `src/product/sms-receptionist/inbox-runtime.ts:1` → `src/lib/config.ts`.

## Incoming connections

- [[API - missed-call]] — 1 import(s).
- [[API - twilio]] — 1 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
