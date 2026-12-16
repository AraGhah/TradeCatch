# Product - reliability

Collects operational health and reliability information.

**Source:** 21 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - receptionist]] — 1 import(s). Example: `src/product/reliability/probes.ts:2` → `src/product/receptionist/llm.ts`.
- [[Shared libraries]] — 17 import(s). Example: `src/product/reliability/collectors.ts:2` → `src/lib/postgres-pool.ts`.

## Incoming connections

- [[API - admin]] — 22 import(s).
- [[API - businesses]] — 1 import(s).
- [[API - monitoring]] — 4 import(s).
- [[API - twilio]] — 1 import(s).
- [[API - webhooks]] — 1 import(s).
- [[Product - admin]] — 1 import(s).
- [[Product - admin-console]] — 4 import(s).
- [[Product - qa]] — 2 import(s).
- [[Product - receptionist]] — 4 import(s).
- [[Product - scheduling]] — 1 import(s).
- [[Product - support]] — 1 import(s).
- [[UI components]] — 2 import(s).
- [[Worker]] — 3 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
