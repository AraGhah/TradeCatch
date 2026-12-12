# API - automations

API route handlers for automations: receive requests and call project services.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - sms-automation]] — 1 import(s). Example: `src/app/api/automations/tick/route.ts:3` → `src/product/sms-automation/runtime.ts`.
- [[Shared libraries]] — 1 import(s). Example: `src/app/api/automations/tick/route.ts:2` → `src/lib/ops-auth.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
