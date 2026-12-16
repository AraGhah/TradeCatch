# Shared libraries

Common utilities for requests, authentication, persistence, scheduling, and integrations.

**Source:** 67 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Localization]] — 2 import(s). Example: `src/lib/seo.ts:2` → `src/i18n/pathname.ts`.
- [[Product - referrals]] — 3 import(s). Example: `src/lib/referral-capture.ts:9` → `src/product/referrals/code.ts`.
- [[Product - saas]] — 10 import(s). Example: `src/lib/admin-auth.ts:11` → `src/product/saas/auth/admin-jwt.ts`.
- [[Product - sales-crm]] — 1 import(s). Example: `src/lib/book-audit-notifications.ts:5` → `src/product/sales-crm/service.ts`.
- [[Product - security]] — 2 import(s). Example: `src/lib/admin-auth.ts:77` → `src/product/security/hooks.ts`.
- [[Product - website-services]] — 2 import(s). Example: `src/lib/email.ts:7` → `src/product/website-services/model.ts`.

## Incoming connections

- [[API - admin]] — 83 import(s).
- [[API - app]] — 33 import(s).
- [[API - auth]] — 33 import(s).
- [[API - automations]] — 1 import(s).
- [[API - billing]] — 9 import(s).
- [[API - book-audit]] — 13 import(s).
- [[API - businesses]] — 56 import(s).
- [[API - calendar]] — 1 import(s).
- [[API - client-error]] — 5 import(s).
- [[API - gmail]] — 1 import(s).
- [[API - growth]] — 9 import(s).
- [[API - health]] — 5 import(s).
- [[API - installations]] — 2 import(s).
- [[API - missed-call]] — 19 import(s).
- [[API - monitoring]] — 8 import(s).
- [[API - notifications]] — 2 import(s).
- [[API - ops]] — 3 import(s).
- [[API - receptionist]] — 18 import(s).
- [[API - referrals]] — 8 import(s).
- [[API - scheduling]] — 1 import(s).
- [[API - starter]] — 1 import(s).
- [[API - twilio]] — 5 import(s).
- [[API - voice]] — 5 import(s).
- [[API - webhooks]] — 4 import(s).
- [[API - website-leads]] — 4 import(s).
- [[API - website-requests]] — 7 import(s).
- [[Other source]] — 5 import(s).
- [[Product - admin]] — 2 import(s).
- [[Product - admin-console]] — 4 import(s).
- [[Product - agent-tools]] — 6 import(s).
- [[Product - crm]] — 7 import(s).
- [[Product - demo]] — 2 import(s).
- [[Product - email-automation]] — 6 import(s).
- [[Product - gmail]] — 9 import(s).
- [[Product - growth]] — 5 import(s).
- [[Product - installations]] — 3 import(s).
- [[Product - launch]] — 5 import(s).
- [[Product - missed-call]] — 10 import(s).
- [[Product - notifications]] — 8 import(s).
- [[Product - privacy]] — 1 import(s).
- [[Product - qa]] — 2 import(s).
- [[Product - receptionist]] — 29 import(s).
- [[Product - referrals]] — 2 import(s).
- [[Product - reliability]] — 17 import(s).
- [[Product - saas]] — 24 import(s).
- [[Product - sales-crm]] — 2 import(s).
- [[Product - scheduling]] — 9 import(s).
- [[Product - security]] — 2 import(s).
- [[Product - sms-automation]] — 7 import(s).
- [[Product - sms-receptionist]] — 5 import(s).
- [[Product - starter]] — 6 import(s).
- [[Product - support]] — 4 import(s).
- [[Product - telephony]] — 5 import(s).
- [[Product - website-services]] — 10 import(s).
- [[UI components]] — 212 import(s).
- [[Web pages]] — 43 import(s).
- [[Worker]] — 4 import(s).

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
