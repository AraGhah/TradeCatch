# Web pages

Next.js pages render the public site, customer workspace, and admin interface.

**Source:** 115 TypeScript or JavaScript files in `C:/dev/tradecatch`.

## Outgoing connections

Each link means at least one file in this component imports or re-exports a file in the linked component. It does not necessarily mean every request follows that connection.

- [[Localization]] — 20 import(s). Example: `src/app/sitemap.ts:2` → `src/i18n/routing.ts`.
- [[Other source]] — 1 import(s). Example: `src/app/[locale]/layout.tsx:25` → `src/fonts/index.ts`.
- [[Product - admin]] — 4 import(s). Example: `src/app/[locale]/admin/page.tsx:7` → `src/product/admin/platform-snapshot.ts`.
- [[Product - crm]] — 6 import(s). Example: `src/app/[locale]/app/conversations/page.tsx:4` → `src/product/crm/runtime.ts`.
- [[Product - email-automation]] — 1 import(s). Example: `src/app/[locale]/app/email/page.tsx:4` → `src/product/email-automation/runtime.ts`.
- [[Product - gmail]] — 6 import(s). Example: `src/app/[locale]/app/mail/page.tsx:4` → `src/product/gmail/runtime.ts`.
- [[Product - growth]] — 6 import(s). Example: `src/app/[locale]/app/onboarding/page.tsx:3` → `src/product/growth/index.ts`.
- [[Product - missed-call]] — 6 import(s). Example: `src/app/[locale]/app/calls/page.tsx:2` → `src/product/missed-call/runtime.ts`.
- [[Product - privacy]] — 2 import(s). Example: `src/app/[locale]/app/layout.tsx:11` → `src/product/privacy/runtime.ts`.
- [[Product - receptionist]] — 21 import(s). Example: `src/app/[locale]/app/calls/page.tsx:3` → `src/product/receptionist/call-feed.ts`.
- [[Product - referrals]] — 8 import(s). Example: `src/app/[locale]/referral/page.tsx:14` → `src/product/referrals/code.ts`.
- [[Product - saas]] — 89 import(s). Example: `src/app/[locale]/admin/layout.tsx:9` → `src/product/saas/platform-admin.ts`.
- [[Product - scheduling]] — 7 import(s). Example: `src/app/[locale]/app/automations/page.tsx:5` → `src/product/scheduling/slots.ts`.
- [[Product - security]] — 4 import(s). Example: `src/app/[locale]/admin/layout.tsx:11` → `src/product/security/runtime.ts`.
- [[Product - sms-automation]] — 12 import(s). Example: `src/app/[locale]/app/automations/page.tsx:7` → `src/product/sms-automation/runtime.ts`.
- [[Product - starter]] — 5 import(s). Example: `src/app/[locale]/app/inbox/page.tsx:4` → `src/product/starter/runtime.ts`.
- [[Product - support]] — 6 import(s). Example: `src/app/[locale]/help/[id]/page.tsx:5` → `src/product/support/help.ts`.
- [[Product - telephony]] — 7 import(s). Example: `src/app/[locale]/app/test-center/live-phone/page.tsx:8` → `src/product/telephony/live-test-instructions.ts`.
- [[Product - website-services]] — 2 import(s). Example: `src/app/[locale]/app/website-services/page.tsx:6` → `src/product/website-services/model.ts`.
- [[Shared libraries]] — 43 import(s). Example: `src/app/robots.ts:2` → `src/lib/environment.ts`.
- [[UI components]] — 211 import(s). Example: `src/app/[locale]/error.tsx:5` → `src/components/CTAButton.tsx`.

## Incoming connections

No cross-component source imports were detected by this scan.

## Explore further

See [[TradeCatch - Start here]] for the overview and reading guide. The full evidence is in [[TradeCatch - Import evidence]].
