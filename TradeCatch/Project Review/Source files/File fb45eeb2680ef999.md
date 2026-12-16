# src/product/security/access.ts

**Source:** `C:/dev/tradecatch/src/product/security/access.ts`

**Component:** [[Product - security]]

## Imports and re-exports

Arrows represent source-level dependencies. Type-only imports may disappear at runtime.

- [[File 40dddae25f69a9fd|src/product/saas/tenant.ts]] — source line(s) 2
- [[File 681469832081f49a|src/product/saas/types.ts]] — source line(s) 3
- [[File 507c6250b22f181f|src/product/security/permissions.ts]] — source line(s) 4

## Imported by

- [[File 9df8598b520a40f7|src/app/api/app/api-keys/route.ts]] — source line(s) 3
- [[File 48fcd15b57140f64|src/app/api/app/bookings/route.ts]] — source line(s) 3
- [[File b4fd51c64be3b4cd|src/app/api/app/contracts/[id]/route.ts]] — source line(s) 3
- [[File a89466475fbf45c6|src/app/api/app/contracts/route.ts]] — source line(s) 3
- [[File 7bf2947bd22b9227|src/app/api/app/crm-webhooks/[id]/route.ts]] — source line(s) 3
- [[File 7000f03fc8976233|src/app/api/app/crm-webhooks/route.ts]] — source line(s) 3
- [[File 9e3efc1e2534708c|src/app/api/app/email-automation/route.ts]] — source line(s) 3
- [[File 7f564e4274d93248|src/app/api/app/inbox/route.ts]] — source line(s) 3
- [[File fbb1c0116693680f|src/app/api/app/pipeline/route.ts]] — source line(s) 3
- [[File 3defd5ffbb2b8bc6|src/app/api/app/quotes/route.ts]] — source line(s) 3
- [[File d486dd3662471189|src/app/api/app/receptionist/voice/challenge/route.ts]] — source line(s) 5
- [[File 94d213cb7be5ae99|src/app/api/app/receptionist/voice/clone/route.ts]] — source line(s) 6
- [[File c258c73390b4d40d|src/app/api/app/receptionist/voice/preview/route.ts]] — source line(s) 5
- [[File d8607e06dc5ffb4b|src/app/api/app/receptionist/voice/revoke/route.ts]] — source line(s) 2
- [[File 3243cc0f6f56f361|src/app/api/app/receptionist/voice/route.ts]] — source line(s) 5
- [[File a7d997ab5711c7bf|src/app/api/app/referrals/link/route.ts]] — source line(s) 6
- [[File 7eb04286b74621c3|src/app/api/app/reviews/route.ts]] — source line(s) 4
- [[File 38e4d2d26d00f97e|src/app/api/app/sms-receptionist/route.ts]] — source line(s) 3
- [[File 17248dfa4172d408|src/app/api/app/team/technicians/route.ts]] — source line(s) 4
- [[File a7ddb92d8762c6bd|src/app/api/app/website-services/route.ts]] — source line(s) 6
- [[File 3950ae07ceaee5a0|src/app/api/businesses/[id]/account/deletion-request/route.ts]] — source line(s) 6
- [[File 617c8568f42611b9|src/app/api/businesses/[id]/account/export/route.ts]] — source line(s) 2
- [[File f00bef23c9eed30f|src/app/api/businesses/[id]/account/lifecycle/route.ts]] — source line(s) 4
- [[File 7af58f480f14732d|src/app/api/businesses/[id]/account/profile/route.ts]] — source line(s) 4
- [[File 6d0860dd494f4873|src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/route.ts]] — source line(s) 2
- [[File 9e5d6a44203b22df|src/app/api/businesses/[id]/conversations/[conversationId]/route.ts]] — source line(s) 3
- [[File a303c0aff567bb9b|src/app/api/businesses/[id]/diagnostics/route.ts]] — source line(s) 4
- [[File 8c3a943a5080b1b3|src/app/api/businesses/[id]/feedback/route.ts]] — source line(s) 4
- [[File 43b7f35d08e0df17|src/app/api/businesses/[id]/leads/[leadId]/messages/route.ts]] — source line(s) 4
- [[File 211eb67373a4772f|src/app/api/businesses/[id]/leads/[leadId]/route.ts]] — source line(s) 3
- [[File d9129679d2348cd4|src/app/api/businesses/[id]/leads/route.ts]] — source line(s) 6
- [[File 865f8de301e754ac|src/app/api/businesses/[id]/privacy/route.ts]] — source line(s) 3
- [[File ef7ea566781a2ddc|src/app/api/businesses/[id]/security/mfa/route.ts]] — source line(s) 9
- [[File 48f2e4c9d4a023d8|src/app/api/businesses/[id]/security/route.ts]] — source line(s) 2
- [[File 6c0146a3c615b112|src/app/api/businesses/[id]/security/sessions/[sessionId]/route.ts]] — source line(s) 5
- [[File 3b550aacea7d60a4|src/app/api/businesses/[id]/support/tickets/[ticketId]/messages/route.ts]] — source line(s) 4
- [[File 84482cccde409586|src/app/api/businesses/[id]/support/tickets/[ticketId]/route.ts]] — source line(s) 2
- [[File aff85633fb4dab1f|src/app/api/businesses/[id]/support/tickets/route.ts]] — source line(s) 4

## External packages or built-ins

- `next/server`
