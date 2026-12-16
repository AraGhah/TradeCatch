# src/lib/postgres-pool.ts

**Source:** `C:/dev/tradecatch/src/lib/postgres-pool.ts`

**Component:** [[Shared libraries]]

## Imports and re-exports

Arrows represent source-level dependencies. Type-only imports may disappear at runtime.

No local source imports detected.

## Imported by

- [[File 4b5c18fc820c113c|src/app/api/health/route.ts]] — source line(s) 21
- [[File 31d9454afedfe2b8|src/app/api/missed-call/escalations/tick/route.ts]] — source line(s) 5, 6
- [[File 266b39044739b056|src/app/api/missed-call/retention/tick/route.ts]] — source line(s) 4
- [[File 42e2ee42820d3e72|src/app/api/monitoring/ingest/route.ts]] — source line(s) 3
- [[File 5dfa368b2a97a0b5|src/app/api/receptionist/tick/route.ts]] — source line(s) 4
- [[File e4c568aa32c7fb6a|src/app/api/twilio/sms/inbound/route.ts]] — source line(s) 7
- [[File 375b3cd08224854c|src/app/api/twilio/voice/receptionist/[step]/route.ts]] — source line(s) 3
- [[File 6611f53301bc8b6a|src/app/api/voice/relay/turn/route.ts]] — source line(s) 2
- [[File 0a26e83c3fdcd9d2|src/app/ready/route.ts]] — source line(s) 2
- [[File 0b230f768b310915|src/lib/book-audit-leads.ts]] — source line(s) 7
- [[File 2a19cbffa1db9d5a|src/lib/book-audit-notifications.ts]] — source line(s) 15
- [[File 4c7621acfe096700|src/lib/rate-limit.ts]] — source line(s) 92
- [[File 5ef94cee9a74977c|src/product/admin-console/db.ts]] — source line(s) 2
- [[File 98515ddfa8a9ea93|src/product/admin/platform-snapshot.ts]] — source line(s) 1
- [[File 28e69acc6b8e4158|src/product/agent-tools/postgres-store.ts]] — source line(s) 2
- [[File 2cc3517bc0327141|src/product/crm/postgres-store.ts]] — source line(s) 1
- [[File 4d522019a59992ae|src/product/demo/business-service.ts]] — source line(s) 5
- [[File d22761c1ddba1540|src/product/demo/reset-demo-data.ts]] — source line(s) 1
- [[File 4102bd25f24d7532|src/product/gmail/postgres-store.ts]] — source line(s) 2
- [[File 8b1303e186964d2d|src/product/growth/postgres-store.ts]] — source line(s) 1
- [[File 08f19f3be761260c|src/product/installations/registry.ts]] — source line(s) 4
- [[File d3506e3ad37fdcff|src/product/launch/runtime.ts]] — source line(s) 1, 26
- [[File 944e58d3d842557a|src/product/missed-call/postgres-store.ts]] — source line(s) 2
- [[File f45db7636995f3cb|src/product/notifications/postgres-store.ts]] — source line(s) 9
- [[File 7fe3028c015194df|src/product/privacy/runtime.ts]] — source line(s) 1
- [[File 5582b17d5866c117|src/product/qa/runtime.ts]] — source line(s) 1
- [[File 2dab8d024fd34aad|src/product/receptionist/agent-api.ts]] — source line(s) 19
- [[File 66111123f9e34c0b|src/product/receptionist/custom-voice/postgres-store.ts]] — source line(s) 3
- [[File cab2a081a35aad1f|src/product/receptionist/postgres-store.ts]] — source line(s) 2
- [[File c138a6ec310b5371|src/product/receptionist/profile-store.ts]] — source line(s) 1
- [[File f1c821b1e9738039|src/product/receptionist/runtime.ts]] — source line(s) 3
- [[File c532afc828aad108|src/product/referrals/postgres-store.ts]] — source line(s) 2
- [[File 884462921ff413f7|src/product/referrals/runtime.ts]] — source line(s) 1
- [[File 1fe231fd94b68eae|src/product/reliability/collectors.ts]] — source line(s) 2
- [[File cee162c1b36ee73a|src/product/reliability/hooks.ts]] — source line(s) 1
- [[File b657b3fcee41f08a|src/product/reliability/job-health.ts]] — source line(s) 1
- [[File 23fcd0777b75d6fe|src/product/reliability/postgres-store.ts]] — source line(s) 3
- [[File 2a43e3543f7d250e|src/product/reliability/runtime.ts]] — source line(s) 6
- [[File b67910557a86ec64|src/product/reliability/watch.ts]] — source line(s) 2
- [[File cacc5d639b038dbd|src/product/saas/billing-summary.ts]] — source line(s) 7
- [[File 5baade690464a533|src/product/saas/overage-invoicing.ts]] — source line(s) 29
- [[File aa5292be6755942d|src/product/saas/postgres-store.ts]] — source line(s) 2
- [[File 14db1726a31a7272|src/product/saas/stripe-billing.ts]] — source line(s) 3
- [[File 536d69f3326232c1|src/product/saas/stripe-checkout.ts]] — source line(s) 3
- [[File c4064cbc91b65547|src/product/saas/stripe-portal.ts]] — source line(s) 2
- [[File 93af323b2eaecaf7|src/product/saas/usage-metering.ts]] — source line(s) 14
- [[File 41cb35dd8d0e5274|src/product/sales-crm/service.ts]] — source line(s) 5
- [[File b9e709f055efacec|src/product/scheduling/postgres-store.ts]] — source line(s) 3
- [[File 4c2c2a1d35e54bd3|src/product/security/runtime.ts]] — source line(s) 2
- [[File 77a009924508bf61|src/product/sms-automation/postgres-store.ts]] — source line(s) 3
- [[File 23d9164185a6d500|src/product/sms-receptionist/inbox-runtime.ts]] — source line(s) 6
- [[File f36ebf0cefdc20ae|src/product/sms-receptionist/inbox.ts]] — source line(s) 3
- [[File 8e1b991e52ce49bf|src/product/starter/postgres-store.ts]] — source line(s) 1
- [[File 69524e9932415de9|src/product/support/postgres-store.ts]] — source line(s) 1
- [[File 866a997e75107543|src/product/telephony/call-events.ts]] — source line(s) 7
- [[File f7f76538cd288ed4|src/product/website-services/postgres-store.ts]] — source line(s) 3
- [[File 330a94350ac07edf|worker.ts]] — source line(s) 10

## External packages or built-ins

- `node:async_hooks`
- `pg`
