# API - voice

API route handlers for voice: receive requests and call project services.

**Source:** 2 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - receptionist]] — 4 import(s). Example: `src/app/api/voice/socket/route.ts:9` → `src/product/receptionist/runtime.ts`.
- [[Product - telephony]] — 4 import(s). Example: `src/app/api/voice/socket/route.ts:5` → `src/product/telephony/conversation-relay.ts`.
- [[Shared libraries]] — 5 import(s). Example: `src/app/api/voice/socket/route.ts:1` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
