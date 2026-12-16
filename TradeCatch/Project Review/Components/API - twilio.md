# API - twilio

API route handlers for twilio: receive requests and call project services.

**Source:** 5 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 3 import(s). Example: `src/app/api/twilio/voice/status/route.ts:145` → `src/product/crm/bridge.ts`.
- [[Product - missed-call]] — 11 import(s). Example: `src/app/api/twilio/voice/inbound/route.ts:2` → `src/product/missed-call/runtime.ts`.
- [[Product - notifications]] — 1 import(s). Example: `src/app/api/twilio/sms/status/route.ts:83` → `src/product/notifications/runtime.ts`.
- [[Product - receptionist]] — 5 import(s). Example: `src/app/api/twilio/voice/receptionist/[step]/route.ts:6` → `src/product/receptionist/diagnostics.ts`.
- [[Product - reliability]] — 1 import(s). Example: `src/app/api/twilio/voice/receptionist/[step]/route.ts:188` → `src/product/reliability/hooks.ts`.
- [[Product - saas]] — 6 import(s). Example: `src/app/api/twilio/voice/inbound/route.ts:8` → `src/product/saas/runtime.ts`.
- [[Product - sms-automation]] — 1 import(s). Example: `src/app/api/twilio/sms/status/route.ts:69` → `src/product/sms-automation/runtime.ts`.
- [[Product - sms-receptionist]] — 1 import(s). Example: `src/app/api/twilio/sms/inbound/route.ts:11` → `src/product/sms-receptionist/inbox-runtime.ts`.
- [[Product - starter]] — 1 import(s). Example: `src/app/api/twilio/sms/status/route.ts:47` → `src/product/starter/runtime.ts`.
- [[Product - telephony]] — 5 import(s). Example: `src/app/api/twilio/voice/receptionist/[step]/route.ts:18` → `src/product/telephony/conversation-relay.ts`.
- [[Shared libraries]] — 5 import(s). Example: `src/app/api/twilio/voice/receptionist/[step]/route.ts:2` → `src/lib/request-body.ts`.

## Incoming connections

- [[API - webhooks]] — 3 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
