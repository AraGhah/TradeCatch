# Worker

Cloudflare Worker entry point: forwards web requests and invokes scheduled work.

**Source:** 1 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Product - installations]] — 1 import(s). Example: `worker.ts:23` → `src/product/installations/gate.ts`.
- [[Product - reliability]] — 3 import(s). Example: `worker.ts:12` → `src/product/reliability/job-health.ts`.
- [[Product - saas]] — 1 import(s). Example: `worker.ts:18` → `src/product/saas/auth/login-preview.ts`.
- [[Product - telephony]] — 1 import(s). Example: `worker.ts:19` → `src/product/telephony/relay-session.ts`.
- [[Shared libraries]] — 4 import(s). Example: `worker.ts:5` → `src/lib/cors.ts`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
