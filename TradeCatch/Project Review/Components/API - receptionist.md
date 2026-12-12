# API - receptionist

API route handlers for receptionist: receive requests and call project services.

**Source:** 12 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 2 import(s). Example: `src/app/api/receptionist/tick/route.ts:5` → `src/product/missed-call/twilio.ts`.
- [[Product - receptionist]] — 21 import(s). Example: `src/app/api/receptionist/agent-config/route.ts:8` → `src/product/receptionist/agent-config.ts`.
- [[Product - saas]] — 2 import(s). Example: `src/app/api/receptionist/agent-config/route.ts:14` → `src/product/saas/runtime.ts`.
- [[Product - telephony]] — 1 import(s). Example: `src/app/api/receptionist/agent-config/route.ts:15` → `src/product/telephony/caller-policy.ts`.
- [[Shared libraries]] — 18 import(s). Example: `src/app/api/receptionist/agent-config/route.ts:2` → `src/lib/ops-auth.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
