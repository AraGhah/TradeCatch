# API - growth

API route handlers for growth: receive requests and call project services.

**Source:** 8 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - agent-tools]] — 2 import(s). Example: `src/app/api/growth/live-demo/route.ts:10` → `src/product/agent-tools/agents/live-demo.ts`.
- [[Product - crm]] — 1 import(s). Example: `src/app/api/growth/reactivation/tick/route.ts:3` → `src/product/crm/reactivation-service.ts`.
- [[Product - email-automation]] — 1 import(s). Example: `src/app/api/growth/email/tick/route.ts:3` → `src/product/email-automation/runtime.ts`.
- [[Product - growth]] — 4 import(s). Example: `src/app/api/growth/reviews/tick/route.ts:3` → `src/product/growth/index.ts`.
- [[Product - saas]] — 1 import(s). Example: `src/app/api/growth/owner-briefing/tick/route.ts:4` → `src/product/saas/runtime.ts`.
- [[Product - starter]] — 3 import(s). Example: `src/app/api/growth/reviews/tick/route.ts:4` → `src/product/starter/org-context.ts`.
- [[Shared libraries]] — 9 import(s). Example: `src/app/api/growth/live-demo/route.ts:1` → `src/lib/request-body.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
