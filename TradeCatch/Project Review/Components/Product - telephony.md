# Product - telephony

Contains call routing, phone configuration, provider-facing voice behavior and relay-related code.

**Source:** 19 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - missed-call]] — 6 import(s). Example: `src/product/telephony/call-routing.ts:5` → `src/product/missed-call/call-handling.ts`.
- [[Product - receptionist]] — 35 import(s). Example: `src/product/telephony/ai-call-handling-service.ts:11` → `src/product/receptionist/types.ts`.
- [[Product - saas]] — 2 import(s). Example: `src/product/telephony/ai-call-handling-service.ts:10` → `src/product/saas/entitlements.ts`.
- [[Shared libraries]] — 5 import(s). Example: `src/product/telephony/call-events.ts:7` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - businesses]] — 12 import(s).
- [[API - receptionist]] — 1 import(s).
- [[API - twilio]] — 5 import(s).
- [[API - voice]] — 4 import(s).
- [[API - webhooks]] — 2 import(s).
- [[Product - receptionist]] — 7 import(s).
- [[UI components]] — 5 import(s).
- [[Web pages]] — 7 import(s).
- [[Worker]] — 1 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
