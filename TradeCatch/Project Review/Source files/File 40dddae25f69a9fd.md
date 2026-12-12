# src/product/saas/tenant.ts

**Source:** `C:/dev/tradecatch/src/product/saas/tenant.ts`

**Component:** [[Product - saas]]

## Imports and re-exports

Arrows represent source-level dependencies. Type-only imports may disappear at runtime.

- [[File 9e11e9129c84fcd4|src/product/saas/auth/secret.ts]] — source line(s) 11
- [[File 681a2ae9bd5704bc|src/product/saas/auth/session-token.ts]] — source line(s) 12
- [[File 6e3b53e1af9c33ef|src/product/saas/billing-access.ts]] — source line(s) 2
- [[File d073844643441b13|src/product/saas/entitlements.ts]] — source line(s) 4
- [[File 8715ad82369d1b38|src/product/saas/platform-admin.ts]] — source line(s) 3
- [[File 8e32465ce0a419f1|src/product/saas/runtime.ts]] — source line(s) 10
- [[File 681469832081f49a|src/product/saas/types.ts]] — source line(s) 13
- [[File 4c2c2a1d35e54bd3|src/product/security/runtime.ts]] — source line(s) 94

## Imported by

- [[File 9c7094a026ac3736|src/app/[locale]/admin/layout.tsx]] — source line(s) 10
- [[File 725ae64a5b2caaf3|src/app/[locale]/app/automations/history/page.tsx]] — source line(s) 5
- [[File c6533e814692ad55|src/app/[locale]/app/automations/missed-call/page.tsx]] — source line(s) 5
- [[File 3ae5fd355741f94f|src/app/[locale]/app/automations/page.tsx]] — source line(s) 6
- [[File 547d6cd159aaf6d9|src/app/[locale]/app/automations/quotes/page.tsx]] — source line(s) 7
- [[File 99ece163ba9f4a53|src/app/[locale]/app/automations/templates/page.tsx]] — source line(s) 4
- [[File 51499279fcfe5531|src/app/[locale]/app/bookings/availability/page.tsx]] — source line(s) 2
- [[File 9622902b01a8a6eb|src/app/[locale]/app/bookings/page.tsx]] — source line(s) 2
- [[File 22cc49efe8826d95|src/app/[locale]/app/bookings/services/page.tsx]] — source line(s) 2
- [[File 26def49322602030|src/app/[locale]/app/calls/page.tsx]] — source line(s) 12
- [[File ba6fac0b3af8225b|src/app/[locale]/app/calls/settings/page.tsx]] — source line(s) 3
- [[File 4d9f259dfb634b9a|src/app/[locale]/app/conversations/page.tsx]] — source line(s) 6
- [[File 5acd430cea4a21dc|src/app/[locale]/app/email/page.tsx]] — source line(s) 2
- [[File 99ccea16153475ea|src/app/[locale]/app/feedback/page.tsx]] — source line(s) 2
- [[File 203cdf6bbf6a4c41|src/app/[locale]/app/help/page.tsx]] — source line(s) 2
- [[File 5ffbbbeff042e74a|src/app/[locale]/app/inbox/page.tsx]] — source line(s) 2
- [[File 57713dd50e652721|src/app/[locale]/app/layout.tsx]] — source line(s) 3
- [[File 6cfbab31b42809f4|src/app/[locale]/app/leads/[id]/page.tsx]] — source line(s) 8
- [[File eafb0059262f0d44|src/app/[locale]/app/leads/page.tsx]] — source line(s) 24
- [[File c2d0ffd3b03cbdee|src/app/[locale]/app/mail/[id]/page.tsx]] — source line(s) 8
- [[File 5d1dc4f534538324|src/app/[locale]/app/mail/page.tsx]] — source line(s) 5
- [[File 56c3fa828345258f|src/app/[locale]/app/notifications/escalation/page.tsx]] — source line(s) 2
- [[File c7510a8c454fdbe5|src/app/[locale]/app/notifications/page.tsx]] — source line(s) 2
- [[File 0e9dbfd9d11b8966|src/app/[locale]/app/onboarding/page.tsx]] — source line(s) 2
- [[File a31cc2bdd5152d33|src/app/[locale]/app/page.tsx]] — source line(s) 5
- [[File eb84421cc0791aa7|src/app/[locale]/app/pipeline/page.tsx]] — source line(s) 2
- [[File 20bef087ead057d7|src/app/[locale]/app/quotes/page.tsx]] — source line(s) 2
- [[File 5962b1748628da23|src/app/[locale]/app/receptionist/fallback/page.tsx]] — source line(s) 2
- [[File 25668c08a0dac524|src/app/[locale]/app/receptionist/page.tsx]] — source line(s) 4
- [[File 5dd645b1e47cb412|src/app/[locale]/app/receptionist/privacy/page.tsx]] — source line(s) 2
- [[File 6cd1f0c10f34297c|src/app/[locale]/app/receptionist/voice/page.tsx]] — source line(s) 8
- [[File 2c88c233688a6c97|src/app/[locale]/app/referrals/page.tsx]] — source line(s) 11
- [[File fc55230ff67b3189|src/app/[locale]/app/reviews/page.tsx]] — source line(s) 2
- [[File 5daaf691636d7ff3|src/app/[locale]/app/settings/account/page.tsx]] — source line(s) 2
- [[File 87d3648805917cc6|src/app/[locale]/app/settings/calendar/page.tsx]] — source line(s) 2
- [[File da3e50ac6e471ea5|src/app/[locale]/app/settings/notifications/page.tsx]] — source line(s) 2
- [[File e5c2cfceb945d34d|src/app/[locale]/app/settings/page.tsx]] — source line(s) 6
- [[File 36d592d353c2dd04|src/app/[locale]/app/settings/security/page.tsx]] — source line(s) 2
- [[File 92234d03a1477e19|src/app/[locale]/app/settings/sms-receptionist/page.tsx]] — source line(s) 3
- [[File f24571644ced13e4|src/app/[locale]/app/settings/team/page.tsx]] — source line(s) 2
- [[File a5a4f68a97658f3e|src/app/[locale]/app/support/[ticketId]/page.tsx]] — source line(s) 6
- [[File fb96e4ce9f23eab2|src/app/[locale]/app/support/diagnostics/page.tsx]] — source line(s) 2
- [[File 7b7f35ebc62d4e50|src/app/[locale]/app/support/page.tsx]] — source line(s) 2
- [[File 94b3bd494a2f17e4|src/app/[locale]/app/test-center/live-phone/page.tsx]] — source line(s) 3
- [[File 4f0262937d812a2f|src/app/[locale]/app/test-center/page.tsx]] — source line(s) 3
- [[File 499d98d5ad59af6a|src/app/[locale]/app/timeline/page.tsx]] — source line(s) 2
- [[File ab68563526f8e998|src/app/[locale]/app/website-leads/page.tsx]] — source line(s) 2
- [[File f00da7b35f6f9e08|src/app/[locale]/app/website-services/page.tsx]] — source line(s) 5
- [[File 5db1edf06be35b9c|src/app/[locale]/billing/page.tsx]] — source line(s) 3
- [[File 88001e6d86065c00|src/app/[locale]/referral/page.tsx]] — source line(s) 24
- [[File d0164ccfd4a8a69a|src/app/api/app/analytics/route.ts]] — source line(s) 2
- [[File 9df8598b520a40f7|src/app/api/app/api-keys/route.ts]] — source line(s) 6
- [[File 48fcd15b57140f64|src/app/api/app/bookings/route.ts]] — source line(s) 5
- [[File b4fd51c64be3b4cd|src/app/api/app/contracts/[id]/route.ts]] — source line(s) 4
- [[File a89466475fbf45c6|src/app/api/app/contracts/route.ts]] — source line(s) 4
- [[File 7bf2947bd22b9227|src/app/api/app/crm-webhooks/[id]/route.ts]] — source line(s) 4
- [[File 7000f03fc8976233|src/app/api/app/crm-webhooks/route.ts]] — source line(s) 4
- [[File 1ce051c38437cae6|src/app/api/app/dashboard/route.ts]] — source line(s) 3
- [[File 9e3efc1e2534708c|src/app/api/app/email-automation/route.ts]] — source line(s) 5
- [[File 8c2428c0acdf6b1b|src/app/api/app/gmail/callback/route.ts]] — source line(s) 13
- [[File 6f7886555fbf7452|src/app/api/app/gmail/connect/route.ts]] — source line(s) 9
- [[File 4792f9c21877ac86|src/app/api/app/gmail/disconnect/route.ts]] — source line(s) 12
- [[File 405759f076743ff1|src/app/api/app/gmail/messages/[id]/attachment/route.ts]] — source line(s) 11
- [[File c15cb74bf432c3a2|src/app/api/app/gmail/messages/[id]/read/route.ts]] — source line(s) 5
- [[File cd49bf368d25cdd1|src/app/api/app/gmail/messages/route.ts]] — source line(s) 3
- [[File 7a71f3de2a71ce98|src/app/api/app/gmail/status/route.ts]] — source line(s) 3
- [[File db5a2ce2cafa856c|src/app/api/app/gmail/sync/route.ts]] — source line(s) 5
- [[File 7f564e4274d93248|src/app/api/app/inbox/route.ts]] — source line(s) 5
- [[File bf56eaab0f61f8d1|src/app/api/app/leads/route.ts]] — source line(s) 2
- [[File 735ccdf620f61ca2|src/app/api/app/me/route.ts]] — source line(s) 3
- [[File aea7bed040f1de4b|src/app/api/app/overview/route.ts]] — source line(s) 3
- [[File fbb1c0116693680f|src/app/api/app/pipeline/route.ts]] — source line(s) 5
- [[File 3defd5ffbb2b8bc6|src/app/api/app/quotes/route.ts]] — source line(s) 5
- [[File dccab7c079e048ca|src/app/api/app/receptionist/route.ts]] — source line(s) 3
- [[File 978380ef18c05b3b|src/app/api/app/receptionist/voice/_shared.ts]] — source line(s) 7
- [[File a7d997ab5711c7bf|src/app/api/app/referrals/link/route.ts]] — source line(s) 7
- [[File 7eb04286b74621c3|src/app/api/app/reviews/route.ts]] — source line(s) 6
- [[File 1ef469afb58024bb|src/app/api/app/settings/route.ts]] — source line(s) 4
- [[File 38e4d2d26d00f97e|src/app/api/app/sms-receptionist/route.ts]] — source line(s) 4
- [[File 8923a58300a2d87e|src/app/api/app/switch-organization/route.ts]] — source line(s) 6
- [[File 17248dfa4172d408|src/app/api/app/team/technicians/route.ts]] — source line(s) 5
- [[File 43787081b805c608|src/app/api/app/timeline/route.ts]] — source line(s) 2
- [[File a27b26fd17893b20|src/app/api/app/website-leads/route.ts]] — source line(s) 2
- [[File a7ddb92d8762c6bd|src/app/api/app/website-services/route.ts]] — source line(s) 7
- [[File 35d22144986c1c4d|src/app/api/auth/admin-token/route.ts]] — source line(s) 9
- [[File 59ce054c6f9f2c40|src/app/api/auth/change-password/route.ts]] — source line(s) 8
- [[File 14a9fc162d200b21|src/app/api/auth/logout/route.ts]] — source line(s) 9
- [[File 225b498225bb29da|src/app/api/billing/checkout/route.ts]] — source line(s) 3
- [[File 3ccaa330c5fa5756|src/app/api/billing/portal/route.ts]] — source line(s) 3
- [[File b86c64f446d1d2b1|src/app/api/billing/usage-overage/route.ts]] — source line(s) 3
- [[File 486030457cb73210|src/app/api/businesses/[id]/_shared.ts]] — source line(s) 6
- [[File 9e68e0d966d8ff51|src/app/api/businesses/[id]/ai-receptionist/test/route.ts]] — source line(s) 11
- [[File 25c10d3f653c8e15|src/app/api/businesses/[id]/fallback-settings/route.ts]] — source line(s) 5
- [[File db2c01d5ff21187d|src/app/api/businesses/[id]/privacy/requests/route.ts]] — source line(s) 6
- [[File 2e1ce1dd48138c3c|src/app/api/businesses/[id]/route.ts]] — source line(s) 8
- [[File c51d9492ed3d36f1|src/app/api/email/unsubscribe/route.ts]] — source line(s) 4
- [[File e44691010a2ceb66|src/app/api/website-requests/route.ts]] — source line(s) 12
- [[File 01e1538bec7f2d20|src/lib/admin-auth.ts]] — source line(s) 16
- [[File 081fda16455aa555|src/product/email-automation/runtime.ts]] — source line(s) 5
- [[File f58e7039c75bc4ee|src/product/notifications/access.ts]] — source line(s) 1
- [[File bf0964b78b51f97e|src/product/saas/auth/account-destination.ts]] — source line(s) 4
- [[File 23615d1ceab14248|src/product/scheduling/access.ts]] — source line(s) 3
- [[File fb45eeb2680ef999|src/product/security/access.ts]] — source line(s) 2
- [[File 40b2b78b987bc852|src/product/sms-automation/access.ts]] — source line(s) 1

## External packages or built-ins

- `next/headers`
