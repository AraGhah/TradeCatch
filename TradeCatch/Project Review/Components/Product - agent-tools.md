# Product - agent-tools

Contains tools used by agent-related functionality.

**Source:** 12 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - crm]] — 2 import(s). Example: `src/product/agent-tools/tools.ts:14` → `src/product/crm/runtime.ts`.
- [[Product - growth]] — 1 import(s). Example: `src/product/agent-tools/agents/owner-briefing.ts:19` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 8 import(s). Example: `src/product/agent-tools/tools.ts:11` → `src/product/missed-call/messaging.ts`.
- [[Product - notifications]] — 3 import(s). Example: `src/product/agent-tools/tools.ts:15` → `src/product/notifications/runtime.ts`.
- [[Product - saas]] — 3 import(s). Example: `src/product/agent-tools/agents/owner-briefing.ts:17` → `src/product/saas/dashboard-load.ts`.
- [[Product - scheduling]] — 2 import(s). Example: `src/product/agent-tools/tools.ts:17` → `src/product/scheduling/runtime.ts`.
- [[Shared libraries]] — 6 import(s). Example: `src/product/agent-tools/postgres-store.ts:1` → `src/lib/id.ts`.
- [[UI components]] — 1 import(s). Example: `src/product/agent-tools/agents/owner-briefing.ts:11` → `src/components/app/dashboard/format.ts`.

## Incoming connections

- [[API - growth]] — 2 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
