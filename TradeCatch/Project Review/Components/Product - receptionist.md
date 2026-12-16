# Product - receptionist

Handles receptionist conversations, caller qualification, call summaries and configured transfers or booking handoffs.

**Source:** 62 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 3 import(s). Example: `src/product/receptionist/agent-calls.ts:21` → `src/product/crm/phone.ts`.
- [[Product - growth]] — 2 import(s). Example: `src/product/receptionist/lead-sync.ts:14` → `src/product/growth/memory-store.ts`.
- [[Product - missed-call]] — 34 import(s). Example: `src/product/receptionist/agent-appointments.ts:25` → `src/product/missed-call/types.ts`.
- [[Product - notifications]] — 3 import(s). Example: `src/product/receptionist/agent-calls.ts:186` → `src/product/notifications/hooks.ts`.
- [[Product - privacy]] — 2 import(s). Example: `src/product/receptionist/profile-loader.ts:3` → `src/product/privacy/settings.ts`.
- [[Product - reliability]] — 4 import(s). Example: `src/product/receptionist/engine.ts:225` → `src/product/reliability/hooks.ts`.
- [[Product - saas]] — 16 import(s). Example: `src/product/receptionist/ai-receptionist-service.ts:7` → `src/product/saas/entitlements.ts`.
- [[Product - scheduling]] — 6 import(s). Example: `src/product/receptionist/agent-appointments.ts:23` → `src/product/scheduling/service.ts`.
- [[Product - sms-automation]] — 2 import(s). Example: `src/product/receptionist/booking.ts:9` → `src/product/sms-automation/window.ts`.
- [[Product - starter]] — 2 import(s). Example: `src/product/receptionist/lead-sync.ts:17` → `src/product/starter/types.ts`.
- [[Product - telephony]] — 7 import(s). Example: `src/product/receptionist/engine.ts:17` → `src/product/telephony/call-routing.ts`.
- [[Shared libraries]] — 29 import(s). Example: `src/product/receptionist/agent-api.ts:13` → `src/lib/ops-auth.ts`.

## Incoming connections

- [[API - app]] — 11 import(s).
- [[API - businesses]] — 46 import(s).
- [[API - health]] — 1 import(s).
- [[API - receptionist]] — 21 import(s).
- [[API - twilio]] — 5 import(s).
- [[API - voice]] — 4 import(s).
- [[API - webhooks]] — 4 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - admin]] — 1 import(s).
- [[Product - admin-console]] — 1 import(s).
- [[Product - crm]] — 1 import(s).
- [[Product - demo]] — 1 import(s).
- [[Product - reliability]] — 1 import(s).
- [[Product - saas]] — 2 import(s).
- [[Product - sms-receptionist]] — 12 import(s).
- [[Product - telephony]] — 35 import(s).
- [[UI components]] — 13 import(s).
- [[Web pages]] — 21 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
