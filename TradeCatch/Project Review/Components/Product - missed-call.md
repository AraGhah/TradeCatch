# Product - missed-call

Handles missed-call recovery: incoming call and SMS events, customer details, technician alerts, escalation and workflow state.

**Source:** 21 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - saas]] — 1 import(s). Example: `src/product/missed-call/twilio.ts:213` → `src/product/saas/usage-metering.ts`.
- [[Product - sms-automation]] — 1 import(s). Example: `src/product/missed-call/engine.ts:64` → `src/product/sms-automation/hooks.ts`.
- [[Shared libraries]] — 10 import(s). Example: `src/product/missed-call/client-config.ts:2` → `src/lib/environment.ts`.

## Incoming connections

- [[API - app]] — 8 import(s).
- [[API - businesses]] — 5 import(s).
- [[API - health]] — 2 import(s).
- [[API - missed-call]] — 10 import(s).
- [[API - receptionist]] — 2 import(s).
- [[API - twilio]] — 11 import(s).
- [[API - webhooks]] — 1 import(s).
- [[Product - account-export]] — 1 import(s).
- [[Product - admin]] — 1 import(s).
- [[Product - admin-console]] — 1 import(s).
- [[Product - agent-tools]] — 8 import(s).
- [[Product - crm]] — 4 import(s).
- [[Product - demo]] — 4 import(s).
- [[Product - email-automation]] — 1 import(s).
- [[Product - growth]] — 2 import(s).
- [[Product - notifications]] — 1 import(s).
- [[Product - receptionist]] — 34 import(s).
- [[Product - saas]] — 3 import(s).
- [[Product - sms-automation]] — 9 import(s).
- [[Product - sms-receptionist]] — 8 import(s).
- [[Product - starter]] — 5 import(s).
- [[Product - telephony]] — 6 import(s).
- [[Web pages]] — 6 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
