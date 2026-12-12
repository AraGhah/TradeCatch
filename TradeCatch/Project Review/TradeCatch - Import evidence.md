# TradeCatch - Import evidence

Every listed entry is one detected cross-component import or re-export. Direction is **importing file → imported file**. Files within the same component are intentionally omitted.

## API - admin → Product - admin

[[API - admin]] → [[Product - admin]] (11 imports)

- `src/app/api/admin/announcements/route.ts:5` → `src/product/admin/announcements.ts`
- `src/app/api/admin/announcements/route.ts:6` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/businesses/[id]/role/route.ts:5` → `src/product/admin/account-actions.ts`
- `src/app/api/admin/businesses/[id]/role/route.ts:6` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/businesses/[id]/route.ts:10` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/businesses/[id]/status/route.ts:5` → `src/product/admin/account-actions.ts`
- `src/app/api/admin/businesses/[id]/status/route.ts:6` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/businesses/route.ts:14` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/overview/route.ts:5` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/platform/route.ts:3` → `src/product/admin/platform-snapshot.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:13` → `src/product/admin/platform-snapshot.ts`

## API - admin → Product - admin-console

[[API - admin]] → [[Product - admin-console]] (20 imports)

- `src/app/api/admin/businesses/[id]/route.ts:3` → `src/product/admin-console/audit.ts`
- `src/app/api/admin/businesses/[id]/route.ts:4` → `src/product/admin-console/businesses.ts`
- `src/app/api/admin/businesses/[id]/status/route.ts:4` → `src/product/admin-console/audit.ts`
- `src/app/api/admin/businesses/route.ts:8` → `src/product/admin-console/audit.ts`
- `src/app/api/admin/businesses/route.ts:9` → `src/product/admin-console/businesses.ts`
- `src/app/api/admin/health/revision/route.ts:2` → `src/product/admin-console/health.ts`
- `src/app/api/admin/health/route.ts:2` → `src/product/admin-console/health.ts`
- `src/app/api/admin/overview/route.ts:2` → `src/product/admin-console/db.ts`
- `src/app/api/admin/overview/route.ts:3` → `src/product/admin-console/overview.ts`
- `src/app/api/admin/overview/route.ts:4` → `src/product/admin-console/stripe-admin.ts`
- `src/app/api/admin/payments/route.ts:7` → `src/product/admin-console/billing-db.ts`
- `src/app/api/admin/payments/route.ts:13` → `src/product/admin-console/billing-views.ts`
- `src/app/api/admin/payments/route.ts:14` → `src/product/admin-console/stripe-admin.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:4` → `src/product/admin-console/audit.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:5` → `src/product/admin-console/billing-db.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:6` → `src/product/admin-console/stripe-admin.ts`
- `src/app/api/admin/subscriptions/route.ts:2` → `src/product/admin-console/billing-db.ts`
- `src/app/api/admin/subscriptions/route.ts:3` → `src/product/admin-console/billing-views.ts`
- `src/app/api/admin/subscriptions/route.ts:4` → `src/product/admin-console/stripe-admin.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:4` → `src/product/admin-console/audit.ts`

## API - admin → Product - demo

[[API - admin]] → [[Product - demo]] (4 imports)

- `src/app/api/admin/demo-businesses/[id]/reset/route.ts:6` → `src/product/demo/business-service.ts`
- `src/app/api/admin/demo-businesses/[id]/route.ts:4` → `src/product/demo/business-service.ts`
- `src/app/api/admin/demo-businesses/[id]/seed/route.ts:4` → `src/product/demo/business-service.ts`
- `src/app/api/admin/demo-businesses/route.ts:4` → `src/product/demo/business-service.ts`

## API - admin → Product - installations

[[API - admin]] → [[Product - installations]] (2 imports)

- `src/app/api/admin/installations/route.ts:6` → `src/product/installations/model.ts`
- `src/app/api/admin/installations/route.ts:10` → `src/product/installations/registry.ts`

## API - admin → Product - launch

[[API - admin]] → [[Product - launch]] (5 imports)

- `src/app/api/admin/launch-readiness/route.ts:3` → `src/product/launch/runtime.ts`
- `src/app/api/admin/pilots/[id]/route.ts:6` → `src/product/launch/service.ts`
- `src/app/api/admin/pilots/[id]/route.ts:7` → `src/product/launch/runtime.ts`
- `src/app/api/admin/pilots/route.ts:6` → `src/product/launch/service.ts`
- `src/app/api/admin/pilots/route.ts:7` → `src/product/launch/runtime.ts`

## API - admin → Product - notifications

[[API - admin]] → [[Product - notifications]] (3 imports)

- `src/app/api/admin/announcements/route.ts:7` → `src/product/notifications/runtime.ts`
- `src/app/api/admin/notification-failures/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/admin/system-alerts/route.ts:3` → `src/product/notifications/runtime.ts`

## API - admin → Product - qa

[[API - admin]] → [[Product - qa]] (1 imports)

- `src/app/api/admin/qa/route.ts:4` → `src/product/qa/runtime.ts`

## API - admin → Product - referrals

[[API - admin]] → [[Product - referrals]] (5 imports)

- `src/app/api/admin/referrals/route.ts:7` → `src/product/referrals/code.ts`
- `src/app/api/admin/referrals/route.ts:8` → `src/product/referrals/log.ts`
- `src/app/api/admin/referrals/route.ts:9` → `src/product/referrals/runtime.ts`
- `src/app/api/admin/referrals/route.ts:10` → `src/product/referrals/service.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:9` → `src/product/referrals/billing-hooks.ts`

## API - admin → Product - reliability

[[API - admin]] → [[Product - reliability]] (22 imports)

- `src/app/api/admin/deployments/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/health/revision/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/health/route.ts:6` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/incidents/[id]/acknowledge/route.ts:3` → `src/product/reliability/service.ts`
- `src/app/api/admin/incidents/[id]/acknowledge/route.ts:4` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/incidents/[id]/resolve/route.ts:3` → `src/product/reliability/service.ts`
- `src/app/api/admin/incidents/[id]/resolve/route.ts:4` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/incidents/[id]/route.ts:2` → `src/product/reliability/diagnosis.ts`
- `src/app/api/admin/incidents/[id]/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/incidents/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/calls/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/costs/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/errors/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/integrations/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/jobs/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/overview/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/route.ts:3` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/monitoring/test/route.ts:5` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/overview/route.ts:6` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/recovery/jobs/[id]/retry/route.ts:4` → `src/product/reliability/service.ts`
- `src/app/api/admin/recovery/jobs/[id]/retry/route.ts:5` → `src/product/reliability/runtime.ts`
- `src/app/api/admin/support/tickets/[ticketId]/route.ts:30` → `src/product/reliability/runtime.ts`

## API - admin → Product - saas

[[API - admin]] → [[Product - saas]] (15 imports)

- `src/app/api/admin/account-recovery/[id]/route.ts:6` → `src/product/saas/auth/account-recovery.ts`
- `src/app/api/admin/account-recovery/[id]/route.ts:14` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/admin/account-recovery/route.ts:3` → `src/product/saas/auth/account-recovery.ts`
- `src/app/api/admin/announcements/route.ts:9` → `src/product/saas/runtime.ts`
- `src/app/api/admin/businesses/[id]/role/route.ts:8` → `src/product/saas/runtime.ts`
- `src/app/api/admin/businesses/[id]/status/route.ts:7` → `src/product/saas/runtime.ts`
- `src/app/api/admin/businesses/route.ts:16` → `src/product/saas/auth/magic-link.ts`
- `src/app/api/admin/businesses/route.ts:17` → `src/product/saas/auth/site-origin.ts`
- `src/app/api/admin/businesses/route.ts:18` → `src/product/saas/runtime.ts`
- `src/app/api/admin/demo-businesses/[id]/route.ts:8` → `src/product/saas/runtime.ts`
- `src/app/api/admin/payments/route.ts:19` → `src/product/saas/runtime.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:14` → `src/product/saas/entitlements.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:15` → `src/product/saas/runtime.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:16` → `src/product/saas/stripe-billing.ts`
- `src/app/api/admin/subscriptions/route.ts:9` → `src/product/saas/runtime.ts`

## API - admin → Product - sales-crm

[[API - admin]] → [[Product - sales-crm]] (1 imports)

- `src/app/api/admin/sales-leads/route.ts:4` → `src/product/sales-crm/service.ts`

## API - admin → Product - security

[[API - admin]] → [[Product - security]] (10 imports)

- `src/app/api/admin/announcements/route.ts:8` → `src/product/security/hooks.ts`
- `src/app/api/admin/audit-logs/route.ts:7` → `src/product/security/runtime.ts`
- `src/app/api/admin/businesses/[id]/role/route.ts:7` → `src/product/security/hooks.ts`
- `src/app/api/admin/businesses/[id]/route.ts:11` → `src/product/security/audit-changes.ts`
- `src/app/api/admin/businesses/route.ts:15` → `src/product/security/audit-changes.ts`
- `src/app/api/admin/overview/route.ts:7` → `src/product/security/runtime.ts`
- `src/app/api/admin/security/incidents/route.ts:5` → `src/product/security/runtime.ts`
- `src/app/api/admin/support/tickets/[ticketId]/messages/route.ts:5` → `src/product/security/hooks.ts`
- `src/app/api/admin/support/tickets/[ticketId]/route.ts:5` → `src/product/security/hooks.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:5` → `src/product/security/audit-changes.ts`

## API - admin → Product - support

[[API - admin]] → [[Product - support]] (5 imports)

- `src/app/api/admin/support/tickets/[ticketId]/messages/route.ts:6` → `src/product/support/service.ts`
- `src/app/api/admin/support/tickets/[ticketId]/messages/route.ts:7` → `src/product/support/runtime.ts`
- `src/app/api/admin/support/tickets/[ticketId]/route.ts:6` → `src/product/support/service.ts`
- `src/app/api/admin/support/tickets/[ticketId]/route.ts:7` → `src/product/support/runtime.ts`
- `src/app/api/admin/support/tickets/route.ts:3` → `src/product/support/runtime.ts`

## API - admin → Product - website-services

[[API - admin]] → [[Product - website-services]] (7 imports)

- `src/app/api/admin/overview/route.ts:8` → `src/product/website-services/runtime.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:10` → `src/product/website-services/service.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:11` → `src/product/website-services/runtime.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:12` → `src/product/website-services/decision-email.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:13` → `src/product/website-services/notify.ts`
- `src/app/api/admin/website-requests/route.ts:7` → `src/product/website-services/model.ts`
- `src/app/api/admin/website-requests/route.ts:14` → `src/product/website-services/runtime.ts`

## API - admin → Shared libraries

[[API - admin]] → [[Shared libraries]] (83 imports)

- `src/app/api/admin/account-recovery/[id]/route.ts:3` → `src/lib/admin-auth.ts`
- `src/app/api/admin/account-recovery/[id]/route.ts:4` → `src/lib/rate-limit-response.ts`
- `src/app/api/admin/account-recovery/[id]/route.ts:5` → `src/lib/request-body.ts`
- `src/app/api/admin/account-recovery/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/announcements/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/announcements/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/audit-logs/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/businesses/[id]/role/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/businesses/[id]/role/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/businesses/[id]/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/businesses/[id]/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/admin/businesses/[id]/status/route.ts:2` → `src/lib/admin-route.ts`
- `src/app/api/admin/businesses/[id]/status/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/admin/businesses/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/businesses/route.ts:7` → `src/lib/request-body.ts`
- `src/app/api/admin/demo-businesses/[id]/reset/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/demo-businesses/[id]/reset/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/demo-businesses/[id]/reset/route.ts:5` → `src/lib/api-error.ts`
- `src/app/api/admin/demo-businesses/[id]/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/demo-businesses/[id]/route.ts:3` → `src/lib/api-error.ts`
- `src/app/api/admin/demo-businesses/[id]/seed/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/demo-businesses/[id]/seed/route.ts:3` → `src/lib/api-error.ts`
- `src/app/api/admin/demo-businesses/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/demo-businesses/route.ts:3` → `src/lib/admin-auth.ts`
- `src/app/api/admin/deployments/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/health/revision/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/health/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/incidents/[id]/acknowledge/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/incidents/[id]/acknowledge/route.ts:2` → `src/lib/api-error.ts`
- `src/app/api/admin/incidents/[id]/resolve/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/incidents/[id]/resolve/route.ts:2` → `src/lib/api-error.ts`
- `src/app/api/admin/incidents/[id]/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/incidents/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/installations/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/installations/route.ts:3` → `src/lib/csrf.ts`
- `src/app/api/admin/installations/route.ts:4` → `src/lib/request-body.ts`
- `src/app/api/admin/installations/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/admin/launch-readiness/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/me/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/me/route.ts:2` → `src/lib/admin-rbac.ts`
- `src/app/api/admin/monitoring/calls/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/costs/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/errors/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/integrations/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/jobs/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/overview/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/monitoring/test/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/monitoring/test/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/notification-failures/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/overview/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/payments/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/pilots/[id]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/pilots/[id]/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/pilots/[id]/route.ts:5` → `src/lib/api-error.ts`
- `src/app/api/admin/pilots/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/pilots/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/pilots/route.ts:5` → `src/lib/api-error.ts`
- `src/app/api/admin/platform/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/qa/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/qa/route.ts:3` → `src/lib/admin-auth.ts`
- `src/app/api/admin/recovery/jobs/[id]/retry/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/recovery/jobs/[id]/retry/route.ts:3` → `src/lib/api-error.ts`
- `src/app/api/admin/referrals/route.ts:3` → `src/lib/admin-auth.ts`
- `src/app/api/admin/referrals/route.ts:4` → `src/lib/csrf.ts`
- `src/app/api/admin/referrals/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/admin/referrals/route.ts:6` → `src/lib/request-body.ts`
- `src/app/api/admin/sales-leads/route.ts:3` → `src/lib/admin-auth.ts`
- `src/app/api/admin/security/incidents/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/security/incidents/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:2` → `src/lib/admin-route.ts`
- `src/app/api/admin/subscriptions/[id]/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/admin/subscriptions/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/support/tickets/[ticketId]/messages/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/support/tickets/[ticketId]/messages/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/support/tickets/[ticketId]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/admin/support/tickets/[ticketId]/route.ts:4` → `src/lib/admin-auth.ts`
- `src/app/api/admin/support/tickets/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/system-alerts/route.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:1` → `src/lib/admin-route.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/admin/website-requests/[id]/route.ts:3` → `src/lib/validation/website-request.ts`
- `src/app/api/admin/website-requests/route.ts:1` → `src/lib/admin-route.ts`

## API - app → Product - crm

[[API - app]] → [[Product - crm]] (3 imports)

- `src/app/api/app/bookings/route.ts:6` → `src/product/crm/phone.ts`
- `src/app/api/app/contracts/route.ts:6` → `src/product/crm/runtime.ts`
- `src/app/api/app/quotes/route.ts:6` → `src/product/crm/phone.ts`

## API - app → Product - email-automation

[[API - app]] → [[Product - email-automation]] (2 imports)

- `src/app/api/app/email-automation/route.ts:6` → `src/product/email-automation/services.ts`
- `src/app/api/app/email-automation/route.ts:7` → `src/product/email-automation/runtime.ts`

## API - app → Product - gmail

[[API - app]] → [[Product - gmail]] (24 imports)

- `src/app/api/app/gmail/callback/route.ts:3` → `src/product/gmail/errors.ts`
- `src/app/api/app/gmail/callback/route.ts:4` → `src/product/gmail/http.ts`
- `src/app/api/app/gmail/callback/route.ts:5` → `src/product/gmail/oauth.ts`
- `src/app/api/app/gmail/callback/route.ts:11` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/callback/route.ts:12` → `src/product/gmail/sync.ts`
- `src/app/api/app/gmail/connect/route.ts:2` → `src/product/gmail/http.ts`
- `src/app/api/app/gmail/connect/route.ts:3` → `src/product/gmail/oauth.ts`
- `src/app/api/app/gmail/connect/route.ts:8` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/disconnect/route.ts:2` → `src/product/gmail/http.ts`
- `src/app/api/app/gmail/disconnect/route.ts:3` → `src/product/gmail/oauth.ts`
- `src/app/api/app/gmail/disconnect/route.ts:10` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/disconnect/route.ts:11` → `src/product/gmail/sync.ts`
- `src/app/api/app/gmail/messages/[id]/attachment/route.ts:2` → `src/product/gmail/errors.ts`
- `src/app/api/app/gmail/messages/[id]/attachment/route.ts:3` → `src/product/gmail/http.ts`
- `src/app/api/app/gmail/messages/[id]/attachment/route.ts:4` → `src/product/gmail/oauth.ts`
- `src/app/api/app/gmail/messages/[id]/attachment/route.ts:9` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/messages/[id]/attachment/route.ts:10` → `src/product/gmail/sync.ts`
- `src/app/api/app/gmail/messages/[id]/read/route.ts:3` → `src/product/gmail/http.ts`
- `src/app/api/app/gmail/messages/[id]/read/route.ts:4` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/messages/route.ts:2` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/status/route.ts:2` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/sync/route.ts:2` → `src/product/gmail/http.ts`
- `src/app/api/app/gmail/sync/route.ts:3` → `src/product/gmail/runtime.ts`
- `src/app/api/app/gmail/sync/route.ts:4` → `src/product/gmail/sync.ts`

## API - app → Product - growth

[[API - app]] → [[Product - growth]] (10 imports)

- `src/app/api/app/analytics/route.ts:3` → `src/product/growth/index.ts`
- `src/app/api/app/contracts/[id]/route.ts:5` → `src/product/growth/index.ts`
- `src/app/api/app/contracts/route.ts:5` → `src/product/growth/index.ts`
- `src/app/api/app/crm-webhooks/[id]/route.ts:5` → `src/product/growth/index.ts`
- `src/app/api/app/crm-webhooks/route.ts:5` → `src/product/growth/index.ts`
- `src/app/api/app/pipeline/route.ts:6` → `src/product/growth/index.ts`
- `src/app/api/app/receptionist/route.ts:5` → `src/product/growth/index.ts`
- `src/app/api/app/reviews/route.ts:7` → `src/product/growth/index.ts`
- `src/app/api/app/settings/route.ts:10` → `src/product/growth/index.ts`
- `src/app/api/app/timeline/route.ts:8` → `src/product/growth/index.ts`

## API - app → Product - missed-call

[[API - app]] → [[Product - missed-call]] (8 imports)

- `src/app/api/app/analytics/route.ts:4` → `src/product/missed-call/revenue-analytics.ts`
- `src/app/api/app/analytics/route.ts:102` → `src/product/missed-call/runtime.ts`
- `src/app/api/app/dashboard/route.ts:8` → `src/product/missed-call/runtime.ts`
- `src/app/api/app/inbox/route.ts:6` → `src/product/missed-call/runtime.ts`
- `src/app/api/app/leads/route.ts:3` → `src/product/missed-call/runtime.ts`
- `src/app/api/app/receptionist/route.ts:4` → `src/product/missed-call/runtime.ts`
- `src/app/api/app/sms-receptionist/route.ts:5` → `src/product/missed-call/runtime.ts`
- `src/app/api/app/sms-receptionist/route.ts:6` → `src/product/missed-call/owner-settings.ts`

## API - app → Product - receptionist

[[API - app]] → [[Product - receptionist]] (11 imports)

- `src/app/api/app/receptionist/route.ts:6` → `src/product/receptionist/profile.ts`
- `src/app/api/app/receptionist/route.ts:7` → `src/product/receptionist/profile-service.ts`
- `src/app/api/app/receptionist/route.ts:8` → `src/product/receptionist/runtime.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:4` → `src/product/receptionist/custom-voice/model.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:5` → `src/product/receptionist/custom-voice/service.ts`
- `src/app/api/app/receptionist/voice/challenge/route.ts:4` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/api/app/receptionist/voice/clone/route.ts:4` → `src/product/receptionist/custom-voice/model.ts`
- `src/app/api/app/receptionist/voice/clone/route.ts:5` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/api/app/receptionist/voice/preview/route.ts:4` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/api/app/receptionist/voice/revoke/route.ts:1` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/api/app/receptionist/voice/route.ts:4` → `src/product/receptionist/custom-voice/runtime.ts`

## API - app → Product - referrals

[[API - app]] → [[Product - referrals]] (3 imports)

- `src/app/api/app/referrals/link/route.ts:3` → `src/product/referrals/links.ts`
- `src/app/api/app/referrals/link/route.ts:4` → `src/product/referrals/log.ts`
- `src/app/api/app/referrals/link/route.ts:5` → `src/product/referrals/runtime.ts`

## API - app → Product - saas

[[API - app]] → [[Product - saas]] (46 imports)

- `src/app/api/app/analytics/route.ts:2` → `src/product/saas/tenant.ts`
- `src/app/api/app/api-keys/route.ts:6` → `src/product/saas/tenant.ts`
- `src/app/api/app/api-keys/route.ts:7` → `src/product/saas/ids.ts`
- `src/app/api/app/bookings/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/contracts/[id]/route.ts:4` → `src/product/saas/tenant.ts`
- `src/app/api/app/contracts/route.ts:4` → `src/product/saas/tenant.ts`
- `src/app/api/app/crm-webhooks/[id]/route.ts:4` → `src/product/saas/tenant.ts`
- `src/app/api/app/crm-webhooks/route.ts:4` → `src/product/saas/tenant.ts`
- `src/app/api/app/dashboard/route.ts:2` → `src/product/saas/analytics.ts`
- `src/app/api/app/dashboard/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/app/email-automation/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/callback/route.ts:13` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/connect/route.ts:9` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/disconnect/route.ts:12` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/messages/[id]/attachment/route.ts:11` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/messages/[id]/read/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/messages/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/status/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/app/gmail/sync/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/inbox/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/leads/route.ts:2` → `src/product/saas/tenant.ts`
- `src/app/api/app/me/route.ts:2` → `src/product/saas/entitlements.ts`
- `src/app/api/app/me/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/app/overview/route.ts:2` → `src/product/saas/dashboard-load.ts`
- `src/app/api/app/overview/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/app/pipeline/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/quotes/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/receptionist/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:6` → `src/product/saas/entitlements.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:7` → `src/product/saas/tenant.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:11` → `src/product/saas/types.ts`
- `src/app/api/app/referrals/link/route.ts:7` → `src/product/saas/tenant.ts`
- `src/app/api/app/reviews/route.ts:6` → `src/product/saas/tenant.ts`
- `src/app/api/app/settings/route.ts:4` → `src/product/saas/tenant.ts`
- `src/app/api/app/sms-receptionist/route.ts:4` → `src/product/saas/tenant.ts`
- `src/app/api/app/switch-organization/route.ts:4` → `src/product/saas/ids.ts`
- `src/app/api/app/switch-organization/route.ts:5` → `src/product/saas/runtime.ts`
- `src/app/api/app/switch-organization/route.ts:6` → `src/product/saas/tenant.ts`
- `src/app/api/app/switch-organization/route.ts:11` → `src/product/saas/auth/admin-jwt.ts`
- `src/app/api/app/switch-organization/route.ts:15` → `src/product/saas/auth/refresh-token.ts`
- `src/app/api/app/switch-organization/route.ts:16` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/app/switch-organization/route.ts:17` → `src/product/saas/auth/session-token.ts`
- `src/app/api/app/team/technicians/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/app/timeline/route.ts:2` → `src/product/saas/tenant.ts`
- `src/app/api/app/website-leads/route.ts:2` → `src/product/saas/tenant.ts`
- `src/app/api/app/website-services/route.ts:7` → `src/product/saas/tenant.ts`

## API - app → Product - scheduling

[[API - app]] → [[Product - scheduling]] (4 imports)

- `src/app/api/app/bookings/route.ts:7` → `src/product/scheduling/http.ts`
- `src/app/api/app/bookings/route.ts:8` → `src/product/scheduling/runtime.ts`
- `src/app/api/app/team/technicians/route.ts:6` → `src/product/scheduling/runtime.ts`
- `src/app/api/app/team/technicians/route.ts:7` → `src/product/scheduling/service.ts`

## API - app → Product - security

[[API - app]] → [[Product - security]] (22 imports)

- `src/app/api/app/api-keys/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/bookings/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/contracts/[id]/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/contracts/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/crm-webhooks/[id]/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/crm-webhooks/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/email-automation/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/inbox/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/pipeline/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/quotes/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/receptionist/voice/challenge/route.ts:5` → `src/product/security/access.ts`
- `src/app/api/app/receptionist/voice/clone/route.ts:6` → `src/product/security/access.ts`
- `src/app/api/app/receptionist/voice/preview/route.ts:5` → `src/product/security/access.ts`
- `src/app/api/app/receptionist/voice/revoke/route.ts:2` → `src/product/security/access.ts`
- `src/app/api/app/receptionist/voice/route.ts:5` → `src/product/security/access.ts`
- `src/app/api/app/referrals/link/route.ts:6` → `src/product/security/access.ts`
- `src/app/api/app/reviews/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/app/settings/route.ts:27` → `src/product/security/runtime.ts`
- `src/app/api/app/settings/route.ts:28` → `src/product/security/hooks.ts`
- `src/app/api/app/sms-receptionist/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/app/team/technicians/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/app/website-services/route.ts:6` → `src/product/security/access.ts`

## API - app → Product - starter

[[API - app]] → [[Product - starter]] (7 imports)

- `src/app/api/app/api-keys/route.ts:8` → `src/product/starter/runtime.ts`
- `src/app/api/app/inbox/route.ts:7` → `src/product/starter/runtime.ts`
- `src/app/api/app/inbox/route.ts:8` → `src/product/starter/org-context.ts`
- `src/app/api/app/quotes/route.ts:7` → `src/product/starter/runtime.ts`
- `src/app/api/app/quotes/route.ts:8` → `src/product/starter/org-context.ts`
- `src/app/api/app/settings/route.ts:3` → `src/product/starter/qualification.ts`
- `src/app/api/app/website-leads/route.ts:3` → `src/product/starter/runtime.ts`

## API - app → Product - website-services

[[API - app]] → [[Product - website-services]] (3 imports)

- `src/app/api/app/website-services/route.ts:11` → `src/product/website-services/model.ts`
- `src/app/api/app/website-services/route.ts:12` → `src/product/website-services/notify.ts`
- `src/app/api/app/website-services/route.ts:13` → `src/product/website-services/runtime.ts`

## API - app → Shared libraries

[[API - app]] → [[Shared libraries]] (33 imports)

- `src/app/api/app/api-keys/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/api-keys/route.ts:4` → `src/lib/rate-limit-response.ts`
- `src/app/api/app/bookings/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/contracts/[id]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/contracts/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/crm-webhooks/[id]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/crm-webhooks/[id]/route.ts:6` → `src/lib/safe-url.ts`
- `src/app/api/app/crm-webhooks/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/crm-webhooks/route.ts:6` → `src/lib/safe-url.ts`
- `src/app/api/app/email-automation/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/gmail/callback/route.ts:2` → `src/lib/id.ts`
- `src/app/api/app/gmail/messages/[id]/read/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/inbox/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/pipeline/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/quotes/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/receptionist/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:2` → `src/lib/rate-limit-response.ts`
- `src/app/api/app/receptionist/voice/_shared.ts:3` → `src/lib/rate-limit-policy.ts`
- `src/app/api/app/receptionist/voice/challenge/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/app/receptionist/voice/clone/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/app/receptionist/voice/preview/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/app/receptionist/voice/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/app/referrals/link/route.ts:2` → `src/lib/rate-limit-response.ts`
- `src/app/api/app/reviews/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/reviews/route.ts:3` → `src/lib/safe-url.ts`
- `src/app/api/app/settings/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/sms-receptionist/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/switch-organization/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/team/technicians/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/app/team/technicians/route.ts:8` → `src/lib/plans.ts`
- `src/app/api/app/website-services/route.ts:3` → `src/lib/rate-limit-response.ts`
- `src/app/api/app/website-services/route.ts:4` → `src/lib/request-body.ts`
- `src/app/api/app/website-services/route.ts:5` → `src/lib/validation/website-request.ts`

## API - auth → Product - saas

[[API - auth]] → [[Product - saas]] (35 imports)

- `src/app/api/auth/account-recovery/route.ts:7` → `src/product/saas/auth/account-recovery.ts`
- `src/app/api/auth/account-recovery/route.ts:8` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/admin-token/route.ts:2` → `src/product/saas/auth/admin-jwt.ts`
- `src/app/api/auth/admin-token/route.ts:8` → `src/product/saas/platform-admin.ts`
- `src/app/api/auth/admin-token/route.ts:9` → `src/product/saas/tenant.ts`
- `src/app/api/auth/callback/route.ts:6` → `src/product/saas/auth/login-preview.ts`
- `src/app/api/auth/callback/route.ts:7` → `src/product/saas/auth/login-confirmation.ts`
- `src/app/api/auth/callback/route.ts:8` → `src/product/saas/auth/magic-link.ts`
- `src/app/api/auth/callback/route.ts:9` → `src/product/saas/auth/return-path.ts`
- `src/app/api/auth/callback/route.ts:10` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/change-password/route.ts:6` → `src/product/saas/auth/password-auth.ts`
- `src/app/api/auth/change-password/route.ts:7` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/change-password/route.ts:8` → `src/product/saas/tenant.ts`
- `src/app/api/auth/forgot-password/route.ts:7` → `src/product/saas/auth/password-auth.ts`
- `src/app/api/auth/forgot-password/route.ts:8` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/logout/route.ts:2` → `src/product/saas/auth/refresh-token.ts`
- `src/app/api/auth/logout/route.ts:3` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/logout/route.ts:7` → `src/product/saas/auth/session-token.ts`
- `src/app/api/auth/logout/route.ts:8` → `src/product/saas/runtime.ts`
- `src/app/api/auth/logout/route.ts:9` → `src/product/saas/tenant.ts`
- `src/app/api/auth/magic-link/route.ts:7` → `src/product/saas/auth/magic-link.ts`
- `src/app/api/auth/magic-link/route.ts:8` → `src/product/saas/auth/site-origin.ts`
- `src/app/api/auth/password-login/route.ts:7` → `src/product/saas/auth/password-auth.ts`
- `src/app/api/auth/password-login/route.ts:8` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/refresh/route.ts:5` → `src/product/saas/auth/refresh-token.ts`
- `src/app/api/auth/refresh/route.ts:6` → `src/product/saas/auth/return-path.ts`
- `src/app/api/auth/refresh/route.ts:10` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/refresh/route.ts:18` → `src/product/saas/auth/session-token.ts`
- `src/app/api/auth/session/route.ts:2` → `src/product/saas/auth/account-destination.ts`
- `src/app/api/auth/session/route.ts:3` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/session/route.ts:7` → `src/product/saas/auth/session-token.ts`
- `src/app/api/auth/set-password/check/route.ts:7` → `src/product/saas/auth/password-auth.ts`
- `src/app/api/auth/set-password/check/route.ts:8` → `src/product/saas/auth/route-helpers.ts`
- `src/app/api/auth/set-password/route.ts:7` → `src/product/saas/auth/password-auth.ts`
- `src/app/api/auth/set-password/route.ts:8` → `src/product/saas/auth/route-helpers.ts`

## API - auth → Product - security

[[API - auth]] → [[Product - security]] (2 imports)

- `src/app/api/auth/admin-token/route.ts:10` → `src/product/security/runtime.ts`
- `src/app/api/auth/logout/route.ts:34` → `src/product/security/hooks.ts`

## API - auth → Shared libraries

[[API - auth]] → [[Shared libraries]] (33 imports)

- `src/app/api/auth/account-recovery/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/auth/account-recovery/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/account-recovery/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/account-recovery/route.ts:6` → `src/lib/request-body.ts`
- `src/app/api/auth/callback/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/auth/callback/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/callback/route.ts:5` → `src/lib/request-body.ts`
- `src/app/api/auth/change-password/route.ts:3` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/change-password/route.ts:4` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/change-password/route.ts:5` → `src/lib/request-body.ts`
- `src/app/api/auth/forgot-password/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/auth/forgot-password/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/forgot-password/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/forgot-password/route.ts:6` → `src/lib/request-body.ts`
- `src/app/api/auth/magic-link/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/auth/magic-link/route.ts:4` → `src/lib/rate-limit.ts`
- `src/app/api/auth/magic-link/route.ts:5` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/magic-link/route.ts:6` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/password-login/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/auth/password-login/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/password-login/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/password-login/route.ts:6` → `src/lib/request-body.ts`
- `src/app/api/auth/refresh/route.ts:2` → `src/lib/rate-limit.ts`
- `src/app/api/auth/refresh/route.ts:3` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/refresh/route.ts:4` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/set-password/check/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/auth/set-password/check/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/set-password/check/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/set-password/check/route.ts:6` → `src/lib/request-body.ts`
- `src/app/api/auth/set-password/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/auth/set-password/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/auth/set-password/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/auth/set-password/route.ts:6` → `src/lib/request-body.ts`

## API - automations → Product - sms-automation

[[API - automations]] → [[Product - sms-automation]] (1 imports)

- `src/app/api/automations/tick/route.ts:3` → `src/product/sms-automation/runtime.ts`

## API - automations → Shared libraries

[[API - automations]] → [[Shared libraries]] (1 imports)

- `src/app/api/automations/tick/route.ts:2` → `src/lib/ops-auth.ts`

## API - billing → Product - saas

[[API - billing]] → [[Product - saas]] (7 imports)

- `src/app/api/billing/checkout/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/billing/checkout/route.ts:4` → `src/product/saas/stripe-checkout.ts`
- `src/app/api/billing/overage-invoices/tick/route.ts:3` → `src/product/saas/overage-invoicing.ts`
- `src/app/api/billing/portal/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/billing/portal/route.ts:4` → `src/product/saas/stripe-portal.ts`
- `src/app/api/billing/usage-overage/route.ts:3` → `src/product/saas/tenant.ts`
- `src/app/api/billing/usage-overage/route.ts:4` → `src/product/saas/usage-metering.ts`

## API - billing → Product - security

[[API - billing]] → [[Product - security]] (3 imports)

- `src/app/api/billing/checkout/route.ts:10` → `src/product/security/hooks.ts`
- `src/app/api/billing/portal/route.ts:11` → `src/product/security/hooks.ts`
- `src/app/api/billing/usage-overage/route.ts:11` → `src/product/security/hooks.ts`

## API - billing → Shared libraries

[[API - billing]] → [[Shared libraries]] (9 imports)

- `src/app/api/billing/checkout/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/billing/checkout/route.ts:8` → `src/lib/csrf.ts`
- `src/app/api/billing/checkout/route.ts:9` → `src/lib/rate-limit-response.ts`
- `src/app/api/billing/overage-invoices/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/billing/portal/route.ts:8` → `src/lib/request-body.ts`
- `src/app/api/billing/portal/route.ts:9` → `src/lib/csrf.ts`
- `src/app/api/billing/portal/route.ts:10` → `src/lib/rate-limit-response.ts`
- `src/app/api/billing/usage-overage/route.ts:9` → `src/lib/request-body.ts`
- `src/app/api/billing/usage-overage/route.ts:10` → `src/lib/csrf.ts`

## API - book-audit → Shared libraries

[[API - book-audit]] → [[Shared libraries]] (13 imports)

- `src/app/api/book-audit/notifications/tick/route.ts:3` → `src/lib/book-audit-notifications.ts`
- `src/app/api/book-audit/notifications/tick/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/book-audit/notifications/tick/route.ts:10` → `src/lib/request-body.ts`
- `src/app/api/book-audit/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/book-audit/route.ts:4` → `src/lib/validation/book-audit.ts`
- `src/app/api/book-audit/route.ts:5` → `src/lib/rate-limit.ts`
- `src/app/api/book-audit/route.ts:6` → `src/lib/rate-limit-policy.ts`
- `src/app/api/book-audit/route.ts:7` → `src/lib/rate-limit-response.ts`
- `src/app/api/book-audit/route.ts:8` → `src/lib/turnstile.ts`
- `src/app/api/book-audit/route.ts:9` → `src/lib/errors.ts`
- `src/app/api/book-audit/route.ts:10` → `src/lib/book-audit-leads.ts`
- `src/app/api/book-audit/route.ts:14` → `src/lib/config.ts`
- `src/app/api/book-audit/route.ts:20` → `src/lib/book-audit-notifications.ts`

## API - businesses → Product - account-export

[[API - businesses]] → [[Product - account-export]] (2 imports)

- `src/app/api/businesses/[id]/account/export/route.ts:7` → `src/product/account-export/archive.ts`
- `src/app/api/businesses/[id]/account/export/route.ts:8` → `src/product/account-export/sources.ts`

## API - businesses → Product - crm

[[API - businesses]] → [[Product - crm]] (12 imports)

- `src/app/api/businesses/[id]/account/profile/route.ts:8` → `src/product/crm/phone.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/route.ts:4` → `src/product/crm/phone.ts`
- `src/app/api/businesses/[id]/appointments/route.ts:4` → `src/product/crm/phone.ts`
- `src/app/api/businesses/[id]/conversations/[conversationId]/route.ts:4` → `src/product/crm/runtime.ts`
- `src/app/api/businesses/[id]/conversations/route.ts:2` → `src/product/crm/runtime.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/messages/route.ts:6` → `src/product/crm/runtime.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/route.ts:4` → `src/product/crm/runtime.ts`
- `src/app/api/businesses/[id]/leads/route.ts:4` → `src/product/crm/phone.ts`
- `src/app/api/businesses/[id]/leads/route.ts:5` → `src/product/crm/record-quality.ts`
- `src/app/api/businesses/[id]/leads/route.ts:7` → `src/product/crm/runtime.ts`
- `src/app/api/businesses/[id]/leads/route.ts:8` → `src/product/crm/types.ts`
- `src/app/api/businesses/[id]/leads/simulate/route.ts:2` → `src/product/crm/runtime.ts`

## API - businesses → Product - demo

[[API - businesses]] → [[Product - demo]] (1 imports)

- `src/app/api/businesses/[id]/route.ts:6` → `src/product/demo/business-service.ts`

## API - businesses → Product - launch

[[API - businesses]] → [[Product - launch]] (1 imports)

- `src/app/api/businesses/[id]/feedback/route.ts:5` → `src/product/launch/runtime.ts`

## API - businesses → Product - missed-call

[[API - businesses]] → [[Product - missed-call]] (5 imports)

- `src/app/api/businesses/[id]/_shared.ts:3` → `src/product/missed-call/runtime.ts`
- `src/app/api/businesses/[id]/_shared.ts:4` → `src/product/missed-call/types.ts`
- `src/app/api/businesses/[id]/ai-receptionist/activate/route.ts:5` → `src/product/missed-call/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/deactivate/route.ts:5` → `src/product/missed-call/runtime.ts`
- `src/app/api/businesses/[id]/calls/route.ts:1` → `src/product/missed-call/runtime.ts`

## API - businesses → Product - notifications

[[API - businesses]] → [[Product - notifications]] (29 imports)

- `src/app/api/businesses/[id]/escalation-rules/route.ts:4` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/escalation-rules/route.ts:5` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/escalation-rules/route.ts:6` → `src/product/notifications/types.ts`
- `src/app/api/businesses/[id]/escalation-rules/route.ts:7` → `src/product/notifications/service.ts`
- `src/app/api/businesses/[id]/notification-history/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notification-history/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notification-preferences/route.ts:4` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notification-preferences/route.ts:5` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notification-preferences/route.ts:6` → `src/product/notifications/templates.ts`
- `src/app/api/businesses/[id]/notification-preferences/route.ts:7` → `src/product/notifications/preferences.ts`
- `src/app/api/businesses/[id]/notification-preferences/route.ts:11` → `src/product/notifications/types.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/acknowledge/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/acknowledge/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/acknowledge/route.ts:4` → `src/product/notifications/service.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/read/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/read/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/read/route.ts:4` → `src/product/notifications/service.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notifications/[notificationId]/route.ts:4` → `src/product/notifications/service.ts`
- `src/app/api/businesses/[id]/notifications/read-all/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/read-all/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notifications/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/route.ts:3` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notifications/test/route.ts:5` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/test/route.ts:6` → `src/product/notifications/runtime.ts`
- `src/app/api/businesses/[id]/notifications/test/route.ts:7` → `src/product/notifications/types.ts`
- `src/app/api/businesses/[id]/notifications/unread-count/route.ts:2` → `src/product/notifications/access.ts`
- `src/app/api/businesses/[id]/notifications/unread-count/route.ts:3` → `src/product/notifications/runtime.ts`

## API - businesses → Product - privacy

[[API - businesses]] → [[Product - privacy]] (2 imports)

- `src/app/api/businesses/[id]/privacy/route.ts:7` → `src/product/privacy/runtime.ts`
- `src/app/api/businesses/[id]/privacy/route.ts:11` → `src/product/privacy/settings.ts`

## API - businesses → Product - receptionist

[[API - businesses]] → [[Product - receptionist]] (46 imports)

- `src/app/api/businesses/[id]/account/deletion-request/route.ts:4` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:4` → `src/product/receptionist/plan-limits.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:5` → `src/product/receptionist/profile.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:11` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/activate/route.ts:2` → `src/product/receptionist/profile-service.ts`
- `src/app/api/businesses/[id]/ai-receptionist/activate/route.ts:3` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/calls/[callId]/route.ts:2` → `src/product/receptionist/call-history-view.ts`
- `src/app/api/businesses/[id]/ai-receptionist/calls/[callId]/route.ts:3` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/calls/route.ts:1` → `src/product/receptionist/call-history.ts`
- `src/app/api/businesses/[id]/ai-receptionist/calls/route.ts:3` → `src/product/receptionist/call-history-view.ts`
- `src/app/api/businesses/[id]/ai-receptionist/calls/route.ts:8` → `src/product/receptionist/diagnostics.ts`
- `src/app/api/businesses/[id]/ai-receptionist/calls/route.ts:9` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/deactivate/route.ts:2` → `src/product/receptionist/profile-service.ts`
- `src/app/api/businesses/[id]/ai-receptionist/deactivate/route.ts:3` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/route.ts:2` → `src/product/receptionist/call-history.ts`
- `src/app/api/businesses/[id]/ai-receptionist/route.ts:5` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/app/api/businesses/[id]/ai-receptionist/route.ts:9` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:4` → `src/product/receptionist/business-test.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:8` → `src/product/receptionist/plan-limits.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:9` → `src/product/receptionist/profile.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:10` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/appointment-settings/route.ts:3` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/app/api/businesses/[id]/appointment-settings/route.ts:4` → `src/product/receptionist/appointment-sim.ts`
- `src/app/api/businesses/[id]/appointment-settings/route.ts:9` → `src/product/receptionist/profile.ts`
- `src/app/api/businesses/[id]/appointment-settings/route.ts:10` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/call-routing/route.ts:3` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/app/api/businesses/[id]/call-routing/route.ts:4` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/calls/[callId]/events/route.ts:2` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/calls/[callId]/route.ts:2` → `src/product/receptionist/plan-limits.ts`
- `src/app/api/businesses/[id]/calls/[callId]/route.ts:3` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/calls/route.ts:2` → `src/product/receptionist/call-feed.ts`
- `src/app/api/businesses/[id]/calls/route.ts:3` → `src/product/receptionist/call-history-view.ts`
- `src/app/api/businesses/[id]/calls/route.ts:4` → `src/product/receptionist/diagnostics.ts`
- `src/app/api/businesses/[id]/calls/route.ts:6` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/calls/route.ts:7` → `src/product/receptionist/types.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:5` → `src/product/receptionist/plan-limits.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:6` → `src/product/receptionist/profile.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:7` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/knowledge/route.ts:3` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/app/api/businesses/[id]/knowledge/route.ts:4` → `src/product/receptionist/profile.ts`
- `src/app/api/businesses/[id]/knowledge/route.ts:5` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/phone-settings/route.ts:10` → `src/product/receptionist/profile.ts`
- `src/app/api/businesses/[id]/phone-settings/route.ts:11` → `src/product/receptionist/runtime.ts`
- `src/app/api/businesses/[id]/phone-settings/route.ts:12` → `src/product/receptionist/plan-limits.ts`
- `src/app/api/businesses/[id]/transfer-settings/route.ts:3` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/app/api/businesses/[id]/transfer-settings/route.ts:4` → `src/product/receptionist/runtime.ts`

## API - businesses → Product - reliability

[[API - businesses]] → [[Product - reliability]] (1 imports)

- `src/app/api/businesses/[id]/fallback-settings/route.ts:6` → `src/product/reliability/runtime.ts`

## API - businesses → Product - saas

[[API - businesses]] → [[Product - saas]] (18 imports)

- `src/app/api/businesses/[id]/_shared.ts:5` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/_shared.ts:6` → `src/product/saas/tenant.ts`
- `src/app/api/businesses/[id]/_shared.ts:7` → `src/product/saas/types.ts`
- `src/app/api/businesses/[id]/_shared.ts:8` → `src/product/saas/entitlements.ts`
- `src/app/api/businesses/[id]/account/deletion-request/route.ts:5` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/account/export/route.ts:3` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/account/profile/route.ts:7` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:12` → `src/product/saas/entitlements.ts`
- `src/app/api/businesses/[id]/ai-receptionist/activate/route.ts:4` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/deactivate/route.ts:4` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:11` → `src/product/saas/tenant.ts`
- `src/app/api/businesses/[id]/calendar/calcom/route.ts:16` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/fallback-settings/route.ts:5` → `src/product/saas/tenant.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/route.ts:6` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/privacy/requests/route.ts:6` → `src/product/saas/tenant.ts`
- `src/app/api/businesses/[id]/route.ts:7` → `src/product/saas/runtime.ts`
- `src/app/api/businesses/[id]/route.ts:8` → `src/product/saas/tenant.ts`
- `src/app/api/businesses/[id]/route.ts:12` → `src/product/saas/entitlements.ts`

## API - businesses → Product - scheduling

[[API - businesses]] → [[Product - scheduling]] (48 imports)

- `src/app/api/businesses/[id]/appointments/[appointmentId]/approve/route.ts:2` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/approve/route.ts:3` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/approve/route.ts:4` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/cancel/route.ts:4` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/cancel/route.ts:5` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/cancel/route.ts:6` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/reschedule/route.ts:4` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/reschedule/route.ts:5` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/reschedule/route.ts:6` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/route.ts:5` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/route.ts:6` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/route.ts:7` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/appointments/route.ts:5` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/appointments/route.ts:6` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/appointments/route.ts:7` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/appointments/test/route.ts:4` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/appointments/test/route.ts:5` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/appointments/test/route.ts:6` → `src/product/scheduling/service.ts`
- `src/app/api/businesses/[id]/availability/route.ts:4` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/availability/route.ts:5` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/availability/route.ts:6` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/availability/route.ts:7` → `src/product/scheduling/types.ts`
- `src/app/api/businesses/[id]/calendar/calcom/route.ts:2` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/calendar/calcom/route.ts:3` → `src/product/scheduling/calcom/connection.ts`
- `src/app/api/businesses/[id]/calendar/calcom/route.ts:12` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/calendar/calendars/route.ts:4` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/calendar/calendars/route.ts:5` → `src/product/scheduling/availability.ts`
- `src/app/api/businesses/[id]/calendar/calendars/route.ts:9` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/calendar/calendars/route.ts:13` → `src/product/scheduling/service.ts`
- `src/app/api/businesses/[id]/calendar/connect/route.ts:2` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/calendar/connect/route.ts:3` → `src/product/scheduling/availability.ts`
- `src/app/api/businesses/[id]/calendar/connect/route.ts:7` → `src/product/scheduling/google.ts`
- `src/app/api/businesses/[id]/calendar/disconnect/route.ts:2` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/calendar/disconnect/route.ts:3` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/calendar/status/route.ts:2` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/calendar/status/route.ts:3` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/calendar/status/route.ts:7` → `src/product/scheduling/availability.ts`
- `src/app/api/businesses/[id]/calendar/status/route.ts:8` → `src/product/scheduling/google.ts`
- `src/app/api/businesses/[id]/calendar/sync/route.ts:4` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/calendar/sync/route.ts:5` → `src/product/scheduling/availability.ts`
- `src/app/api/businesses/[id]/calendar/sync/route.ts:9` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/calendar/sync/route.ts:13` → `src/product/scheduling/service.ts`
- `src/app/api/businesses/[id]/route.ts:9` → `src/product/scheduling/http.ts`
- `src/app/api/businesses/[id]/route.ts:10` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/route.ts:11` → `src/product/scheduling/slots.ts`
- `src/app/api/businesses/[id]/service-types/route.ts:5` → `src/product/scheduling/access.ts`
- `src/app/api/businesses/[id]/service-types/route.ts:6` → `src/product/scheduling/runtime.ts`
- `src/app/api/businesses/[id]/service-types/route.ts:7` → `src/product/scheduling/service.ts`

## API - businesses → Product - security

[[API - businesses]] → [[Product - security]] (35 imports)

- `src/app/api/businesses/[id]/_shared.ts:86` → `src/product/security/hooks.ts`
- `src/app/api/businesses/[id]/account/deletion-request/route.ts:6` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/account/deletion-request/route.ts:7` → `src/product/security/hooks.ts`
- `src/app/api/businesses/[id]/account/export/route.ts:2` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/account/export/route.ts:5` → `src/product/security/hooks.ts`
- `src/app/api/businesses/[id]/account/lifecycle/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/account/lifecycle/route.ts:5` → `src/product/security/hooks.ts`
- `src/app/api/businesses/[id]/account/profile/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/account/profile/route.ts:6` → `src/product/security/hooks.ts`
- `src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/route.ts:2` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/route.ts:3` → `src/product/security/hooks.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:3` → `src/product/security/permissions.ts`
- `src/app/api/businesses/[id]/conversations/[conversationId]/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/diagnostics/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/fallback-settings/route.ts:3` → `src/product/security/permissions.ts`
- `src/app/api/businesses/[id]/feedback/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/messages/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/leads/route.ts:6` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/phone-settings/route.ts:3` → `src/product/security/permissions.ts`
- `src/app/api/businesses/[id]/privacy/requests/route.ts:4` → `src/product/security/service.ts`
- `src/app/api/businesses/[id]/privacy/requests/route.ts:5` → `src/product/security/runtime.ts`
- `src/app/api/businesses/[id]/privacy/route.ts:3` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/route.ts:3` → `src/product/security/permissions.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:7` → `src/product/security/service.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:8` → `src/product/security/runtime.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:9` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/security/route.ts:2` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/security/route.ts:3` → `src/product/security/runtime.ts`
- `src/app/api/businesses/[id]/security/sessions/[sessionId]/route.ts:3` → `src/product/security/service.ts`
- `src/app/api/businesses/[id]/security/sessions/[sessionId]/route.ts:4` → `src/product/security/runtime.ts`
- `src/app/api/businesses/[id]/security/sessions/[sessionId]/route.ts:5` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/messages/route.ts:4` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/route.ts:2` → `src/product/security/access.ts`
- `src/app/api/businesses/[id]/support/tickets/route.ts:4` → `src/product/security/access.ts`

## API - businesses → Product - sms-automation

[[API - businesses]] → [[Product - sms-automation]] (32 imports)

- `src/app/api/businesses/[id]/automation-history/route.ts:2` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automation-history/route.ts:3` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automation-history/route.ts:4` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automation-jobs/[jobId]/cancel/route.ts:2` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automation-jobs/[jobId]/cancel/route.ts:3` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automation-jobs/[jobId]/cancel/route.ts:7` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automation-jobs/route.ts:2` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automation-jobs/route.ts:3` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automation-jobs/route.ts:4` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automation-templates/[templateId]/route.ts:4` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automation-templates/[templateId]/route.ts:5` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automation-templates/[templateId]/route.ts:9` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automation-templates/route.ts:4` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automation-templates/route.ts:5` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automation-templates/route.ts:6` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automation-templates/route.ts:7` → `src/product/sms-automation/types.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/activate/route.ts:2` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/activate/route.ts:3` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/activate/route.ts:7` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/deactivate/route.ts:2` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/deactivate/route.ts:3` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/deactivate/route.ts:7` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/route.ts:4` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/route.ts:5` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/route.ts:9` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/test/route.ts:5` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/test/route.ts:6` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/test/route.ts:7` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automations/route.ts:4` → `src/product/sms-automation/access.ts`
- `src/app/api/businesses/[id]/automations/route.ts:5` → `src/product/sms-automation/http.ts`
- `src/app/api/businesses/[id]/automations/route.ts:6` → `src/product/sms-automation/runtime.ts`
- `src/app/api/businesses/[id]/automations/route.ts:7` → `src/product/sms-automation/types.ts`

## API - businesses → Product - support

[[API - businesses]] → [[Product - support]] (17 imports)

- `src/app/api/businesses/[id]/account/deletion-request/route.ts:8` → `src/product/support/runtime.ts`
- `src/app/api/businesses/[id]/account/deletion-request/route.ts:9` → `src/product/support/access.ts`
- `src/app/api/businesses/[id]/account/export/route.ts:4` → `src/product/support/access.ts`
- `src/app/api/businesses/[id]/account/lifecycle/route.ts:6` → `src/product/support/runtime.ts`
- `src/app/api/businesses/[id]/account/lifecycle/route.ts:7` → `src/product/support/access.ts`
- `src/app/api/businesses/[id]/account/profile/route.ts:5` → `src/product/support/access.ts`
- `src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/route.ts:4` → `src/product/support/access.ts`
- `src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/route.ts:5` → `src/product/support/errors.ts`
- `src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/route.ts:6` → `src/product/support/runtime.ts`
- `src/app/api/businesses/[id]/diagnostics/route.ts:5` → `src/product/support/errors.ts`
- `src/app/api/businesses/[id]/diagnostics/route.ts:6` → `src/product/support/diagnostics.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/messages/route.ts:5` → `src/product/support/service.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/messages/route.ts:6` → `src/product/support/runtime.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/route.ts:3` → `src/product/support/service.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/route.ts:4` → `src/product/support/runtime.ts`
- `src/app/api/businesses/[id]/support/tickets/route.ts:5` → `src/product/support/service.ts`
- `src/app/api/businesses/[id]/support/tickets/route.ts:6` → `src/product/support/runtime.ts`

## API - businesses → Product - telephony

[[API - businesses]] → [[Product - telephony]] (12 imports)

- `src/app/api/businesses/[id]/ai-call-handling/route.ts:13` → `src/product/telephony/ai-call-handling-service.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:19` → `src/product/telephony/livekit-handoff.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:20` → `src/product/telephony/number-routing-check.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:21` → `src/product/telephony/phone-settings.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:22` → `src/product/telephony/types.ts`
- `src/app/api/businesses/[id]/calls/[callId]/events/route.ts:3` → `src/product/telephony/runtime.ts`
- `src/app/api/businesses/[id]/calls/[callId]/route.ts:4` → `src/product/telephony/runtime.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:8` → `src/product/telephony/live-test.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:15` → `src/product/telephony/live-test-instructions.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:16` → `src/product/telephony/live-test-store.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:23` → `src/product/telephony/runtime.ts`
- `src/app/api/businesses/[id]/phone-settings/route.ts:4` → `src/product/telephony/phone-settings.ts`

## API - businesses → Shared libraries

[[API - businesses]] → [[Shared libraries]] (56 imports)

- `src/app/api/businesses/[id]/_shared.ts:2` → `src/lib/admin-auth.ts`
- `src/app/api/businesses/[id]/account/deletion-request/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/account/export/route.ts:6` → `src/lib/rate-limit-response.ts`
- `src/app/api/businesses/[id]/account/lifecycle/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/account/profile/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/ai-call-handling/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/ai-receptionist/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/ai-receptionist/route.ts:4` → `src/lib/api-error.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/ai-receptionist/test/route.ts:3` → `src/lib/rate-limit-response.ts`
- `src/app/api/businesses/[id]/appointment-settings/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/cancel/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/reschedule/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/appointments/[appointmentId]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/appointments/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/appointments/test/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/automation-templates/[templateId]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/automation-templates/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/test/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/automations/[automationId]/test/route.ts:3` → `src/lib/rate-limit-response.ts`
- `src/app/api/businesses/[id]/automations/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/availability/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/calendar/calendars/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/calendar/sync/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/call-routing/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/calls/test/route.ts:3` → `src/lib/rate-limit-response.ts`
- `src/app/api/businesses/[id]/conversations/[conversationId]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/diagnostics/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/escalation-rules/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/fallback-settings/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/feedback/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/knowledge/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/messages/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/messages/route.ts:5` → `src/lib/environment.ts`
- `src/app/api/businesses/[id]/leads/[leadId]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/leads/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/notification-preferences/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/notifications/test/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/notifications/test/route.ts:3` → `src/lib/rate-limit-response.ts`
- `src/app/api/businesses/[id]/phone-settings/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/privacy/requests/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/privacy/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/route.ts:5` → `src/lib/admin-auth.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:4` → `src/lib/rate-limit.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:5` → `src/lib/rate-limit-policy.ts`
- `src/app/api/businesses/[id]/security/mfa/route.ts:6` → `src/lib/rate-limit-response.ts`
- `src/app/api/businesses/[id]/security/sessions/[sessionId]/route.ts:2` → `src/lib/api-error.ts`
- `src/app/api/businesses/[id]/service-types/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/service-types/route.ts:4` → `src/lib/id.ts`
- `src/app/api/businesses/[id]/support/tickets/[ticketId]/messages/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/support/tickets/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/businesses/[id]/transfer-settings/route.ts:1` → `src/lib/request-body.ts`

## API - calendar → Product - scheduling

[[API - calendar]] → [[Product - scheduling]] (6 imports)

- `src/app/api/calendar/google/tick/route.ts:3` → `src/product/scheduling/runtime.ts`
- `src/app/api/calendar/oauth/callback/route.ts:2` → `src/product/scheduling/gcal/client.ts`
- `src/app/api/calendar/oauth/callback/route.ts:3` → `src/product/scheduling/google.ts`
- `src/app/api/calendar/oauth/callback/route.ts:10` → `src/product/scheduling/runtime.ts`
- `src/app/api/calendar/oauth/callback/route.ts:14` → `src/product/scheduling/access.ts`
- `src/app/api/calendar/oauth/callback/route.ts:15` → `src/product/scheduling/availability.ts`

## API - calendar → Shared libraries

[[API - calendar]] → [[Shared libraries]] (1 imports)

- `src/app/api/calendar/google/tick/route.ts:2` → `src/lib/ops-auth.ts`

## API - client-error → Shared libraries

[[API - client-error]] → [[Shared libraries]] (5 imports)

- `src/app/api/client-error/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/client-error/route.ts:5` → `src/lib/errors.ts`
- `src/app/api/client-error/route.ts:6` → `src/lib/rate-limit.ts`
- `src/app/api/client-error/route.ts:7` → `src/lib/rate-limit-policy.ts`
- `src/app/api/client-error/route.ts:8` → `src/lib/rate-limit-response.ts`

## API - email → Product - email-automation

[[API - email]] → [[Product - email-automation]] (2 imports)

- `src/app/api/email/unsubscribe/route.ts:2` → `src/product/email-automation/runtime.ts`
- `src/app/api/email/unsubscribe/route.ts:3` → `src/product/email-automation/unsubscribe.ts`

## API - email → Product - saas

[[API - email]] → [[Product - saas]] (1 imports)

- `src/app/api/email/unsubscribe/route.ts:4` → `src/product/saas/tenant.ts`

## API - gmail → Product - gmail

[[API - gmail]] → [[Product - gmail]] (2 imports)

- `src/app/api/gmail/sync/tick/route.ts:3` → `src/product/gmail/runtime.ts`
- `src/app/api/gmail/sync/tick/route.ts:4` → `src/product/gmail/cron-auth.ts`

## API - gmail → Shared libraries

[[API - gmail]] → [[Shared libraries]] (1 imports)

- `src/app/api/gmail/sync/tick/route.ts:2` → `src/lib/ops-auth.ts`

## API - growth → Product - agent-tools

[[API - growth]] → [[Product - agent-tools]] (2 imports)

- `src/app/api/growth/live-demo/route.ts:10` → `src/product/agent-tools/agents/live-demo.ts`
- `src/app/api/growth/owner-briefing/tick/route.ts:3` → `src/product/agent-tools/agents/owner-briefing.ts`

## API - growth → Product - crm

[[API - growth]] → [[Product - crm]] (1 imports)

- `src/app/api/growth/reactivation/tick/route.ts:3` → `src/product/crm/reactivation-service.ts`

## API - growth → Product - email-automation

[[API - growth]] → [[Product - email-automation]] (1 imports)

- `src/app/api/growth/email/tick/route.ts:3` → `src/product/email-automation/runtime.ts`

## API - growth → Product - growth

[[API - growth]] → [[Product - growth]] (4 imports)

- `src/app/api/growth/contract-renewals/tick/route.ts:3` → `src/product/growth/index.ts`
- `src/app/api/growth/crm/tick/route.ts:3` → `src/product/growth/index.ts`
- `src/app/api/growth/reminders/tick/route.ts:3` → `src/product/growth/index.ts`
- `src/app/api/growth/reviews/tick/route.ts:3` → `src/product/growth/index.ts`

## API - growth → Product - saas

[[API - growth]] → [[Product - saas]] (1 imports)

- `src/app/api/growth/owner-briefing/tick/route.ts:4` → `src/product/saas/runtime.ts`

## API - growth → Product - starter

[[API - growth]] → [[Product - starter]] (3 imports)

- `src/app/api/growth/contract-renewals/tick/route.ts:4` → `src/product/starter/org-context.ts`
- `src/app/api/growth/reminders/tick/route.ts:4` → `src/product/starter/org-context.ts`
- `src/app/api/growth/reviews/tick/route.ts:4` → `src/product/starter/org-context.ts`

## API - growth → Shared libraries

[[API - growth]] → [[Shared libraries]] (9 imports)

- `src/app/api/growth/contract-renewals/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/growth/crm/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/growth/email/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/growth/live-demo/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/growth/live-demo/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/growth/owner-briefing/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/growth/reactivation/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/growth/reminders/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/growth/reviews/tick/route.ts:2` → `src/lib/ops-auth.ts`

## API - health → Product - missed-call

[[API - health]] → [[Product - missed-call]] (2 imports)

- `src/app/api/health/route.ts:17` → `src/product/missed-call/client-config.ts`
- `src/app/api/health/route.ts:22` → `src/product/missed-call/store.ts`

## API - health → Product - receptionist

[[API - health]] → [[Product - receptionist]] (1 imports)

- `src/app/api/health/route.ts:23` → `src/product/receptionist/runtime.ts`

## API - health → Shared libraries

[[API - health]] → [[Shared libraries]] (5 imports)

- `src/app/api/health/route.ts:2` → `src/lib/config.ts`
- `src/app/api/health/route.ts:14` → `src/lib/ops-auth.ts`
- `src/app/api/health/route.ts:15` → `src/lib/production-safety.ts`
- `src/app/api/health/route.ts:16` → `src/lib/security-warnings.ts`
- `src/app/api/health/route.ts:21` → `src/lib/postgres-pool.ts`

## API - help → Product - support

[[API - help]] → [[Product - support]] (2 imports)

- `src/app/api/help/articles/[id]/route.ts:2` → `src/product/support/help.ts`
- `src/app/api/help/articles/route.ts:2` → `src/product/support/help.ts`

## API - installations → Product - installations

[[API - installations]] → [[Product - installations]] (2 imports)

- `src/app/api/installations/verify/route.ts:5` → `src/product/installations/model.ts`
- `src/app/api/installations/verify/route.ts:6` → `src/product/installations/registry.ts`

## API - installations → Shared libraries

[[API - installations]] → [[Shared libraries]] (2 imports)

- `src/app/api/installations/verify/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/installations/verify/route.ts:4` → `src/lib/rate-limit-response.ts`

## API - missed-call → Product - missed-call

[[API - missed-call]] → [[Product - missed-call]] (10 imports)

- `src/app/api/missed-call/escalations/tick/route.ts:4` → `src/product/missed-call/runtime.ts`
- `src/app/api/missed-call/leads/[id]/route.ts:10` → `src/product/missed-call/crm.ts`
- `src/app/api/missed-call/leads/[id]/route.ts:11` → `src/product/missed-call/runtime.ts`
- `src/app/api/missed-call/leads/route.ts:8` → `src/product/missed-call/runtime.ts`
- `src/app/api/missed-call/ops/link-organization/route.ts:10` → `src/product/missed-call/runtime.ts`
- `src/app/api/missed-call/ops/provision-number/route.ts:10` → `src/product/missed-call/runtime.ts`
- `src/app/api/missed-call/ops/provision-number/route.ts:12` → `src/product/missed-call/number-provisioning.ts`
- `src/app/api/missed-call/ops/provision-number/route.ts:16` → `src/product/missed-call/provision-organization.ts`
- `src/app/api/missed-call/retention/tick/route.ts:5` → `src/product/missed-call/retention.ts`
- `src/app/api/missed-call/sandbox/route.ts:6` → `src/product/missed-call/runtime.ts`

## API - missed-call → Product - privacy

[[API - missed-call]] → [[Product - privacy]] (1 imports)

- `src/app/api/missed-call/retention/tick/route.ts:6` → `src/product/privacy/retention.ts`

## API - missed-call → Product - referrals

[[API - missed-call]] → [[Product - referrals]] (2 imports)

- `src/app/api/missed-call/ops/provision-organization/route.ts:11` → `src/product/referrals/code.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:12` → `src/product/referrals/billing-hooks.ts`

## API - missed-call → Product - saas

[[API - missed-call]] → [[Product - saas]] (7 imports)

- `src/app/api/missed-call/ops/link-organization/route.ts:11` → `src/product/saas/runtime.ts`
- `src/app/api/missed-call/ops/provision-number/route.ts:11` → `src/product/saas/runtime.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:13` → `src/product/saas/runtime.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:14` → `src/product/saas/store.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:15` → `src/product/saas/entitlements.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:16` → `src/product/saas/auth/magic-link.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:17` → `src/product/saas/auth/site-origin.ts`

## API - missed-call → Product - sms-receptionist

[[API - missed-call]] → [[Product - sms-receptionist]] (1 imports)

- `src/app/api/missed-call/escalations/tick/route.ts:7` → `src/product/sms-receptionist/inbox-runtime.ts`

## API - missed-call → Shared libraries

[[API - missed-call]] → [[Shared libraries]] (19 imports)

- `src/app/api/missed-call/escalations/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/escalations/tick/route.ts:3` → `src/lib/config.ts`
- `src/app/api/missed-call/escalations/tick/route.ts:5` → `src/lib/postgres-pool.ts`
- `src/app/api/missed-call/escalations/tick/route.ts:6` → `src/lib/postgres-pool.ts`
- `src/app/api/missed-call/leads/[id]/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/missed-call/leads/[id]/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/leads/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/ops/link-organization/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/missed-call/ops/link-organization/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/ops/provision-number/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/missed-call/ops/provision-number/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/missed-call/ops/provision-organization/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/retention/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/missed-call/retention/tick/route.ts:3` → `src/lib/config.ts`
- `src/app/api/missed-call/retention/tick/route.ts:4` → `src/lib/postgres-pool.ts`
- `src/app/api/missed-call/sandbox/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/missed-call/sandbox/route.ts:4` → `src/lib/environment.ts`
- `src/app/api/missed-call/sandbox/route.ts:5` → `src/lib/ops-auth.ts`

## API - monitoring → Product - reliability

[[API - monitoring]] → [[Product - reliability]] (4 imports)

- `src/app/api/monitoring/ingest/route.ts:5` → `src/product/reliability/runtime.ts`
- `src/app/api/monitoring/ingest/route.ts:6` → `src/product/reliability/types.ts`
- `src/app/api/monitoring/tick/route.ts:4` → `src/product/reliability/runtime.ts`
- `src/app/api/monitoring/watch/route.ts:5` → `src/product/reliability/runtime.ts`

## API - monitoring → Shared libraries

[[API - monitoring]] → [[Shared libraries]] (8 imports)

- `src/app/api/monitoring/ingest/route.ts:3` → `src/lib/postgres-pool.ts`
- `src/app/api/monitoring/ingest/route.ts:4` → `src/lib/safe-compare.ts`
- `src/app/api/monitoring/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/monitoring/tick/route.ts:3` → `src/lib/api-error.ts`
- `src/app/api/monitoring/tick/route.ts:5` → `src/lib/safe-compare.ts`
- `src/app/api/monitoring/watch/route.ts:2` → `src/lib/api-error.ts`
- `src/app/api/monitoring/watch/route.ts:3` → `src/lib/ops-auth.ts`
- `src/app/api/monitoring/watch/route.ts:4` → `src/lib/safe-compare.ts`

## API - notifications → Product - notifications

[[API - notifications]] → [[Product - notifications]] (4 imports)

- `src/app/api/notifications/daily-summary/tick/route.ts:3` → `src/product/notifications/job-auth.ts`
- `src/app/api/notifications/daily-summary/tick/route.ts:4` → `src/product/notifications/runtime.ts`
- `src/app/api/notifications/tick/route.ts:3` → `src/product/notifications/job-auth.ts`
- `src/app/api/notifications/tick/route.ts:4` → `src/product/notifications/runtime.ts`

## API - notifications → Shared libraries

[[API - notifications]] → [[Shared libraries]] (2 imports)

- `src/app/api/notifications/daily-summary/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/notifications/tick/route.ts:2` → `src/lib/ops-auth.ts`

## API - ops → Product - demo

[[API - ops]] → [[Product - demo]] (1 imports)

- `src/app/api/ops/demo/reset/route.ts:12` → `src/product/demo/reset-demo-data.ts`

## API - ops → Shared libraries

[[API - ops]] → [[Shared libraries]] (3 imports)

- `src/app/api/ops/demo/reset/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/ops/demo/reset/route.ts:4` → `src/lib/environment.ts`
- `src/app/api/ops/demo/reset/route.ts:5` → `src/lib/ops-auth.ts`

## API - receptionist → Product - missed-call

[[API - receptionist]] → [[Product - missed-call]] (2 imports)

- `src/app/api/receptionist/ops/profile/route.ts:10` → `src/product/missed-call/runtime.ts`
- `src/app/api/receptionist/tick/route.ts:5` → `src/product/missed-call/twilio.ts`

## API - receptionist → Product - receptionist

[[API - receptionist]] → [[Product - receptionist]] (21 imports)

- `src/app/api/receptionist/agent-config/route.ts:8` → `src/product/receptionist/agent-config.ts`
- `src/app/api/receptionist/agent-config/route.ts:9` → `src/product/receptionist/diagnostics.ts`
- `src/app/api/receptionist/agent-config/route.ts:10` → `src/product/receptionist/inactive-line.ts`
- `src/app/api/receptionist/agent-config/route.ts:11` → `src/product/receptionist/custom-voice/agent-voice.ts`
- `src/app/api/receptionist/agent-config/route.ts:12` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/api/receptionist/agent-config/route.ts:13` → `src/product/receptionist/runtime.ts`
- `src/app/api/receptionist/agent/appointments/route.ts:2` → `src/product/receptionist/agent-api.ts`
- `src/app/api/receptionist/agent/availability/route.ts:2` → `src/product/receptionist/agent-api.ts`
- `src/app/api/receptionist/agent/book/route.ts:2` → `src/product/receptionist/agent-api.ts`
- `src/app/api/receptionist/agent/report/route.ts:2` → `src/product/receptionist/agent-api.ts`
- `src/app/api/receptionist/calls/[id]/route.ts:8` → `src/product/receptionist/runtime.ts`
- `src/app/api/receptionist/calls/route.ts:8` → `src/product/receptionist/runtime.ts`
- `src/app/api/receptionist/demo/route.ts:6` → `src/product/receptionist/demo.ts`
- `src/app/api/receptionist/ops/profile/route.ts:11` → `src/product/receptionist/profile-service.ts`
- `src/app/api/receptionist/ops/profile/route.ts:12` → `src/product/receptionist/runtime.ts`
- `src/app/api/receptionist/sandbox/route.ts:6` → `src/product/receptionist/runtime.ts`
- `src/app/api/receptionist/sandbox/route.ts:7` → `src/product/receptionist/types.ts`
- `src/app/api/receptionist/sandbox/route.ts:8` → `src/product/receptionist/voice.ts`
- `src/app/api/receptionist/tick/route.ts:6` → `src/product/receptionist/notification-retry.ts`
- `src/app/api/receptionist/tick/route.ts:7` → `src/product/receptionist/notifications.ts`
- `src/app/api/receptionist/tick/route.ts:8` → `src/product/receptionist/runtime.ts`

## API - receptionist → Product - saas

[[API - receptionist]] → [[Product - saas]] (2 imports)

- `src/app/api/receptionist/agent-config/route.ts:14` → `src/product/saas/runtime.ts`
- `src/app/api/receptionist/ops/profile/route.ts:13` → `src/product/saas/runtime.ts`

## API - receptionist → Product - telephony

[[API - receptionist]] → [[Product - telephony]] (1 imports)

- `src/app/api/receptionist/agent-config/route.ts:15` → `src/product/telephony/caller-policy.ts`

## API - receptionist → Shared libraries

[[API - receptionist]] → [[Shared libraries]] (18 imports)

- `src/app/api/receptionist/agent-config/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/receptionist/calls/[id]/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/receptionist/calls/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/receptionist/demo/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/receptionist/demo/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/receptionist/demo/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/receptionist/demo/voice/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/receptionist/demo/voice/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/receptionist/demo/voice/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/receptionist/demo/voice/route.ts:6` → `src/lib/demo-voice.ts`
- `src/app/api/receptionist/ops/profile/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/receptionist/ops/profile/route.ts:4` → `src/lib/ops-auth.ts`
- `src/app/api/receptionist/sandbox/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/receptionist/sandbox/route.ts:4` → `src/lib/environment.ts`
- `src/app/api/receptionist/sandbox/route.ts:5` → `src/lib/ops-auth.ts`
- `src/app/api/receptionist/tick/route.ts:2` → `src/lib/ops-auth.ts`
- `src/app/api/receptionist/tick/route.ts:3` → `src/lib/business-notifications.ts`
- `src/app/api/receptionist/tick/route.ts:4` → `src/lib/postgres-pool.ts`

## API - referrals → Shared libraries

[[API - referrals]] → [[Shared libraries]] (8 imports)

- `src/app/api/referrals/submit/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/referrals/submit/route.ts:4` → `src/lib/rate-limit.ts`
- `src/app/api/referrals/submit/route.ts:5` → `src/lib/rate-limit-policy.ts`
- `src/app/api/referrals/submit/route.ts:6` → `src/lib/rate-limit-response.ts`
- `src/app/api/referrals/submit/route.ts:7` → `src/lib/turnstile.ts`
- `src/app/api/referrals/submit/route.ts:8` → `src/lib/config.ts`
- `src/app/api/referrals/submit/route.ts:13` → `src/lib/email.ts`
- `src/app/api/referrals/submit/route.ts:14` → `src/lib/validation/referral-submission.ts`

## API - scheduling → Product - scheduling

[[API - scheduling]] → [[Product - scheduling]] (1 imports)

- `src/app/api/scheduling/reconcile/route.ts:7` → `src/product/scheduling/runtime.ts`

## API - scheduling → Shared libraries

[[API - scheduling]] → [[Shared libraries]] (1 imports)

- `src/app/api/scheduling/reconcile/route.ts:2` → `src/lib/ops-auth.ts`

## API - starter → Product - starter

[[API - starter]] → [[Product - starter]] (2 imports)

- `src/app/api/starter/quotes/tick/route.ts:3` → `src/product/starter/org-context.ts`
- `src/app/api/starter/quotes/tick/route.ts:4` → `src/product/starter/org-context.ts`

## API - starter → Shared libraries

[[API - starter]] → [[Shared libraries]] (1 imports)

- `src/app/api/starter/quotes/tick/route.ts:2` → `src/lib/ops-auth.ts`

## API - twilio → Product - crm

[[API - twilio]] → [[Product - crm]] (3 imports)

- `src/app/api/twilio/sms/status/route.ts:31` → `src/product/crm/runtime.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:4` → `src/product/crm/phone.ts`
- `src/app/api/twilio/voice/status/route.ts:145` → `src/product/crm/bridge.ts`

## API - twilio → Product - missed-call

[[API - twilio]] → [[Product - missed-call]] (11 imports)

- `src/app/api/twilio/sms/inbound/route.ts:2` → `src/product/missed-call/twilio-webhook-auth.ts`
- `src/app/api/twilio/sms/inbound/route.ts:3` → `src/product/missed-call/runtime.ts`
- `src/app/api/twilio/sms/status/route.ts:2` → `src/product/missed-call/runtime.ts`
- `src/app/api/twilio/sms/status/route.ts:3` → `src/product/missed-call/twilio-webhook-auth.ts`
- `src/app/api/twilio/voice/inbound/route.ts:2` → `src/product/missed-call/runtime.ts`
- `src/app/api/twilio/voice/inbound/route.ts:3` → `src/product/missed-call/twilio-webhook-auth.ts`
- `src/app/api/twilio/voice/inbound/route.ts:4` → `src/product/missed-call/technicians.ts`
- `src/app/api/twilio/voice/inbound/route.ts:10` → `src/product/missed-call/types.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:5` → `src/product/missed-call/twilio-webhook-auth.ts`
- `src/app/api/twilio/voice/status/route.ts:2` → `src/product/missed-call/runtime.ts`
- `src/app/api/twilio/voice/status/route.ts:3` → `src/product/missed-call/twilio-webhook-auth.ts`

## API - twilio → Product - notifications

[[API - twilio]] → [[Product - notifications]] (1 imports)

- `src/app/api/twilio/sms/status/route.ts:83` → `src/product/notifications/runtime.ts`

## API - twilio → Product - receptionist

[[API - twilio]] → [[Product - receptionist]] (5 imports)

- `src/app/api/twilio/voice/receptionist/[step]/route.ts:6` → `src/product/receptionist/diagnostics.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:11` → `src/product/receptionist/runtime.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:12` → `src/product/receptionist/status-recorder.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:13` → `src/product/receptionist/types.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:14` → `src/product/receptionist/voice.ts`

## API - twilio → Product - reliability

[[API - twilio]] → [[Product - reliability]] (1 imports)

- `src/app/api/twilio/voice/receptionist/[step]/route.ts:188` → `src/product/reliability/hooks.ts`

## API - twilio → Product - saas

[[API - twilio]] → [[Product - saas]] (6 imports)

- `src/app/api/twilio/sms/inbound/route.ts:4` → `src/product/saas/runtime.ts`
- `src/app/api/twilio/sms/status/route.ts:30` → `src/product/saas/runtime.ts`
- `src/app/api/twilio/voice/inbound/route.ts:8` → `src/product/saas/runtime.ts`
- `src/app/api/twilio/voice/inbound/route.ts:9` → `src/product/saas/entitlements.ts`
- `src/app/api/twilio/voice/status/route.ts:101` → `src/product/saas/runtime.ts`
- `src/app/api/twilio/voice/status/route.ts:102` → `src/product/saas/entitlements.ts`

## API - twilio → Product - sms-automation

[[API - twilio]] → [[Product - sms-automation]] (1 imports)

- `src/app/api/twilio/sms/status/route.ts:69` → `src/product/sms-automation/runtime.ts`

## API - twilio → Product - sms-receptionist

[[API - twilio]] → [[Product - sms-receptionist]] (1 imports)

- `src/app/api/twilio/sms/inbound/route.ts:11` → `src/product/sms-receptionist/inbox-runtime.ts`

## API - twilio → Product - starter

[[API - twilio]] → [[Product - starter]] (1 imports)

- `src/app/api/twilio/sms/status/route.ts:47` → `src/product/starter/runtime.ts`

## API - twilio → Product - telephony

[[API - twilio]] → [[Product - telephony]] (5 imports)

- `src/app/api/twilio/voice/receptionist/[step]/route.ts:18` → `src/product/telephony/conversation-relay.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:24` → `src/product/telephony/relay-plan.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:25` → `src/product/telephony/call-events.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:26` → `src/product/telephony/call-timeline.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:30` → `src/product/telephony/runtime.ts`

## API - twilio → Shared libraries

[[API - twilio]] → [[Shared libraries]] (5 imports)

- `src/app/api/twilio/sms/inbound/route.ts:5` → `src/lib/request-body.ts`
- `src/app/api/twilio/sms/inbound/route.ts:6` → `src/lib/after-response.ts`
- `src/app/api/twilio/sms/inbound/route.ts:7` → `src/lib/postgres-pool.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/twilio/voice/receptionist/[step]/route.ts:3` → `src/lib/postgres-pool.ts`

## API - voice → Product - receptionist

[[API - voice]] → [[Product - receptionist]] (4 imports)

- `src/app/api/voice/relay/turn/route.ts:4` → `src/product/receptionist/diagnostics.ts`
- `src/app/api/voice/relay/turn/route.ts:5` → `src/product/receptionist/runtime.ts`
- `src/app/api/voice/socket/route.ts:9` → `src/product/receptionist/runtime.ts`
- `src/app/api/voice/socket/route.ts:10` → `src/product/receptionist/prompts.ts`

## API - voice → Product - telephony

[[API - voice]] → [[Product - telephony]] (4 imports)

- `src/app/api/voice/relay/turn/route.ts:6` → `src/product/telephony/relay-auth.ts`
- `src/app/api/voice/relay/turn/route.ts:10` → `src/product/telephony/relay-plan.ts`
- `src/app/api/voice/relay/turn/route.ts:11` → `src/product/telephony/relay-session.ts`
- `src/app/api/voice/socket/route.ts:5` → `src/product/telephony/conversation-relay.ts`

## API - voice → Shared libraries

[[API - voice]] → [[Shared libraries]] (5 imports)

- `src/app/api/voice/relay/turn/route.ts:2` → `src/lib/postgres-pool.ts`
- `src/app/api/voice/relay/turn/route.ts:3` → `src/lib/request-body.ts`
- `src/app/api/voice/socket/route.ts:1` → `src/lib/request-body.ts`
- `src/app/api/voice/socket/route.ts:3` → `src/lib/environment.ts`
- `src/app/api/voice/socket/route.ts:4` → `src/lib/ops-auth.ts`

## API - webhooks → API - twilio

[[API - webhooks]] → [[API - twilio]] (3 imports)

- `src/app/api/webhooks/twilio/dial-result/route.ts:2` → `src/app/api/twilio/voice/receptionist/[step]/route.ts`
- `src/app/api/webhooks/twilio/status/route.ts:2` → `src/app/api/twilio/voice/receptionist/[step]/route.ts`
- `src/app/api/webhooks/twilio/voice/route.ts:2` → `src/app/api/twilio/voice/receptionist/[step]/route.ts`

## API - webhooks → Product - admin-console

[[API - webhooks]] → [[Product - admin-console]] (1 imports)

- `src/app/api/webhooks/stripe/route.ts:3` → `src/product/admin-console/billing-db.ts`

## API - webhooks → Product - gmail

[[API - webhooks]] → [[Product - gmail]] (4 imports)

- `src/app/api/webhooks/gmail/route.ts:3` → `src/product/gmail/push-auth.ts`
- `src/app/api/webhooks/gmail/route.ts:4` → `src/product/gmail/oauth.ts`
- `src/app/api/webhooks/gmail/route.ts:5` → `src/product/gmail/push.ts`
- `src/app/api/webhooks/gmail/route.ts:6` → `src/product/gmail/runtime.ts`

## API - webhooks → Product - missed-call

[[API - webhooks]] → [[Product - missed-call]] (1 imports)

- `src/app/api/webhooks/twilio/relay-ended/route.ts:3` → `src/product/missed-call/twilio-webhook-auth.ts`

## API - webhooks → Product - receptionist

[[API - webhooks]] → [[Product - receptionist]] (4 imports)

- `src/app/api/webhooks/twilio/relay-ended/route.ts:2` → `src/product/receptionist/diagnostics.ts`
- `src/app/api/webhooks/twilio/relay-ended/route.ts:4` → `src/product/receptionist/runtime.ts`
- `src/app/api/webhooks/twilio/relay-ended/route.ts:5` → `src/product/receptionist/types.ts`
- `src/app/api/webhooks/twilio/relay-ended/route.ts:6` → `src/product/receptionist/voice.ts`

## API - webhooks → Product - referrals

[[API - webhooks]] → [[Product - referrals]] (1 imports)

- `src/app/api/webhooks/stripe/route.ts:14` → `src/product/referrals/billing-hooks.ts`

## API - webhooks → Product - reliability

[[API - webhooks]] → [[Product - reliability]] (1 imports)

- `src/app/api/webhooks/stripe/route.ts:7` → `src/product/reliability/hooks.ts`

## API - webhooks → Product - saas

[[API - webhooks]] → [[Product - saas]] (2 imports)

- `src/app/api/webhooks/stripe/route.ts:9` → `src/product/saas/stripe-billing.ts`
- `src/app/api/webhooks/stripe/route.ts:18` → `src/product/saas/stripe-checkout.ts`

## API - webhooks → Product - scheduling

[[API - webhooks]] → [[Product - scheduling]] (1 imports)

- `src/app/api/webhooks/google-calendar/route.ts:4` → `src/product/scheduling/runtime.ts`

## API - webhooks → Product - security

[[API - webhooks]] → [[Product - security]] (1 imports)

- `src/app/api/webhooks/stripe/route.ts:8` → `src/product/security/stripe-webhook.ts`

## API - webhooks → Product - telephony

[[API - webhooks]] → [[Product - telephony]] (2 imports)

- `src/app/api/webhooks/twilio/relay-ended/route.ts:7` → `src/product/telephony/call-events.ts`
- `src/app/api/webhooks/twilio/relay-ended/route.ts:8` → `src/product/telephony/runtime.ts`

## API - webhooks → Shared libraries

[[API - webhooks]] → [[Shared libraries]] (4 imports)

- `src/app/api/webhooks/gmail/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/webhooks/google-calendar/route.ts:2` → `src/lib/rate-limit.ts`
- `src/app/api/webhooks/google-calendar/route.ts:3` → `src/lib/rate-limit-response.ts`
- `src/app/api/webhooks/stripe/route.ts:2` → `src/lib/request-body.ts`

## API - website-leads → Product - email-automation

[[API - website-leads]] → [[Product - email-automation]] (1 imports)

- `src/app/api/website-leads/route.ts:164` → `src/product/email-automation/runtime.ts`

## API - website-leads → Product - saas

[[API - website-leads]] → [[Product - saas]] (3 imports)

- `src/app/api/website-leads/route.ts:4` → `src/product/saas/ids.ts`
- `src/app/api/website-leads/route.ts:5` → `src/product/saas/runtime.ts`
- `src/app/api/website-leads/route.ts:6` → `src/product/saas/entitlements.ts`

## API - website-leads → Product - starter

[[API - website-leads]] → [[Product - starter]] (3 imports)

- `src/app/api/website-leads/route.ts:10` → `src/product/starter/runtime.ts`
- `src/app/api/website-leads/route.ts:11` → `src/product/starter/org-context.ts`
- `src/app/api/website-leads/route.ts:12` → `src/product/starter/org-context.ts`

## API - website-leads → Shared libraries

[[API - website-leads]] → [[Shared libraries]] (4 imports)

- `src/app/api/website-leads/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/website-leads/route.ts:7` → `src/lib/rate-limit.ts`
- `src/app/api/website-leads/route.ts:8` → `src/lib/rate-limit-policy.ts`
- `src/app/api/website-leads/route.ts:9` → `src/lib/rate-limit-response.ts`

## API - website-requests → Product - saas

[[API - website-requests]] → [[Product - saas]] (1 imports)

- `src/app/api/website-requests/route.ts:12` → `src/product/saas/tenant.ts`

## API - website-requests → Product - website-services

[[API - website-requests]] → [[Product - website-services]] (2 imports)

- `src/app/api/website-requests/route.ts:13` → `src/product/website-services/notify.ts`
- `src/app/api/website-requests/route.ts:14` → `src/product/website-services/runtime.ts`

## API - website-requests → Shared libraries

[[API - website-requests]] → [[Shared libraries]] (7 imports)

- `src/app/api/website-requests/route.ts:2` → `src/lib/request-body.ts`
- `src/app/api/website-requests/route.ts:3` → `src/lib/rate-limit.ts`
- `src/app/api/website-requests/route.ts:4` → `src/lib/rate-limit-policy.ts`
- `src/app/api/website-requests/route.ts:5` → `src/lib/rate-limit-response.ts`
- `src/app/api/website-requests/route.ts:6` → `src/lib/turnstile.ts`
- `src/app/api/website-requests/route.ts:7` → `src/lib/config.ts`
- `src/app/api/website-requests/route.ts:11` → `src/lib/validation/website-request.ts`

## Other source → Localization

[[Other source]] → [[Localization]] (1 imports)

- `src/proxy.ts:13` → `src/i18n/routing.ts`

## Other source → Product - saas

[[Other source]] → [[Product - saas]] (2 imports)

- `src/proxy.ts:15` → `src/product/saas/auth/return-path.ts`
- `src/proxy.ts:16` → `src/product/saas/auth/session-token.ts`

## Other source → Shared libraries

[[Other source]] → [[Shared libraries]] (5 imports)

- `src/proxy.ts:4` → `src/lib/cors.ts`
- `src/proxy.ts:10` → `src/lib/csrf.ts`
- `src/proxy.ts:11` → `src/lib/rate-limit-central.ts`
- `src/proxy.ts:12` → `src/lib/request-body.ts`
- `src/proxy.ts:14` → `src/lib/staging-middleware.ts`

## Product - account-export → Product - crm

[[Product - account-export]] → [[Product - crm]] (1 imports)

- `src/product/account-export/sources.ts:2` → `src/product/crm/runtime.ts`

## Product - account-export → Product - growth

[[Product - account-export]] → [[Product - growth]] (1 imports)

- `src/product/account-export/sources.ts:4` → `src/product/growth/runtime.ts`

## Product - account-export → Product - missed-call

[[Product - account-export]] → [[Product - missed-call]] (1 imports)

- `src/product/account-export/sources.ts:6` → `src/product/missed-call/runtime.ts`

## Product - account-export → Product - receptionist

[[Product - account-export]] → [[Product - receptionist]] (1 imports)

- `src/product/account-export/sources.ts:7` → `src/product/receptionist/runtime.ts`

## Product - account-export → Product - saas

[[Product - account-export]] → [[Product - saas]] (1 imports)

- `src/product/account-export/sources.ts:1` → `src/product/saas/types.ts`

## Product - account-export → Product - scheduling

[[Product - account-export]] → [[Product - scheduling]] (1 imports)

- `src/product/account-export/sources.ts:3` → `src/product/scheduling/runtime.ts`

## Product - account-export → Product - starter

[[Product - account-export]] → [[Product - starter]] (1 imports)

- `src/product/account-export/sources.ts:5` → `src/product/starter/runtime.ts`

## Product - account-export → Product - support

[[Product - account-export]] → [[Product - support]] (1 imports)

- `src/product/account-export/sources.ts:8` → `src/product/support/runtime.ts`

## Product - admin → Product - growth

[[Product - admin]] → [[Product - growth]] (1 imports)

- `src/product/admin/platform-snapshot.ts:108` → `src/product/growth/index.ts`

## Product - admin → Product - missed-call

[[Product - admin]] → [[Product - missed-call]] (1 imports)

- `src/product/admin/platform-snapshot.ts:86` → `src/product/missed-call/runtime.ts`

## Product - admin → Product - receptionist

[[Product - admin]] → [[Product - receptionist]] (1 imports)

- `src/product/admin/platform-snapshot.ts:95` → `src/product/receptionist/runtime.ts`

## Product - admin → Product - reliability

[[Product - admin]] → [[Product - reliability]] (1 imports)

- `src/product/admin/platform-snapshot.ts:127` → `src/product/reliability/runtime.ts`

## Product - admin → Product - saas

[[Product - admin]] → [[Product - saas]] (5 imports)

- `src/product/admin/account-actions.ts:1` → `src/product/saas/types.ts`
- `src/product/admin/platform-snapshot.ts:2` → `src/product/saas/runtime.ts`
- `src/product/admin/platform-snapshot.ts:3` → `src/product/saas/types.ts`
- `src/product/admin/platform-stats.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/admin/platform-stats.ts:3` → `src/product/saas/types.ts`

## Product - admin → Product - security

[[Product - admin]] → [[Product - security]] (1 imports)

- `src/product/admin/platform-snapshot.ts:163` → `src/product/security/runtime.ts`

## Product - admin → Shared libraries

[[Product - admin]] → [[Shared libraries]] (2 imports)

- `src/product/admin/platform-snapshot.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/admin/platform-stats.ts:1` → `src/lib/plans.ts`

## Product - admin-console → Product - crm

[[Product - admin-console]] → [[Product - crm]] (1 imports)

- `src/product/admin-console/businesses.ts:3` → `src/product/crm/phone.ts`

## Product - admin-console → Product - gmail

[[Product - admin-console]] → [[Product - gmail]] (1 imports)

- `src/product/admin-console/businesses.ts:238` → `src/product/gmail/runtime.ts`

## Product - admin-console → Product - missed-call

[[Product - admin-console]] → [[Product - missed-call]] (1 imports)

- `src/product/admin-console/businesses.ts:209` → `src/product/missed-call/runtime.ts`

## Product - admin-console → Product - notifications

[[Product - admin-console]] → [[Product - notifications]] (1 imports)

- `src/product/admin-console/businesses.ts:4` → `src/product/notifications/daily-summary.ts`

## Product - admin-console → Product - receptionist

[[Product - admin-console]] → [[Product - receptionist]] (1 imports)

- `src/product/admin-console/businesses.ts:216` → `src/product/receptionist/runtime.ts`

## Product - admin-console → Product - reliability

[[Product - admin-console]] → [[Product - reliability]] (4 imports)

- `src/product/admin-console/health.ts:1` → `src/product/reliability/service.ts`
- `src/product/admin-console/health.ts:2` → `src/product/reliability/diagnosis.ts`
- `src/product/admin-console/health.ts:9` → `src/product/reliability/types.ts`
- `src/product/admin-console/overview.ts:1` → `src/product/reliability/service.ts`

## Product - admin-console → Product - saas

[[Product - admin-console]] → [[Product - saas]] (9 imports)

- `src/product/admin-console/billing-views.ts:1` → `src/product/saas/store.ts`
- `src/product/admin-console/billing-views.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/admin-console/billing-views.ts:3` → `src/product/saas/types.ts`
- `src/product/admin-console/businesses.ts:5` → `src/product/saas/entitlements.ts`
- `src/product/admin-console/businesses.ts:14` → `src/product/saas/runtime.ts`
- `src/product/admin-console/businesses.ts:15` → `src/product/saas/store.ts`
- `src/product/admin-console/businesses.ts:16` → `src/product/saas/store.ts`
- `src/product/admin-console/businesses.ts:17` → `src/product/saas/types.ts`
- `src/product/admin-console/stripe-admin.ts:3` → `src/product/saas/entitlements.ts`

## Product - admin-console → Product - scheduling

[[Product - admin-console]] → [[Product - scheduling]] (1 imports)

- `src/product/admin-console/businesses.ts:226` → `src/product/scheduling/runtime.ts`

## Product - admin-console → Product - security

[[Product - admin-console]] → [[Product - security]] (3 imports)

- `src/product/admin-console/audit.ts:2` → `src/product/security/audit-changes.ts`
- `src/product/admin-console/audit.ts:3` → `src/product/security/hooks.ts`
- `src/product/admin-console/audit.ts:4` → `src/product/security/store.ts`

## Product - admin-console → Shared libraries

[[Product - admin-console]] → [[Shared libraries]] (4 imports)

- `src/product/admin-console/audit.ts:1` → `src/lib/admin-rbac.ts`
- `src/product/admin-console/businesses.ts:2` → `src/lib/plans.ts`
- `src/product/admin-console/db.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/admin-console/stripe-admin.ts:2` → `src/lib/plans.ts`

## Product - agent-tools → Product - crm

[[Product - agent-tools]] → [[Product - crm]] (2 imports)

- `src/product/agent-tools/agents/caller-classifier.ts:14` → `src/product/crm/runtime.ts`
- `src/product/agent-tools/tools.ts:14` → `src/product/crm/runtime.ts`

## Product - agent-tools → Product - growth

[[Product - agent-tools]] → [[Product - growth]] (1 imports)

- `src/product/agent-tools/agents/owner-briefing.ts:19` → `src/product/growth/index.ts`

## Product - agent-tools → Product - missed-call

[[Product - agent-tools]] → [[Product - missed-call]] (8 imports)

- `src/product/agent-tools/agents/caller-classifier.ts:13` → `src/product/missed-call/call-handling.ts`
- `src/product/agent-tools/agents/live-demo.ts:21` → `src/product/missed-call/runtime.ts`
- `src/product/agent-tools/evals/caller-classifier.evals.ts:8` → `src/product/missed-call/urgency.ts`
- `src/product/agent-tools/evals/caller-classifier.evals.ts:13` → `src/product/missed-call/types.ts`
- `src/product/agent-tools/evals/sms-qualifier.evals.ts:8` → `src/product/missed-call/messaging.ts`
- `src/product/agent-tools/tools.ts:11` → `src/product/missed-call/messaging.ts`
- `src/product/agent-tools/tools.ts:12` → `src/product/missed-call/twilio.ts`
- `src/product/agent-tools/tools.ts:13` → `src/product/missed-call/types.ts`

## Product - agent-tools → Product - notifications

[[Product - agent-tools]] → [[Product - notifications]] (3 imports)

- `src/product/agent-tools/agents/owner-briefing.ts:12` → `src/product/notifications/daily-summary.ts`
- `src/product/agent-tools/tools.ts:15` → `src/product/notifications/runtime.ts`
- `src/product/agent-tools/tools.ts:16` → `src/product/notifications/types.ts`

## Product - agent-tools → Product - saas

[[Product - agent-tools]] → [[Product - saas]] (3 imports)

- `src/product/agent-tools/agents/owner-briefing.ts:17` → `src/product/saas/dashboard-load.ts`
- `src/product/agent-tools/agents/owner-briefing.ts:18` → `src/product/saas/runtime.ts`
- `src/product/agent-tools/agents/owner-briefing.ts:20` → `src/product/saas/types.ts`

## Product - agent-tools → Product - scheduling

[[Product - agent-tools]] → [[Product - scheduling]] (2 imports)

- `src/product/agent-tools/tools.ts:17` → `src/product/scheduling/runtime.ts`
- `src/product/agent-tools/tools.ts:18` → `src/product/scheduling/service.ts`

## Product - agent-tools → Shared libraries

[[Product - agent-tools]] → [[Shared libraries]] (6 imports)

- `src/product/agent-tools/postgres-store.ts:1` → `src/lib/id.ts`
- `src/product/agent-tools/postgres-store.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/agent-tools/runtime.ts:1` → `src/lib/config.ts`
- `src/product/agent-tools/runtime.ts:2` → `src/lib/environment.ts`
- `src/product/agent-tools/store.ts:1` → `src/lib/id.ts`
- `src/product/agent-tools/tools.ts:10` → `src/lib/environment.ts`

## Product - agent-tools → UI components

[[Product - agent-tools]] → [[UI components]] (1 imports)

- `src/product/agent-tools/agents/owner-briefing.ts:11` → `src/components/app/dashboard/format.ts`

## Product - crm → Product - missed-call

[[Product - crm]] → [[Product - missed-call]] (4 imports)

- `src/product/crm/bridge.ts:6` → `src/product/missed-call/types.ts`
- `src/product/crm/reactivation-service.ts:1` → `src/product/missed-call/types.ts`
- `src/product/crm/reactivation-service.ts:93` → `src/product/missed-call/twilio.ts`
- `src/product/crm/reactivation-service.ts:94` → `src/product/missed-call/runtime.ts`

## Product - crm → Product - notifications

[[Product - crm]] → [[Product - notifications]] (1 imports)

- `src/product/crm/bridge.ts:83` → `src/product/notifications/hooks.ts`

## Product - crm → Product - receptionist

[[Product - crm]] → [[Product - receptionist]] (1 imports)

- `src/product/crm/bridge.ts:7` → `src/product/receptionist/types.ts`

## Product - crm → Product - saas

[[Product - crm]] → [[Product - saas]] (3 imports)

- `src/product/crm/bridge.ts:22` → `src/product/saas/runtime.ts`
- `src/product/crm/reactivation-service.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/crm/reactivation-service.ts:91` → `src/product/saas/runtime.ts`

## Product - crm → Product - starter

[[Product - crm]] → [[Product - starter]] (1 imports)

- `src/product/crm/reactivation-service.ts:100` → `src/product/starter/org-context.ts`

## Product - crm → Shared libraries

[[Product - crm]] → [[Shared libraries]] (7 imports)

- `src/product/crm/memory-store.ts:1` → `src/lib/id.ts`
- `src/product/crm/postgres-store.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/crm/postgres-store.ts:2` → `src/lib/id.ts`
- `src/product/crm/record-quality.ts:12` → `src/lib/phone.ts`
- `src/product/crm/runtime.ts:1` → `src/lib/config.ts`
- `src/product/crm/service.ts:1` → `src/lib/id.ts`
- `src/product/crm/service.ts:2` → `src/lib/idempotent-id.ts`

## Product - demo → Product - crm

[[Product - demo]] → [[Product - crm]] (2 imports)

- `src/product/demo/business-service.ts:374` → `src/product/crm/runtime.ts`
- `src/product/demo/business-service.ts:412` → `src/product/crm/runtime.ts`

## Product - demo → Product - growth

[[Product - demo]] → [[Product - growth]] (1 imports)

- `src/product/demo/business-service.ts:2` → `src/product/growth/index.ts`

## Product - demo → Product - missed-call

[[Product - demo]] → [[Product - missed-call]] (4 imports)

- `src/product/demo/business-service.ts:3` → `src/product/missed-call/fixtures.ts`
- `src/product/demo/business-service.ts:4` → `src/product/missed-call/runtime.ts`
- `src/product/demo/reset-demo-data.ts:2` → `src/product/missed-call/fixtures.ts`
- `src/product/demo/reset-demo-data.ts:3` → `src/product/missed-call/runtime.ts`

## Product - demo → Product - receptionist

[[Product - demo]] → [[Product - receptionist]] (1 imports)

- `src/product/demo/business-service.ts:6` → `src/product/receptionist/custom-voice/runtime.ts`

## Product - demo → Product - saas

[[Product - demo]] → [[Product - saas]] (7 imports)

- `src/product/demo/business-service.ts:7` → `src/product/saas/ids.ts`
- `src/product/demo/business-service.ts:8` → `src/product/saas/runtime.ts`
- `src/product/demo/business-service.ts:9` → `src/product/saas/store.ts`
- `src/product/demo/business-service.ts:10` → `src/product/saas/types.ts`
- `src/product/demo/business-service.ts:19` → `src/product/saas/entitlements.ts`
- `src/product/demo/types.ts:1` → `src/product/saas/entitlements.ts`
- `src/product/demo/types.ts:2` → `src/product/saas/types.ts`

## Product - demo → Product - scheduling

[[Product - demo]] → [[Product - scheduling]] (2 imports)

- `src/product/demo/business-service.ts:267` → `src/product/scheduling/runtime.ts`
- `src/product/demo/business-service.ts:309` → `src/product/scheduling/runtime.ts`

## Product - demo → Product - starter

[[Product - demo]] → [[Product - starter]] (1 imports)

- `src/product/demo/business-service.ts:11` → `src/product/starter/index.ts`

## Product - demo → Shared libraries

[[Product - demo]] → [[Shared libraries]] (2 imports)

- `src/product/demo/business-service.ts:5` → `src/lib/postgres-pool.ts`
- `src/product/demo/reset-demo-data.ts:1` → `src/lib/postgres-pool.ts`

## Product - email-automation → Product - growth

[[Product - email-automation]] → [[Product - growth]] (1 imports)

- `src/product/email-automation/runtime.ts:71` → `src/product/growth/index.ts`

## Product - email-automation → Product - missed-call

[[Product - email-automation]] → [[Product - missed-call]] (1 imports)

- `src/product/email-automation/services.ts:2` → `src/product/missed-call/types.ts`

## Product - email-automation → Product - saas

[[Product - email-automation]] → [[Product - saas]] (2 imports)

- `src/product/email-automation/runtime.ts:5` → `src/product/saas/tenant.ts`
- `src/product/email-automation/store.ts:2` → `src/product/saas/store.ts`

## Product - email-automation → Product - starter

[[Product - email-automation]] → [[Product - starter]] (1 imports)

- `src/product/email-automation/runtime.ts:70` → `src/product/starter/org-context.ts`

## Product - email-automation → Shared libraries

[[Product - email-automation]] → [[Shared libraries]] (6 imports)

- `src/product/email-automation/postgres-store.ts:2` → `src/lib/id.ts`
- `src/product/email-automation/runtime.ts:1` → `src/lib/config.ts`
- `src/product/email-automation/services.ts:1` → `src/lib/escape.ts`
- `src/product/email-automation/store.ts:1` → `src/lib/id.ts`
- `src/product/email-automation/template.ts:12` → `src/lib/escape.ts`
- `src/product/email-automation/unsubscribe.ts:7` → `src/lib/base64url.ts`

## Product - gmail → Localization

[[Product - gmail]] → [[Localization]] (1 imports)

- `src/product/gmail/http.ts:2` → `src/i18n/pathname.ts`

## Product - gmail → Product - notifications

[[Product - gmail]] → [[Product - notifications]] (3 imports)

- `src/product/gmail/notifications.ts:2` → `src/product/notifications/types.ts`
- `src/product/gmail/runtime.ts:5` → `src/product/notifications/runtime.ts`
- `src/product/gmail/store.ts:2` → `src/product/notifications/store.ts`

## Product - gmail → Product - saas

[[Product - gmail]] → [[Product - saas]] (1 imports)

- `src/product/gmail/runtime.ts:9` → `src/product/saas/runtime.ts`

## Product - gmail → Product - scheduling

[[Product - gmail]] → [[Product - scheduling]] (1 imports)

- `src/product/gmail/oauth.ts:2` → `src/product/scheduling/crypto.ts`

## Product - gmail → Shared libraries

[[Product - gmail]] → [[Shared libraries]] (9 imports)

- `src/product/gmail/cron-auth.ts:1` → `src/lib/ops-auth.ts`
- `src/product/gmail/cron-auth.ts:2` → `src/lib/safe-compare.ts`
- `src/product/gmail/notifications.ts:1` → `src/lib/id.ts`
- `src/product/gmail/oauth.ts:1` → `src/lib/config.ts`
- `src/product/gmail/postgres-store.ts:1` → `src/lib/id.ts`
- `src/product/gmail/postgres-store.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/gmail/push-auth.ts:2` → `src/lib/config.ts`
- `src/product/gmail/runtime.ts:1` → `src/lib/config.ts`
- `src/product/gmail/store.ts:1` → `src/lib/id.ts`

## Product - growth → Product - missed-call

[[Product - growth]] → [[Product - missed-call]] (2 imports)

- `src/product/growth/index.ts:1` → `src/product/missed-call/twilio.ts`
- `src/product/growth/services.ts:1` → `src/product/missed-call/types.ts`

## Product - growth → Product - saas

[[Product - growth]] → [[Product - saas]] (1 imports)

- `src/product/growth/memory-store.ts:1` → `src/product/saas/ids.ts`

## Product - growth → Product - starter

[[Product - growth]] → [[Product - starter]] (2 imports)

- `src/product/growth/memory-store.ts:2` → `src/product/starter/qualification.ts`
- `src/product/growth/postgres-store.ts:2` → `src/product/starter/qualification.ts`

## Product - growth → Shared libraries

[[Product - growth]] → [[Shared libraries]] (5 imports)

- `src/product/growth/postgres-store.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/growth/runtime.ts:1` → `src/lib/config.ts`
- `src/product/growth/services.ts:2` → `src/lib/idempotent-id.ts`
- `src/product/growth/services.ts:3` → `src/lib/business-notifications.ts`
- `src/product/growth/services.ts:4` → `src/lib/product-crm.ts`

## Product - installations → Shared libraries

[[Product - installations]] → [[Shared libraries]] (3 imports)

- `src/product/installations/gate.ts:1` → `src/lib/no-redirect-fetch.ts`
- `src/product/installations/registry.ts:3` → `src/lib/safe-compare.ts`
- `src/product/installations/registry.ts:4` → `src/lib/postgres-pool.ts`

## Product - launch → Shared libraries

[[Product - launch]] → [[Shared libraries]] (5 imports)

- `src/product/launch/readiness.ts:1` → `src/lib/environment.ts`
- `src/product/launch/runtime.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/launch/runtime.ts:26` → `src/lib/postgres-pool.ts`
- `src/product/launch/service.ts:1` → `src/lib/id.ts`
- `src/product/launch/store.ts:1` → `src/lib/id.ts`

## Product - missed-call → Product - saas

[[Product - missed-call]] → [[Product - saas]] (1 imports)

- `src/product/missed-call/twilio.ts:213` → `src/product/saas/usage-metering.ts`

## Product - missed-call → Product - sms-automation

[[Product - missed-call]] → [[Product - sms-automation]] (1 imports)

- `src/product/missed-call/engine.ts:64` → `src/product/sms-automation/hooks.ts`

## Product - missed-call → Shared libraries

[[Product - missed-call]] → [[Shared libraries]] (10 imports)

- `src/product/missed-call/client-config.ts:2` → `src/lib/environment.ts`
- `src/product/missed-call/client-config.ts:3` → `src/lib/time-zone.ts`
- `src/product/missed-call/crm.ts:9` → `src/lib/id.ts`
- `src/product/missed-call/engine.ts:82` → `src/lib/id.ts`
- `src/product/missed-call/postgres-store.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/missed-call/runtime.ts:6` → `src/lib/config.ts`
- `src/product/missed-call/twilio-webhook-auth.ts:2` → `src/lib/environment.ts`
- `src/product/missed-call/twilio-webhook-auth.ts:3` → `src/lib/request-body.ts`
- `src/product/missed-call/twilio.ts:1` → `src/lib/environment.ts`
- `src/product/missed-call/twilio.ts:2` → `src/lib/rate-limit-policy.ts`

## Product - notifications → Product - missed-call

[[Product - notifications]] → [[Product - missed-call]] (1 imports)

- `src/product/notifications/runtime.ts:8` → `src/product/missed-call/twilio.ts`

## Product - notifications → Product - saas

[[Product - notifications]] → [[Product - saas]] (4 imports)

- `src/product/notifications/access.ts:1` → `src/product/saas/tenant.ts`
- `src/product/notifications/hooks.ts:36` → `src/product/saas/runtime.ts`
- `src/product/notifications/runtime.ts:9` → `src/product/saas/runtime.ts`
- `src/product/notifications/runtime.ts:12` → `src/product/saas/store.ts`

## Product - notifications → Product - scheduling

[[Product - notifications]] → [[Product - scheduling]] (1 imports)

- `src/product/notifications/daily-summary.ts:3` → `src/product/scheduling/slots.ts`

## Product - notifications → Product - security

[[Product - notifications]] → [[Product - security]] (1 imports)

- `src/product/notifications/access.ts:2` → `src/product/security/permissions.ts`

## Product - notifications → Product - sms-automation

[[Product - notifications]] → [[Product - sms-automation]] (2 imports)

- `src/product/notifications/daily-summary.ts:1` → `src/product/sms-automation/window.ts`
- `src/product/notifications/service.ts:2` → `src/product/sms-automation/window.ts`

## Product - notifications → Shared libraries

[[Product - notifications]] → [[Shared libraries]] (8 imports)

- `src/product/notifications/job-auth.ts:2` → `src/lib/ops-auth.ts`
- `src/product/notifications/postgres-store.ts:1` → `src/lib/id.ts`
- `src/product/notifications/postgres-store.ts:9` → `src/lib/postgres-pool.ts`
- `src/product/notifications/runtime.ts:1` → `src/lib/config.ts`
- `src/product/notifications/runtime.ts:6` → `src/lib/business-notifications.ts`
- `src/product/notifications/runtime.ts:7` → `src/lib/environment.ts`
- `src/product/notifications/service.ts:1` → `src/lib/id.ts`
- `src/product/notifications/store.ts:1` → `src/lib/id.ts`

## Product - privacy → Product - security

[[Product - privacy]] → [[Product - security]] (2 imports)

- `src/product/privacy/runtime.ts:2` → `src/product/security/runtime.ts`
- `src/product/privacy/runtime.ts:3` → `src/product/security/store.ts`

## Product - privacy → Shared libraries

[[Product - privacy]] → [[Shared libraries]] (1 imports)

- `src/product/privacy/runtime.ts:1` → `src/lib/postgres-pool.ts`

## Product - qa → Product - reliability

[[Product - qa]] → [[Product - reliability]] (2 imports)

- `src/product/qa/catalog.ts:15` → `src/product/reliability/service.ts`
- `src/product/qa/catalog.ts:16` → `src/product/reliability/store.ts`

## Product - qa → Product - saas

[[Product - qa]] → [[Product - saas]] (1 imports)

- `src/product/qa/catalog.ts:2` → `src/product/saas/entitlements.ts`

## Product - qa → Product - scheduling

[[Product - qa]] → [[Product - scheduling]] (2 imports)

- `src/product/qa/catalog.ts:3` → `src/product/scheduling/store.ts`
- `src/product/qa/catalog.ts:4` → `src/product/scheduling/service.ts`

## Product - qa → Product - security

[[Product - qa]] → [[Product - security]] (4 imports)

- `src/product/qa/catalog.ts:11` → `src/product/security/store.ts`
- `src/product/qa/catalog.ts:12` → `src/product/security/service.ts`
- `src/product/qa/catalog.ts:13` → `src/product/security/guards.ts`
- `src/product/qa/catalog.ts:14` → `src/product/security/stripe-webhook.ts`

## Product - qa → Product - sms-automation

[[Product - qa]] → [[Product - sms-automation]] (2 imports)

- `src/product/qa/catalog.ts:9` → `src/product/sms-automation/store.ts`
- `src/product/qa/catalog.ts:10` → `src/product/sms-automation/service.ts`

## Product - qa → Shared libraries

[[Product - qa]] → [[Shared libraries]] (2 imports)

- `src/product/qa/runtime.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/qa/store.ts:1` → `src/lib/id.ts`

## Product - receptionist → Product - crm

[[Product - receptionist]] → [[Product - crm]] (3 imports)

- `src/product/receptionist/agent-calls.ts:21` → `src/product/crm/phone.ts`
- `src/product/receptionist/call-history.ts:2` → `src/product/crm/phone.ts`
- `src/product/receptionist/runtime.ts:446` → `src/product/crm/bridge.ts`

## Product - receptionist → Product - growth

[[Product - receptionist]] → [[Product - growth]] (2 imports)

- `src/product/receptionist/lead-sync.ts:14` → `src/product/growth/memory-store.ts`
- `src/product/receptionist/runtime.ts:173` → `src/product/growth/index.ts`

## Product - receptionist → Product - missed-call

[[Product - receptionist]] → [[Product - missed-call]] (34 imports)

- `src/product/receptionist/agent-appointments.ts:25` → `src/product/missed-call/types.ts`
- `src/product/receptionist/agent-appointments.ts:26` → `src/product/missed-call/types.ts`
- `src/product/receptionist/agent-appointments.ts:27` → `src/product/missed-call/twilio.ts`
- `src/product/receptionist/agent-calls.ts:19` → `src/product/missed-call/call-handling.ts`
- `src/product/receptionist/agent-calls.ts:20` → `src/product/missed-call/types.ts`
- `src/product/receptionist/agent-config.ts:16` → `src/product/missed-call/call-handling.ts`
- `src/product/receptionist/ai-receptionist-service.ts:6` → `src/product/missed-call/types.ts`
- `src/product/receptionist/brain-rules.ts:40` → `src/product/missed-call/call-handling.ts`
- `src/product/receptionist/business-test.ts:25` → `src/product/missed-call/types.ts`
- `src/product/receptionist/call-feed.ts:17` → `src/product/missed-call/store.ts`
- `src/product/receptionist/call-feed.ts:18` → `src/product/missed-call/types.ts`
- `src/product/receptionist/call-handling.ts:6` → `src/product/missed-call/call-handling.ts`
- `src/product/receptionist/call-session.ts:9` → `src/product/missed-call/call-handling.ts`
- `src/product/receptionist/call-session.ts:10` → `src/product/missed-call/types.ts`
- `src/product/receptionist/config.ts:3` → `src/product/missed-call/client-config.ts`
- `src/product/receptionist/config.ts:4` → `src/product/missed-call/types.ts`
- `src/product/receptionist/config.ts:5` → `src/product/missed-call/urgency.ts`
- `src/product/receptionist/engine.ts:15` → `src/product/missed-call/call-handling.ts`
- `src/product/receptionist/engine.ts:20` → `src/product/missed-call/urgency.ts`
- `src/product/receptionist/engine.ts:21` → `src/product/missed-call/types.ts`
- `src/product/receptionist/notifications.ts:8` → `src/product/missed-call/twilio.ts`
- `src/product/receptionist/notifications.ts:9` → `src/product/missed-call/types.ts`
- `src/product/receptionist/profile-loader.ts:1` → `src/product/missed-call/types.ts`
- `src/product/receptionist/profile-service.ts:7` → `src/product/missed-call/types.ts`
- `src/product/receptionist/profile.ts:17` → `src/product/missed-call/types.ts`
- `src/product/receptionist/roster-phones.ts:1` → `src/product/missed-call/types.ts`
- `src/product/receptionist/runtime.ts:9` → `src/product/missed-call/client-config.ts`
- `src/product/receptionist/runtime.ts:10` → `src/product/missed-call/twilio.ts`
- `src/product/receptionist/runtime.ts:11` → `src/product/missed-call/types.ts`
- `src/product/receptionist/runtime.ts:196` → `src/product/missed-call/runtime.ts`
- `src/product/receptionist/runtime.ts:264` → `src/product/missed-call/runtime.ts`
- `src/product/receptionist/runtime.ts:288` → `src/product/missed-call/twilio.ts`
- `src/product/receptionist/runtime.ts:411` → `src/product/missed-call/runtime.ts`
- `src/product/receptionist/types.ts:13` → `src/product/missed-call/types.ts`

## Product - receptionist → Product - notifications

[[Product - receptionist]] → [[Product - notifications]] (3 imports)

- `src/product/receptionist/agent-calls.ts:186` → `src/product/notifications/hooks.ts`
- `src/product/receptionist/engine.ts:2288` → `src/product/notifications/hooks.ts`
- `src/product/receptionist/outage.ts:31` → `src/product/notifications/hooks.ts`

## Product - receptionist → Product - privacy

[[Product - receptionist]] → [[Product - privacy]] (2 imports)

- `src/product/receptionist/profile-loader.ts:3` → `src/product/privacy/settings.ts`
- `src/product/receptionist/runtime.ts:32` → `src/product/privacy/runtime.ts`

## Product - receptionist → Product - reliability

[[Product - receptionist]] → [[Product - reliability]] (4 imports)

- `src/product/receptionist/engine.ts:225` → `src/product/reliability/hooks.ts`
- `src/product/receptionist/outage.ts:21` → `src/product/reliability/hooks.ts`
- `src/product/receptionist/runtime.ts:354` → `src/product/reliability/hooks.ts`
- `src/product/receptionist/status-recorder.ts:39` → `src/product/reliability/hooks.ts`

## Product - receptionist → Product - saas

[[Product - receptionist]] → [[Product - saas]] (16 imports)

- `src/product/receptionist/ai-receptionist-service.ts:7` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/ai-receptionist-service.ts:8` → `src/product/saas/types.ts`
- `src/product/receptionist/custom-voice/agent-voice.ts:1` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/custom-voice/runtime.ts:5` → `src/product/saas/auth/secret.ts`
- `src/product/receptionist/custom-voice/service.ts:21` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/custom-voice/service.ts:22` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/lead-sync.ts:15` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/lead-sync.ts:16` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/outage.ts:17` → `src/product/saas/runtime.ts`
- `src/product/receptionist/plan-limits.ts:15` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/profile-loader.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/profile-service.ts:8` → `src/product/saas/entitlements.ts`
- `src/product/receptionist/runtime.ts:172` → `src/product/saas/runtime.ts`
- `src/product/receptionist/runtime.ts:195` → `src/product/saas/runtime.ts`
- `src/product/receptionist/runtime.ts:377` → `src/product/saas/runtime.ts`
- `src/product/receptionist/runtime.ts:436` → `src/product/saas/usage-metering.ts`

## Product - receptionist → Product - scheduling

[[Product - receptionist]] → [[Product - scheduling]] (6 imports)

- `src/product/receptionist/agent-appointments.ts:23` → `src/product/scheduling/service.ts`
- `src/product/receptionist/agent-appointments.ts:24` → `src/product/scheduling/types.ts`
- `src/product/receptionist/agent-calls.ts:22` → `src/product/scheduling/address.ts`
- `src/product/receptionist/phone-booking.ts:9` → `src/product/scheduling/service.ts`
- `src/product/receptionist/phone-booking.ts:10` → `src/product/scheduling/types.ts`
- `src/product/receptionist/runtime.ts:371` → `src/product/scheduling/runtime.ts`

## Product - receptionist → Product - sms-automation

[[Product - receptionist]] → [[Product - sms-automation]] (2 imports)

- `src/product/receptionist/booking.ts:9` → `src/product/sms-automation/window.ts`
- `src/product/receptionist/runtime.ts:280` → `src/product/sms-automation/runtime.ts`

## Product - receptionist → Product - starter

[[Product - receptionist]] → [[Product - starter]] (2 imports)

- `src/product/receptionist/lead-sync.ts:17` → `src/product/starter/types.ts`
- `src/product/receptionist/runtime.ts:174` → `src/product/starter/runtime.ts`

## Product - receptionist → Product - telephony

[[Product - receptionist]] → [[Product - telephony]] (7 imports)

- `src/product/receptionist/engine.ts:17` → `src/product/telephony/call-routing.ts`
- `src/product/receptionist/engine.ts:18` → `src/product/telephony/livekit-handoff.ts`
- `src/product/receptionist/engine.ts:19` → `src/product/telephony/caller-policy.ts`
- `src/product/receptionist/profile.ts:23` → `src/product/telephony/phone-settings.ts`
- `src/product/receptionist/profile.ts:35` → `src/product/telephony/ai-call-handling.ts`
- `src/product/receptionist/voice-plans.ts:7` → `src/product/telephony/caller-policy.ts`
- `src/product/receptionist/voice.ts:11` → `src/product/telephony/livekit-handoff.ts`

## Product - receptionist → Shared libraries

[[Product - receptionist]] → [[Shared libraries]] (29 imports)

- `src/product/receptionist/agent-api.ts:13` → `src/lib/ops-auth.ts`
- `src/product/receptionist/agent-api.ts:19` → `src/lib/postgres-pool.ts`
- `src/product/receptionist/agent-calls.ts:17` → `src/lib/id.ts`
- `src/product/receptionist/agent-calls.ts:18` → `src/lib/phone.ts`
- `src/product/receptionist/business-test.ts:11` → `src/lib/base64url.ts`
- `src/product/receptionist/business-test.ts:12` → `src/lib/id.ts`
- `src/product/receptionist/call-history.ts:1` → `src/lib/phone.ts`
- `src/product/receptionist/call-session.ts:7` → `src/lib/id.ts`
- `src/product/receptionist/call-session.ts:8` → `src/lib/phone.ts`
- `src/product/receptionist/config.ts:2` → `src/lib/time-zone.ts`
- `src/product/receptionist/custom-voice/postgres-store.ts:2` → `src/lib/id.ts`
- `src/product/receptionist/custom-voice/postgres-store.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/receptionist/custom-voice/runtime.ts:1` → `src/lib/config.ts`
- `src/product/receptionist/custom-voice/store.ts:1` → `src/lib/id.ts`
- `src/product/receptionist/demo.ts:16` → `src/lib/id.ts`
- `src/product/receptionist/engine.ts:12` → `src/lib/id.ts`
- `src/product/receptionist/engine.ts:13` → `src/lib/phone.ts`
- `src/product/receptionist/notifications.ts:7` → `src/lib/business-notifications.ts`
- `src/product/receptionist/owner-call-alert.ts:10` → `src/lib/business-notifications.ts`
- `src/product/receptionist/owner-call-alert.ts:11` → `src/lib/phone.ts`
- `src/product/receptionist/postgres-store.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/receptionist/profile-store.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/receptionist/runtime.ts:1` → `src/lib/business-notifications.ts`
- `src/product/receptionist/runtime.ts:2` → `src/lib/after-response.ts`
- `src/product/receptionist/runtime.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/receptionist/runtime.ts:4` → `src/lib/config.ts`
- `src/product/receptionist/speech-style.ts:24` → `src/lib/escape.ts`
- `src/product/receptionist/summary.ts:1` → `src/lib/phone.ts`
- `src/product/receptionist/voice.ts:16` → `src/lib/escape.ts`

## Product - referrals → Localization

[[Product - referrals]] → [[Localization]] (1 imports)

- `src/product/referrals/links.ts:1` → `src/i18n/pathname.ts`

## Product - referrals → Product - saas

[[Product - referrals]] → [[Product - saas]] (8 imports)

- `src/product/referrals/billing-hooks.ts:12` → `src/product/saas/plan-catalog.ts`
- `src/product/referrals/directory.ts:10` → `src/product/saas/stripe-key.ts`
- `src/product/referrals/directory.ts:11` → `src/product/saas/store.ts`
- `src/product/referrals/directory.ts:18` → `src/product/saas/plan-catalog.ts`
- `src/product/referrals/model.ts:21` → `src/product/saas/plan-catalog.ts`
- `src/product/referrals/postgres-store.ts:15` → `src/product/saas/plan-catalog.ts`
- `src/product/referrals/runtime.ts:2` → `src/product/saas/runtime.ts`
- `src/product/referrals/service.ts:20` → `src/product/saas/plan-catalog.ts`

## Product - referrals → Shared libraries

[[Product - referrals]] → [[Shared libraries]] (2 imports)

- `src/product/referrals/postgres-store.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/referrals/runtime.ts:1` → `src/lib/postgres-pool.ts`

## Product - reliability → Product - receptionist

[[Product - reliability]] → [[Product - receptionist]] (1 imports)

- `src/product/reliability/probes.ts:2` → `src/product/receptionist/llm.ts`

## Product - reliability → Shared libraries

[[Product - reliability]] → [[Shared libraries]] (17 imports)

- `src/product/reliability/collectors.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/reliability/hooks.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/reliability/incidents.ts:10` → `src/lib/id.ts`
- `src/product/reliability/job-health.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/reliability/job-health.ts:2` → `src/lib/cloudflare-scheduler.ts`
- `src/product/reliability/notify.ts:1` → `src/lib/admin-rbac.ts`
- `src/product/reliability/notify.ts:2` → `src/lib/business-notifications.ts`
- `src/product/reliability/postgres-store.ts:2` → `src/lib/id.ts`
- `src/product/reliability/postgres-store.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/reliability/probes.ts:1` → `src/lib/no-redirect-fetch.ts`
- `src/product/reliability/runtime.ts:1` → `src/lib/config.ts`
- `src/product/reliability/runtime.ts:2` → `src/lib/no-redirect-fetch.ts`
- `src/product/reliability/runtime.ts:6` → `src/lib/postgres-pool.ts`
- `src/product/reliability/runtime.ts:243` → `src/lib/business-notifications.ts`
- `src/product/reliability/store.ts:1` → `src/lib/id.ts`
- `src/product/reliability/watch.ts:1` → `src/lib/id.ts`
- `src/product/reliability/watch.ts:2` → `src/lib/postgres-pool.ts`

## Product - saas → Product - crm

[[Product - saas]] → [[Product - crm]] (1 imports)

- `src/product/saas/dashboard-load.ts:149` → `src/product/crm/runtime.ts`

## Product - saas → Product - demo

[[Product - saas]] → [[Product - demo]] (4 imports)

- `src/product/saas/org-mapping.ts:1` → `src/product/demo/types.ts`
- `src/product/saas/org-mapping.ts:2` → `src/product/demo/types.ts`
- `src/product/saas/types.ts:2` → `src/product/demo/types.ts`
- `src/product/saas/types.ts:3` → `src/product/demo/types.ts`

## Product - saas → Product - growth

[[Product - saas]] → [[Product - growth]] (2 imports)

- `src/product/saas/dashboard-load.ts:264` → `src/product/growth/index.ts`
- `src/product/saas/usage-metering.ts:461` → `src/product/growth/runtime.ts`

## Product - saas → Product - missed-call

[[Product - saas]] → [[Product - missed-call]] (3 imports)

- `src/product/saas/analytics.ts:1` → `src/product/missed-call/types.ts`
- `src/product/saas/dashboard-load.ts:183` → `src/product/missed-call/runtime.ts`
- `src/product/saas/usage-metering.ts:562` → `src/product/missed-call/runtime.ts`

## Product - saas → Product - notifications

[[Product - saas]] → [[Product - notifications]] (1 imports)

- `src/product/saas/dashboard-load.ts:315` → `src/product/notifications/runtime.ts`

## Product - saas → Product - receptionist

[[Product - saas]] → [[Product - receptionist]] (2 imports)

- `src/product/saas/dashboard-load.ts:1` → `src/product/receptionist/call-history.ts`
- `src/product/saas/dashboard-load.ts:97` → `src/product/receptionist/runtime.ts`

## Product - saas → Product - referrals

[[Product - saas]] → [[Product - referrals]] (3 imports)

- `src/product/saas/stripe-billing.ts:5` → `src/product/referrals/billing-hooks.ts`
- `src/product/saas/stripe-checkout.ts:6` → `src/product/referrals/billing-hooks.ts`
- `src/product/saas/stripe-plan-audit.ts:20` → `src/product/referrals/billing-hooks.ts`

## Product - saas → Product - scheduling

[[Product - saas]] → [[Product - scheduling]] (2 imports)

- `src/product/saas/dashboard-load.ts:216` → `src/product/scheduling/runtime.ts`
- `src/product/saas/dashboard-load.ts:217` → `src/product/scheduling/service.ts`

## Product - saas → Product - security

[[Product - saas]] → [[Product - security]] (5 imports)

- `src/product/saas/auth/account-recovery.ts:49` → `src/product/security/hooks.ts`
- `src/product/saas/auth/magic-link.ts:27` → `src/product/security/runtime.ts`
- `src/product/saas/auth/password-auth.ts:126` → `src/product/security/runtime.ts`
- `src/product/saas/auth/refresh-token.ts:39` → `src/product/security/hooks.ts`
- `src/product/saas/tenant.ts:94` → `src/product/security/runtime.ts`

## Product - saas → Shared libraries

[[Product - saas]] → [[Shared libraries]] (24 imports)

- `src/product/saas/auth/mailer.ts:2` → `src/lib/config.ts`
- `src/product/saas/auth/password-auth.ts:5` → `src/lib/after-response.ts`
- `src/product/saas/auth/password-auth.ts:6` → `src/lib/rate-limit-policy.ts`
- `src/product/saas/auth/password-auth.ts:7` → `src/lib/rate-limit.ts`
- `src/product/saas/auth/site-origin.ts:1` → `src/lib/config.ts`
- `src/product/saas/billing-summary.ts:7` → `src/lib/postgres-pool.ts`
- `src/product/saas/entitlements.ts:11` → `src/lib/launch-flags.ts`
- `src/product/saas/entitlements.ts:12` → `src/lib/plan-names.ts`
- `src/product/saas/overage-invoicing.ts:28` → `src/lib/plans.ts`
- `src/product/saas/overage-invoicing.ts:29` → `src/lib/postgres-pool.ts`
- `src/product/saas/plan-catalog.ts:21` → `src/lib/plans.ts`
- `src/product/saas/plan-catalog.ts:22` → `src/lib/plan-names.ts`
- `src/product/saas/platform-admin.ts:1` → `src/lib/admin-rbac.ts`
- `src/product/saas/postgres-store.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/saas/runtime.ts:1` → `src/lib/config.ts`
- `src/product/saas/stripe-billing.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/saas/stripe-checkout.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/saas/stripe-checkout.ts:4` → `src/lib/plans.ts`
- `src/product/saas/stripe-plan-audit.ts:19` → `src/lib/plans.ts`
- `src/product/saas/stripe-portal.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/saas/stripe-portal.ts:3` → `src/lib/config.ts`
- `src/product/saas/usage-metering.ts:14` → `src/lib/postgres-pool.ts`
- `src/product/saas/usage-metering.ts:15` → `src/lib/plans.ts`
- `src/product/saas/usage-metering.ts:462` → `src/lib/business-notifications.ts`

## Product - sales-crm → Shared libraries

[[Product - sales-crm]] → [[Shared libraries]] (2 imports)

- `src/product/sales-crm/service.ts:1` → `src/lib/config.ts`
- `src/product/sales-crm/service.ts:5` → `src/lib/postgres-pool.ts`

## Product - scheduling → Product - crm

[[Product - scheduling]] → [[Product - crm]] (1 imports)

- `src/product/scheduling/runtime.ts:6` → `src/product/crm/runtime.ts`

## Product - scheduling → Product - notifications

[[Product - scheduling]] → [[Product - notifications]] (1 imports)

- `src/product/scheduling/runtime.ts:8` → `src/product/notifications/hooks.ts`

## Product - scheduling → Product - reliability

[[Product - scheduling]] → [[Product - reliability]] (1 imports)

- `src/product/scheduling/service.ts:1017` → `src/product/reliability/hooks.ts`

## Product - scheduling → Product - saas

[[Product - scheduling]] → [[Product - saas]] (9 imports)

- `src/product/scheduling/access.ts:1` → `src/product/saas/entitlements.ts`
- `src/product/scheduling/access.ts:2` → `src/product/saas/runtime.ts`
- `src/product/scheduling/access.ts:3` → `src/product/saas/tenant.ts`
- `src/product/scheduling/availability.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/scheduling/availability.ts:3` → `src/product/saas/runtime.ts`
- `src/product/scheduling/availability.ts:4` → `src/product/saas/types.ts`
- `src/product/scheduling/calcom/connection.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/scheduling/calcom/connection.ts:3` → `src/product/saas/types.ts`
- `src/product/scheduling/runtime.ts:9` → `src/product/saas/runtime.ts`

## Product - scheduling → Product - security

[[Product - scheduling]] → [[Product - security]] (1 imports)

- `src/product/scheduling/access.ts:4` → `src/product/security/permissions.ts`

## Product - scheduling → Product - sms-automation

[[Product - scheduling]] → [[Product - sms-automation]] (2 imports)

- `src/product/scheduling/runtime.ts:10` → `src/product/sms-automation/runtime.ts`
- `src/product/scheduling/slots.ts:2` → `src/product/sms-automation/window.ts`

## Product - scheduling → Shared libraries

[[Product - scheduling]] → [[Shared libraries]] (9 imports)

- `src/product/scheduling/availability.ts:1` → `src/lib/config.ts`
- `src/product/scheduling/calcom/client.ts:2` → `src/lib/no-redirect-fetch.ts`
- `src/product/scheduling/gcal/client.ts:1` → `src/lib/config.ts`
- `src/product/scheduling/postgres-store.ts:1` → `src/lib/id.ts`
- `src/product/scheduling/postgres-store.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/scheduling/runtime.ts:1` → `src/lib/config.ts`
- `src/product/scheduling/service.ts:1` → `src/lib/id.ts`
- `src/product/scheduling/slots.ts:1` → `src/lib/time-zone.ts`
- `src/product/scheduling/store.ts:1` → `src/lib/id.ts`

## Product - security → Product - saas

[[Product - security]] → [[Product - saas]] (6 imports)

- `src/product/security/access.ts:2` → `src/product/saas/tenant.ts`
- `src/product/security/access.ts:3` → `src/product/saas/types.ts`
- `src/product/security/permissions.ts:1` → `src/product/saas/types.ts`
- `src/product/security/runtime.ts:3` → `src/product/saas/runtime.ts`
- `src/product/security/runtime.ts:4` → `src/product/saas/auth/secret.ts`
- `src/product/security/service.ts:14` → `src/product/saas/types.ts`

## Product - security → Product - scheduling

[[Product - security]] → [[Product - scheduling]] (1 imports)

- `src/product/security/service.ts:1` → `src/product/scheduling/crypto.ts`

## Product - security → Shared libraries

[[Product - security]] → [[Shared libraries]] (2 imports)

- `src/product/security/runtime.ts:2` → `src/lib/postgres-pool.ts`
- `src/product/security/store.ts:1` → `src/lib/id.ts`

## Product - sms-automation → Product - crm

[[Product - sms-automation]] → [[Product - crm]] (4 imports)

- `src/product/sms-automation/postgres-store.ts:2` → `src/product/crm/phone.ts`
- `src/product/sms-automation/runtime.ts:6` → `src/product/crm/runtime.ts`
- `src/product/sms-automation/service.ts:10` → `src/product/crm/phone.ts`
- `src/product/sms-automation/store.ts:2` → `src/product/crm/phone.ts`

## Product - sms-automation → Product - missed-call

[[Product - sms-automation]] → [[Product - missed-call]] (9 imports)

- `src/product/sms-automation/hooks.ts:1` → `src/product/missed-call/recovery-switch.ts`
- `src/product/sms-automation/runtime.ts:7` → `src/product/missed-call/runtime.ts`
- `src/product/sms-automation/runtime.ts:8` → `src/product/missed-call/twilio.ts`
- `src/product/sms-automation/service.ts:2` → `src/product/missed-call/call-handling.ts`
- `src/product/sms-automation/service.ts:3` → `src/product/missed-call/messaging.ts`
- `src/product/sms-automation/service.ts:4` → `src/product/missed-call/recovery-switch.ts`
- `src/product/sms-automation/service.ts:8` → `src/product/missed-call/twilio.ts`
- `src/product/sms-automation/service.ts:9` → `src/product/missed-call/types.ts`
- `src/product/sms-automation/status-input.ts:1` → `src/product/missed-call/recovery-switch.ts`

## Product - sms-automation → Product - notifications

[[Product - sms-automation]] → [[Product - notifications]] (1 imports)

- `src/product/sms-automation/runtime.ts:195` → `src/product/notifications/hooks.ts`

## Product - sms-automation → Product - saas

[[Product - sms-automation]] → [[Product - saas]] (3 imports)

- `src/product/sms-automation/access.ts:1` → `src/product/saas/tenant.ts`
- `src/product/sms-automation/hooks.ts:2` → `src/product/saas/runtime.ts`
- `src/product/sms-automation/runtime.ts:9` → `src/product/saas/runtime.ts`

## Product - sms-automation → Product - security

[[Product - sms-automation]] → [[Product - security]] (1 imports)

- `src/product/sms-automation/access.ts:2` → `src/product/security/permissions.ts`

## Product - sms-automation → Product - starter

[[Product - sms-automation]] → [[Product - starter]] (1 imports)

- `src/product/sms-automation/runtime.ts:10` → `src/product/starter/runtime.ts`

## Product - sms-automation → Shared libraries

[[Product - sms-automation]] → [[Shared libraries]] (7 imports)

- `src/product/sms-automation/http.ts:2` → `src/lib/api-error.ts`
- `src/product/sms-automation/http.ts:3` → `src/lib/rate-limit-response.ts`
- `src/product/sms-automation/postgres-store.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/sms-automation/runtime.ts:1` → `src/lib/config.ts`
- `src/product/sms-automation/runtime.ts:5` → `src/lib/environment.ts`
- `src/product/sms-automation/service.ts:1` → `src/lib/id.ts`
- `src/product/sms-automation/store.ts:1` → `src/lib/id.ts`

## Product - sms-receptionist → Product - crm

[[Product - sms-receptionist]] → [[Product - crm]] (3 imports)

- `src/product/sms-receptionist/inbound.ts:5` → `src/product/crm/runtime.ts`
- `src/product/sms-receptionist/runtime.ts:113` → `src/product/crm/runtime.ts`
- `src/product/sms-receptionist/runtime.ts:268` → `src/product/crm/runtime.ts`

## Product - sms-receptionist → Product - missed-call

[[Product - sms-receptionist]] → [[Product - missed-call]] (8 imports)

- `src/product/sms-receptionist/inbound.ts:1` → `src/product/missed-call/runtime.ts`
- `src/product/sms-receptionist/inbound.ts:2` → `src/product/missed-call/messaging.ts`
- `src/product/sms-receptionist/reply.ts:10` → `src/product/missed-call/call-handling.ts`
- `src/product/sms-receptionist/runtime.ts:10` → `src/product/missed-call/runtime.ts`
- `src/product/sms-receptionist/runtime.ts:14` → `src/product/missed-call/twilio.ts`
- `src/product/sms-receptionist/service.ts:22` → `src/product/missed-call/urgency.ts`
- `src/product/sms-receptionist/service.ts:23` → `src/product/missed-call/twilio.ts`
- `src/product/sms-receptionist/service.ts:24` → `src/product/missed-call/types.ts`

## Product - sms-receptionist → Product - notifications

[[Product - sms-receptionist]] → [[Product - notifications]] (1 imports)

- `src/product/sms-receptionist/inbound.ts:147` → `src/product/notifications/hooks.ts`

## Product - sms-receptionist → Product - receptionist

[[Product - sms-receptionist]] → [[Product - receptionist]] (12 imports)

- `src/product/sms-receptionist/reply.ts:11` → `src/product/receptionist/booking.ts`
- `src/product/sms-receptionist/reply.ts:12` → `src/product/receptionist/booking.ts`
- `src/product/sms-receptionist/reply.ts:13` → `src/product/receptionist/types.ts`
- `src/product/sms-receptionist/runtime.ts:7` → `src/product/receptionist/phone-booking.ts`
- `src/product/sms-receptionist/runtime.ts:8` → `src/product/receptionist/llm.ts`
- `src/product/sms-receptionist/runtime.ts:9` → `src/product/receptionist/types.ts`
- `src/product/sms-receptionist/runtime.ts:64` → `src/product/receptionist/runtime.ts`
- `src/product/sms-receptionist/runtime.ts:65` → `src/product/receptionist/profile.ts`
- `src/product/sms-receptionist/runtime.ts:67` → `src/product/receptionist/plan-limits.ts`
- `src/product/sms-receptionist/service.ts:13` → `src/product/receptionist/booking.ts`
- `src/product/sms-receptionist/service.ts:20` → `src/product/receptionist/llm.ts`
- `src/product/sms-receptionist/service.ts:21` → `src/product/receptionist/types.ts`

## Product - sms-receptionist → Product - saas

[[Product - sms-receptionist]] → [[Product - saas]] (5 imports)

- `src/product/sms-receptionist/inbound.ts:3` → `src/product/saas/runtime.ts`
- `src/product/sms-receptionist/inbound.ts:4` → `src/product/saas/entitlements.ts`
- `src/product/sms-receptionist/runtime.ts:18` → `src/product/saas/entitlements.ts`
- `src/product/sms-receptionist/runtime.ts:66` → `src/product/saas/runtime.ts`
- `src/product/sms-receptionist/runtime.ts:111` → `src/product/saas/runtime.ts`

## Product - sms-receptionist → Product - scheduling

[[Product - sms-receptionist]] → [[Product - scheduling]] (1 imports)

- `src/product/sms-receptionist/runtime.ts:125` → `src/product/scheduling/runtime.ts`

## Product - sms-receptionist → Product - sms-automation

[[Product - sms-receptionist]] → [[Product - sms-automation]] (3 imports)

- `src/product/sms-receptionist/inbound.ts:139` → `src/product/sms-automation/runtime.ts`
- `src/product/sms-receptionist/runtime.ts:112` → `src/product/sms-automation/runtime.ts`
- `src/product/sms-receptionist/service.ts:29` → `src/product/sms-automation/window.ts`

## Product - sms-receptionist → Product - starter

[[Product - sms-receptionist]] → [[Product - starter]] (3 imports)

- `src/product/sms-receptionist/inbound.ts:6` → `src/product/starter/runtime.ts`
- `src/product/sms-receptionist/inbound.ts:7` → `src/product/starter/org-context.ts`
- `src/product/sms-receptionist/runtime.ts:114` → `src/product/starter/runtime.ts`

## Product - sms-receptionist → Shared libraries

[[Product - sms-receptionist]] → [[Shared libraries]] (5 imports)

- `src/product/sms-receptionist/inbox-runtime.ts:1` → `src/lib/config.ts`
- `src/product/sms-receptionist/inbox-runtime.ts:6` → `src/lib/postgres-pool.ts`
- `src/product/sms-receptionist/inbox.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/sms-receptionist/runtime.ts:6` → `src/lib/config.ts`
- `src/product/sms-receptionist/service.ts:19` → `src/lib/launch-flags.ts`

## Product - starter → Product - crm

[[Product - starter]] → [[Product - crm]] (1 imports)

- `src/product/starter/services.ts:188` → `src/product/crm/bridge.ts`

## Product - starter → Product - growth

[[Product - starter]] → [[Product - growth]] (2 imports)

- `src/product/starter/org-context.ts:6` → `src/product/growth/runtime.ts`
- `src/product/starter/services.ts:4` → `src/product/growth/memory-store.ts`

## Product - starter → Product - missed-call

[[Product - starter]] → [[Product - missed-call]] (5 imports)

- `src/product/starter/org-context.ts:1` → `src/product/missed-call/twilio.ts`
- `src/product/starter/org-context.ts:2` → `src/product/missed-call/runtime.ts`
- `src/product/starter/services.ts:1` → `src/product/missed-call/types.ts`
- `src/product/starter/services.ts:2` → `src/product/missed-call/messaging.ts`
- `src/product/starter/services.ts:3` → `src/product/missed-call/fixtures.ts`

## Product - starter → Product - saas

[[Product - starter]] → [[Product - saas]] (4 imports)

- `src/product/starter/org-context.ts:3` → `src/product/saas/runtime.ts`
- `src/product/starter/org-context.ts:4` → `src/product/saas/entitlements.ts`
- `src/product/starter/org-context.ts:5` → `src/product/saas/types.ts`
- `src/product/starter/types.ts:1` → `src/product/saas/ids.ts`

## Product - starter → Product - sms-automation

[[Product - starter]] → [[Product - sms-automation]] (3 imports)

- `src/product/starter/services.ts:112` → `src/product/sms-automation/hooks.ts`
- `src/product/starter/services.ts:439` → `src/product/sms-automation/hooks.ts`
- `src/product/starter/services.ts:659` → `src/product/sms-automation/hooks.ts`

## Product - starter → Shared libraries

[[Product - starter]] → [[Shared libraries]] (6 imports)

- `src/product/starter/postgres-store.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/starter/qualification.ts:2` → `src/lib/safe-url.ts`
- `src/product/starter/runtime.ts:1` → `src/lib/config.ts`
- `src/product/starter/services.ts:5` → `src/lib/business-notifications.ts`
- `src/product/starter/services.ts:6` → `src/lib/product-crm.ts`
- `src/product/starter/services.ts:7` → `src/lib/id.ts`

## Product - support → Product - notifications

[[Product - support]] → [[Product - notifications]] (1 imports)

- `src/product/support/runtime.ts:21` → `src/product/notifications/hooks.ts`

## Product - support → Product - reliability

[[Product - support]] → [[Product - reliability]] (1 imports)

- `src/product/support/diagnostics.ts:81` → `src/product/reliability/runtime.ts`

## Product - support → Product - saas

[[Product - support]] → [[Product - saas]] (5 imports)

- `src/product/support/access.ts:1` → `src/product/saas/types.ts`
- `src/product/support/diagnostics.ts:1` → `src/product/saas/entitlements.ts`
- `src/product/support/diagnostics.ts:2` → `src/product/saas/entitlements.ts`
- `src/product/support/diagnostics.ts:43` → `src/product/saas/runtime.ts`
- `src/product/support/service.ts:3` → `src/product/saas/entitlements.ts`

## Product - support → Product - scheduling

[[Product - support]] → [[Product - scheduling]] (1 imports)

- `src/product/support/diagnostics.ts:61` → `src/product/scheduling/runtime.ts`

## Product - support → Product - security

[[Product - support]] → [[Product - security]] (1 imports)

- `src/product/support/service.ts:2` → `src/product/security/permissions.ts`

## Product - support → Product - sms-automation

[[Product - support]] → [[Product - sms-automation]] (1 imports)

- `src/product/support/diagnostics.ts:71` → `src/product/sms-automation/runtime.ts`

## Product - support → Shared libraries

[[Product - support]] → [[Shared libraries]] (4 imports)

- `src/product/support/help.ts:1` → `src/lib/launch-flags.ts`
- `src/product/support/postgres-store.ts:1` → `src/lib/postgres-pool.ts`
- `src/product/support/service.ts:1` → `src/lib/idempotent-id.ts`
- `src/product/support/store.ts:1` → `src/lib/id.ts`

## Product - telephony → Product - missed-call

[[Product - telephony]] → [[Product - missed-call]] (6 imports)

- `src/product/telephony/call-routing.ts:5` → `src/product/missed-call/call-handling.ts`
- `src/product/telephony/live-test-instructions.ts:30` → `src/product/missed-call/types.ts`
- `src/product/telephony/live-test-instructions.ts:35` → `src/product/missed-call/call-handling.ts`
- `src/product/telephony/live-test.ts:35` → `src/product/missed-call/call-handling.ts`
- `src/product/telephony/live-test.ts:39` → `src/product/missed-call/types.ts`
- `src/product/telephony/plan-routing.ts:11` → `src/product/missed-call/types.ts`

## Product - telephony → Product - receptionist

[[Product - telephony]] → [[Product - receptionist]] (35 imports)

- `src/product/telephony/ai-call-handling-service.ts:11` → `src/product/receptionist/types.ts`
- `src/product/telephony/ai-call-handling.ts:19` → `src/product/receptionist/plan-limits.ts`
- `src/product/telephony/call-routing.ts:6` → `src/product/receptionist/call-handling.ts`
- `src/product/telephony/call-routing.ts:7` → `src/product/receptionist/types.ts`
- `src/product/telephony/call-timeline.ts:10` → `src/product/receptionist/diagnostics.ts`
- `src/product/telephony/call-timeline.ts:11` → `src/product/receptionist/store.ts`
- `src/product/telephony/call-timeline.ts:12` → `src/product/receptionist/types.ts`
- `src/product/telephony/caller-policy.ts:13` → `src/product/receptionist/types.ts`
- `src/product/telephony/conversation-relay.ts:13` → `src/product/receptionist/brain-rules.ts`
- `src/product/telephony/conversation-relay.ts:14` → `src/product/receptionist/engine.ts`
- `src/product/telephony/conversation-relay.ts:15` → `src/product/receptionist/prompts.ts`
- `src/product/telephony/conversation-relay.ts:16` → `src/product/receptionist/store.ts`
- `src/product/telephony/conversation-relay.ts:17` → `src/product/receptionist/types.ts`
- `src/product/telephony/conversation-relay.ts:22` → `src/product/receptionist/voice.ts`
- `src/product/telephony/live-test-instructions.ts:21` → `src/product/receptionist/call-handling.ts`
- `src/product/telephony/live-test-instructions.ts:22` → `src/product/receptionist/prompts.ts`
- `src/product/telephony/live-test-instructions.ts:23` → `src/product/receptionist/language-select.ts`
- `src/product/telephony/live-test-instructions.ts:24` → `src/product/receptionist/persona.ts`
- `src/product/telephony/live-test-instructions.ts:25` → `src/product/receptionist/plan-limits.ts`
- `src/product/telephony/live-test-instructions.ts:26` → `src/product/receptionist/profile.ts`
- `src/product/telephony/live-test-instructions.ts:31` → `src/product/receptionist/types.ts`
- `src/product/telephony/live-test-store.ts:21` → `src/product/receptionist/store.ts`
- `src/product/telephony/live-test-store.ts:22` → `src/product/receptionist/types.ts`
- `src/product/telephony/live-test.ts:27` → `src/product/receptionist/brain-rules.ts`
- `src/product/telephony/live-test.ts:28` → `src/product/receptionist/engine.ts`
- `src/product/telephony/live-test.ts:29` → `src/product/receptionist/plan-limits.ts`
- `src/product/telephony/live-test.ts:30` → `src/product/receptionist/profile.ts`
- `src/product/telephony/live-test.ts:34` → `src/product/receptionist/call-handling.ts`
- `src/product/telephony/live-test.ts:36` → `src/product/receptionist/language-select.ts`
- `src/product/telephony/live-test.ts:37` → `src/product/receptionist/persona.ts`
- `src/product/telephony/live-test.ts:38` → `src/product/receptionist/store.ts`
- `src/product/telephony/live-test.ts:40` → `src/product/receptionist/types.ts`
- `src/product/telephony/plan-routing.ts:12` → `src/product/receptionist/plan-limits.ts`
- `src/product/telephony/plan-routing.ts:13` → `src/product/receptionist/profile.ts`
- `src/product/telephony/relay-plan.ts:12` → `src/product/receptionist/types.ts`

## Product - telephony → Product - saas

[[Product - telephony]] → [[Product - saas]] (2 imports)

- `src/product/telephony/ai-call-handling-service.ts:10` → `src/product/saas/entitlements.ts`
- `src/product/telephony/ai-call-handling.ts:18` → `src/product/saas/entitlements.ts`

## Product - telephony → Shared libraries

[[Product - telephony]] → [[Shared libraries]] (5 imports)

- `src/product/telephony/call-events.ts:7` → `src/lib/postgres-pool.ts`
- `src/product/telephony/call-events.ts:8` → `src/lib/id.ts`
- `src/product/telephony/caller-policy.ts:12` → `src/lib/phone.ts`
- `src/product/telephony/live-test.ts:26` → `src/lib/id.ts`
- `src/product/telephony/runtime.ts:1` → `src/lib/config.ts`

## Product - website-services → Product - saas

[[Product - website-services]] → [[Product - saas]] (1 imports)

- `src/product/website-services/service.ts:7` → `src/product/saas/plan-catalog.ts`

## Product - website-services → Shared libraries

[[Product - website-services]] → [[Shared libraries]] (10 imports)

- `src/product/website-services/decision-email.ts:1` → `src/lib/escape.ts`
- `src/product/website-services/notify.ts:1` → `src/lib/email.ts`
- `src/product/website-services/notify.ts:2` → `src/lib/resend-client.ts`
- `src/product/website-services/notify.ts:3` → `src/lib/seo.ts`
- `src/product/website-services/postgres-store.ts:2` → `src/lib/id.ts`
- `src/product/website-services/postgres-store.ts:3` → `src/lib/postgres-pool.ts`
- `src/product/website-services/runtime.ts:1` → `src/lib/config.ts`
- `src/product/website-services/service.ts:1` → `src/lib/id.ts`
- `src/product/website-services/service.ts:2` → `src/lib/validation/website-request.ts`
- `src/product/website-services/store.ts:1` → `src/lib/id.ts`

## Shared libraries → Localization

[[Shared libraries]] → [[Localization]] (2 imports)

- `src/lib/seo.ts:2` → `src/i18n/pathname.ts`
- `src/lib/seo.ts:3` → `src/i18n/routing.ts`

## Shared libraries → Product - referrals

[[Shared libraries]] → [[Product - referrals]] (3 imports)

- `src/lib/referral-capture.ts:9` → `src/product/referrals/code.ts`
- `src/lib/validation/book-audit.ts:2` → `src/product/referrals/code.ts`
- `src/lib/validation/referral-submission.ts:2` → `src/product/referrals/code.ts`

## Shared libraries → Product - saas

[[Shared libraries]] → [[Product - saas]] (10 imports)

- `src/lib/admin-auth.ts:11` → `src/product/saas/auth/admin-jwt.ts`
- `src/lib/admin-auth.ts:15` → `src/product/saas/platform-admin.ts`
- `src/lib/admin-auth.ts:16` → `src/product/saas/tenant.ts`
- `src/lib/admin-auth.ts:17` → `src/product/saas/types.ts`
- `src/lib/admin-auth.ts:19` → `src/product/saas/platform-admin.ts`
- `src/lib/email.ts:6` → `src/product/saas/plan-catalog.ts`
- `src/lib/plan-marketing.ts:6` → `src/product/saas/plan-catalog.ts`
- `src/lib/plan-names.ts:19` → `src/product/saas/entitlements.ts`
- `src/lib/security-warnings.ts:2` → `src/product/saas/auth/secret.ts`
- `src/lib/validation/book-audit.ts:3` → `src/product/saas/entitlements.ts`

## Shared libraries → Product - sales-crm

[[Shared libraries]] → [[Product - sales-crm]] (1 imports)

- `src/lib/book-audit-notifications.ts:5` → `src/product/sales-crm/service.ts`

## Shared libraries → Product - security

[[Shared libraries]] → [[Product - security]] (2 imports)

- `src/lib/admin-auth.ts:77` → `src/product/security/hooks.ts`
- `src/lib/admin-auth.ts:175` → `src/product/security/runtime.ts`

## Shared libraries → Product - website-services

[[Shared libraries]] → [[Product - website-services]] (2 imports)

- `src/lib/email.ts:7` → `src/product/website-services/model.ts`
- `src/lib/validation/website-request.ts:2` → `src/product/website-services/model.ts`

## UI components → Localization

[[UI components]] → [[Localization]] (56 imports)

- `src/components/Analytics.tsx:6` → `src/i18n/navigation.ts`
- `src/components/BookAuditForm.tsx:11` → `src/i18n/navigation.ts`
- `src/components/CTAButton.tsx:5` → `src/i18n/navigation.ts`
- `src/components/CookieConsent.tsx:5` → `src/i18n/navigation.ts`
- `src/components/Footer.tsx:2` → `src/i18n/navigation.ts`
- `src/components/Header.tsx:5` → `src/i18n/navigation.ts`
- `src/components/Header.tsx:6` → `src/i18n/navigation.ts`
- `src/components/LocaleSwitcher.tsx:5` → `src/i18n/navigation.ts`
- `src/components/MarketingChrome.tsx:4` → `src/i18n/navigation.ts`
- `src/components/MobileNav.tsx:6` → `src/i18n/navigation.ts`
- `src/components/WatchDemoButton.tsx:13` → `src/i18n/navigation.ts`
- `src/components/admin/AdminNav.tsx:4` → `src/i18n/navigation.ts`
- `src/components/admin/MonitoringDesk.tsx:4` → `src/i18n/navigation.ts`
- `src/components/admin/console/AuditLogConsole.tsx:5` → `src/i18n/navigation.ts`
- `src/components/admin/console/BusinessProfile.tsx:5` → `src/i18n/navigation.ts`
- `src/components/admin/console/BusinessesConsole.tsx:5` → `src/i18n/navigation.ts`
- `src/components/admin/console/OverviewPanel.tsx:3` → `src/i18n/navigation.ts`
- `src/components/admin/console/PaymentsConsole.tsx:4` → `src/i18n/navigation.ts`
- `src/components/admin/console/SubscriptionsConsole.tsx:4` → `src/i18n/navigation.ts`
- `src/components/admin/console/SystemHealthConsole.tsx:15` → `src/i18n/navigation.ts`
- `src/components/admin/console/WebsiteRequestsConsole.tsx:16` → `src/i18n/navigation.ts`
- `src/components/app/AccountManagement.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/AccountRecoveryForm.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/AppShell.tsx:3` → `src/i18n/navigation.ts`
- `src/components/app/AutomationBoard.tsx:7` → `src/i18n/navigation.ts`
- `src/components/app/AutomationSubnav.tsx:1` → `src/i18n/navigation.ts`
- `src/components/app/CalendarIntegrationPanel.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/DiagnosticsPanel.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/ForgotPasswordForm.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/GmailDashboardCard.tsx:2` → `src/i18n/navigation.ts`
- `src/components/app/GmailInbox.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/GmailSettings.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/LoginForm.tsx:7` → `src/i18n/navigation.ts`
- `src/components/app/NewLeadForm.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/NotificationBell.tsx:4` → `src/i18n/navigation.ts`
- `src/components/app/NotificationCenter.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/OnboardingWizard.tsx:3` → `src/i18n/navigation.ts`
- `src/components/app/PhoneSettingsForm.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/PrivacySettingsForm.tsx:9` → `src/i18n/navigation.ts`
- `src/components/app/ProfessionalOnlyNotice.tsx:2` → `src/i18n/navigation.ts`
- `src/components/app/ProfessionalUpsell.tsx:3` → `src/i18n/navigation.ts`
- `src/components/app/ReceptionistSettingsForm.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/ReceptionistVoicePanel.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/ScheduleSubnav.tsx:2` → `src/i18n/navigation.ts`
- `src/components/app/SetPasswordFlow.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/SimulateLeadButton.tsx:6` → `src/i18n/navigation.ts`
- `src/components/app/SupportHome.tsx:8` → `src/i18n/navigation.ts`
- `src/components/app/TicketThread.tsx:7` → `src/i18n/navigation.ts`
- `src/components/app/dashboard/DashboardTables.tsx:5` → `src/i18n/navigation.ts`
- `src/components/app/dashboard/DashboardView.tsx:7` → `src/i18n/navigation.ts`
- `src/components/motion/ScrollReveal.tsx:4` → `src/i18n/navigation.ts`
- `src/components/support/HelpCatalog.tsx:2` → `src/i18n/navigation.ts`
- `src/components/ui/NavigationProgress.tsx:5` → `src/i18n/navigation.ts`
- `src/components/ui/sidebar.tsx:9` → `src/i18n/navigation.ts`
- `src/components/ui/tradecatch-sign-in.tsx:6` → `src/i18n/navigation.ts`
- `src/components/useAccountNav.ts:5` → `src/i18n/pathname.ts`

## UI components → Product - admin-console

[[UI components]] → [[Product - admin-console]] (8 imports)

- `src/components/admin/console/BusinessProfile.tsx:6` → `src/product/admin-console/businesses.ts`
- `src/components/admin/console/BusinessesConsole.tsx:6` → `src/product/admin-console/businesses.ts`
- `src/components/admin/console/OverviewPanel.tsx:5` → `src/product/admin-console/overview.ts`
- `src/components/admin/console/PaymentsConsole.tsx:6` → `src/product/admin-console/billing-db.ts`
- `src/components/admin/console/PaymentsConsole.tsx:7` → `src/product/admin-console/billing-views.ts`
- `src/components/admin/console/SubscriptionsConsole.tsx:5` → `src/product/admin-console/billing-views.ts`
- `src/components/admin/console/SubscriptionsConsole.tsx:6` → `src/product/admin-console/stripe-admin.ts`
- `src/components/admin/console/SystemHealthConsole.tsx:4` → `src/product/admin-console/health.ts`

## UI components → Product - crm

[[UI components]] → [[Product - crm]] (3 imports)

- `src/components/app/ConversationControlSelect.tsx:7` → `src/product/crm/types.ts`
- `src/components/app/LeadWorkspace.tsx:6` → `src/product/crm/types.ts`
- `src/components/app/ReceptionistCallHistory.tsx:7` → `src/product/crm/record-quality.ts`

## UI components → Product - email-automation

[[UI components]] → [[Product - email-automation]] (1 imports)

- `src/components/app/EmailAutomationPanel.tsx:6` → `src/product/email-automation/types.ts`

## UI components → Product - gmail

[[UI components]] → [[Product - gmail]] (7 imports)

- `src/components/app/GmailDashboardCard.tsx:3` → `src/product/gmail/oauth.ts`
- `src/components/app/GmailDashboardCard.tsx:10` → `src/product/gmail/runtime.ts`
- `src/components/app/GmailInbox.tsx:7` → `src/product/gmail/types.ts`
- `src/components/app/GmailSettings.tsx:8` → `src/product/gmail/http.ts`
- `src/components/app/GmailSettings.tsx:9` → `src/product/gmail/types.ts`
- `src/components/app/GmailSyncBadge.tsx:8` → `src/product/gmail/types.ts`
- `src/components/app/GmailSyncStatus.tsx:6` → `src/product/gmail/types.ts`

## UI components → Product - growth

[[UI components]] → [[Product - growth]] (1 imports)

- `src/components/app/PipelineBoard.tsx:6` → `src/product/growth/index.ts`

## UI components → Product - installations

[[UI components]] → [[Product - installations]] (2 imports)

- `src/components/admin/InstallationApprovals.tsx:5` → `src/product/installations/model.ts`
- `src/components/admin/InstallationApprovals.tsx:9` → `src/product/installations/model.ts`

## UI components → Product - notifications

[[UI components]] → [[Product - notifications]] (4 imports)

- `src/components/app/EscalationRulesForm.tsx:5` → `src/product/notifications/types.ts`
- `src/components/app/NotificationPreferencesForm.tsx:6` → `src/product/notifications/templates.ts`
- `src/components/app/NotificationPreferencesForm.tsx:7` → `src/product/notifications/types.ts`
- `src/components/app/NotificationPreferencesForm.tsx:8` → `src/product/notifications/preferences.ts`

## UI components → Product - receptionist

[[UI components]] → [[Product - receptionist]] (13 imports)

- `src/components/CallDemo.tsx:9` → `src/product/receptionist/summary.ts`
- `src/components/CallDemo.tsx:10` → `src/product/receptionist/demo.ts`
- `src/components/app/LivePhoneTesting.tsx:6` → `src/product/receptionist/call-format.ts`
- `src/components/app/ReceptionistCallHistory.tsx:8` → `src/product/receptionist/call-format.ts`
- `src/components/app/ReceptionistManager.tsx:5` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/components/app/ReceptionistManager.tsx:6` → `src/product/receptionist/plan-limits.ts`
- `src/components/app/ReceptionistManager.tsx:7` → `src/product/receptionist/profile.ts`
- `src/components/app/ReceptionistOverview.tsx:6` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/components/app/ReceptionistSettingsForm.tsx:7` → `src/product/receptionist/profile.ts`
- `src/components/app/ReceptionistSettingsForm.tsx:8` → `src/product/receptionist/plan-limits.ts`
- `src/components/app/ReceptionistSettingsForm.tsx:9` → `src/product/receptionist/system-prompt.ts`
- `src/components/app/ReceptionistVoicePanel.tsx:7` → `src/product/receptionist/custom-voice/model.ts`
- `src/components/app/VoiceRecorder.tsx:6` → `src/product/receptionist/custom-voice/model.ts`

## UI components → Product - referrals

[[UI components]] → [[Product - referrals]] (1 imports)

- `src/components/admin/ReferralAdmin.tsx:5` → `src/product/referrals/model.ts`

## UI components → Product - reliability

[[UI components]] → [[Product - reliability]] (2 imports)

- `src/components/admin/console/SystemHealthConsole.tsx:5` → `src/product/reliability/diagnosis.ts`
- `src/components/admin/console/SystemHealthConsole.tsx:6` → `src/product/reliability/types.ts`

## UI components → Product - saas

[[UI components]] → [[Product - saas]] (7 imports)

- `src/components/ReferralProgramTeaser.tsx:4` → `src/product/saas/plan-catalog.ts`
- `src/components/admin/AdminDemoBusinesses.tsx:5` → `src/product/saas/entitlements.ts`
- `src/components/app/BillingPortalButton.tsx:8` → `src/product/saas/billing-access.ts`
- `src/components/app/InstallationCheckoutButton.tsx:8` → `src/product/saas/billing-access.ts`
- `src/components/app/dashboard/DashboardCharts.tsx:5` → `src/product/saas/dashboard-overview.ts`
- `src/components/app/dashboard/DashboardTables.tsx:6` → `src/product/saas/dashboard-overview.ts`
- `src/components/app/dashboard/DashboardView.tsx:22` → `src/product/saas/dashboard-overview.ts`

## UI components → Product - sales-crm

[[UI components]] → [[Product - sales-crm]] (1 imports)

- `src/components/admin/AdminSalesLeads.tsx:5` → `src/product/sales-crm/types.ts`

## UI components → Product - scheduling

[[UI components]] → [[Product - scheduling]] (1 imports)

- `src/components/app/SchedulePicker.tsx:5` → `src/product/scheduling/types.ts`

## UI components → Product - security

[[UI components]] → [[Product - security]] (1 imports)

- `src/components/admin/console/AuditLogConsole.tsx:4` → `src/product/security/store.ts`

## UI components → Product - sms-automation

[[UI components]] → [[Product - sms-automation]] (12 imports)

- `src/components/app/AutomationBoard.tsx:8` → `src/product/sms-automation/types.ts`
- `src/components/app/AutomationBoard.tsx:9` → `src/product/sms-automation/types.ts`
- `src/components/app/AutomationBoard.tsx:10` → `src/product/sms-automation/status.ts`
- `src/components/app/AutomationSettingsForm.tsx:6` → `src/product/sms-automation/types.ts`
- `src/components/app/AutomationStatus.tsx:4` → `src/product/sms-automation/types.ts`
- `src/components/app/AutomationStatus.tsx:5` → `src/product/sms-automation/types.ts`
- `src/components/app/AutomationStatus.tsx:6` → `src/product/sms-automation/status.ts`
- `src/components/app/TemplateManager.tsx:6` → `src/product/sms-automation/types.ts`
- `src/components/app/TemplateManager.tsx:7` → `src/product/sms-automation/types.ts`
- `src/components/app/automation-client.ts:6` → `src/product/sms-automation/types.ts`
- `src/components/app/automation-copy.ts:1` → `src/product/sms-automation/types.ts`
- `src/components/app/automation-copy.ts:2` → `src/product/sms-automation/status.ts`

## UI components → Product - support

[[UI components]] → [[Product - support]] (3 imports)

- `src/components/app/AccountManagement.tsx:8` → `src/product/support/types.ts`
- `src/components/support/HelpArticleBody.tsx:2` → `src/product/support/help.ts`
- `src/components/support/HelpCatalog.tsx:3` → `src/product/support/help.ts`

## UI components → Product - telephony

[[UI components]] → [[Product - telephony]] (5 imports)

- `src/components/app/AiCallHandlingSection.tsx:7` → `src/product/telephony/ai-call-handling-service.ts`
- `src/components/app/AiCallHandlingSection.tsx:8` → `src/product/telephony/types.ts`
- `src/components/app/LivePhoneTesting.tsx:10` → `src/product/telephony/live-test-instructions.ts`
- `src/components/app/LivePhoneTesting.tsx:11` → `src/product/telephony/live-test.ts`
- `src/components/app/PhoneSettingsForm.tsx:7` → `src/product/telephony/types.ts`

## UI components → Product - website-services

[[UI components]] → [[Product - website-services]] (2 imports)

- `src/components/WebsiteRequestForm.tsx:12` → `src/product/website-services/model.ts`
- `src/components/admin/console/WebsiteRequestsConsole.tsx:5` → `src/product/website-services/model.ts`

## UI components → Shared libraries

[[UI components]] → [[Shared libraries]] (212 imports)

- `src/components/Analytics.tsx:7` → `src/lib/analytics.ts`
- `src/components/BookAuditForm.tsx:12` → `src/lib/analytics.ts`
- `src/components/BookAuditForm.tsx:13` → `src/lib/audit-funnel.ts`
- `src/components/BookAuditForm.tsx:19` → `src/lib/validation/book-audit.ts`
- `src/components/BookAuditForm.tsx:26` → `src/lib/id.ts`
- `src/components/BookAuditForm.tsx:27` → `src/lib/referral-capture.ts`
- `src/components/BookAuditForm.tsx:30` → `src/lib/client/use-single-flight.ts`
- `src/components/BookAuditForm.tsx:31` → `src/lib/client/timed-fetch.ts`
- `src/components/CTAButton.tsx:6` → `src/lib/analytics.ts`
- `src/components/CallDemo.tsx:12` → `src/lib/client/use-single-flight.ts`
- `src/components/CallDemo.tsx:13` → `src/lib/client/timed-fetch.ts`
- `src/components/CookieConsent.tsx:6` → `src/lib/analytics.ts`
- `src/components/DemoModeBanner.tsx:2` → `src/lib/environment.ts`
- `src/components/ManageCookiesButton.tsx:3` → `src/lib/analytics.ts`
- `src/components/PricingDetails.tsx:6` → `src/lib/cn.ts`
- `src/components/ReferralCapture.tsx:4` → `src/lib/referral-capture.ts`
- `src/components/ReferralForm.tsx:5` → `src/lib/analytics.ts`
- `src/components/ReferralForm.tsx:6` → `src/lib/id.ts`
- `src/components/ReferralForm.tsx:11` → `src/lib/validation/referral-submission.ts`
- `src/components/ReferralForm.tsx:13` → `src/lib/client/use-single-flight.ts`
- `src/components/ReferralForm.tsx:14` → `src/lib/client/timed-fetch.ts`
- `src/components/ReferralProgramTeaser.tsx:2` → `src/lib/cn.ts`
- `src/components/ReferralProgramTeaser.tsx:3` → `src/lib/plans.ts`
- `src/components/WatchDemoButton.tsx:14` → `src/lib/analytics.ts`
- `src/components/WebsiteRequestForm.tsx:5` → `src/lib/analytics.ts`
- `src/components/WebsiteRequestForm.tsx:6` → `src/lib/id.ts`
- `src/components/WebsiteRequestForm.tsx:11` → `src/lib/validation/website-request.ts`
- `src/components/WebsiteRequestForm.tsx:19` → `src/lib/client/use-single-flight.ts`
- `src/components/WebsiteRequestForm.tsx:20` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminAccountRecovery.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/AdminAccountRecovery.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminDemoBusinesses.tsx:8` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/AdminDemoBusinesses.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminMfaGate.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/AdminMfaGate.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminSalesLeads.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminSupportDesk.tsx:5` → `src/lib/client/attempt-key.ts`
- `src/components/admin/AdminSupportDesk.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/AdminSupportDesk.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminSystemAlerts.tsx:6` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AdminTokenGate.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/AnnouncementForm.tsx:6` → `src/lib/client/attempt-key.ts`
- `src/components/admin/AnnouncementForm.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/AnnouncementForm.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/BusinessControls.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/InstallationApprovals.tsx:15` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/InstallationApprovals.tsx:16` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/LaunchReadinessPanel.tsx:5` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/MonitoringDesk.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/MonitoringDesk.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/PilotDesk.tsx:5` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/PilotDesk.tsx:6` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/QaDesk.tsx:5` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/QaDesk.tsx:6` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/ReferralAdmin.tsx:13` → `src/lib/client/use-single-flight.ts`
- `src/components/admin/ReferralAdmin.tsx:14` → `src/lib/client/timed-fetch.ts`
- `src/components/admin/console/api.ts:4` → `src/lib/client/timed-fetch.ts`
- `src/components/app/AccountManagement.tsx:10` → `src/lib/client/use-single-flight.ts`
- `src/components/app/AccountManagement.tsx:11` → `src/lib/client/timed-fetch.ts`
- `src/components/app/AccountRecoveryForm.tsx:7` → `src/lib/client/request.ts`
- `src/components/app/AccountRecoveryForm.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/AiCallHandlingSection.tsx:15` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ApiKeyCreateButton.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ApiKeyCreateButton.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/AppShell.tsx:30` → `src/lib/plan-names.ts`
- `src/components/app/AppShell.tsx:31` → `src/lib/client/use-single-flight.ts`
- `src/components/app/AppShell.tsx:32` → `src/lib/client/timed-fetch.ts`
- `src/components/app/AppShell.tsx:34` → `src/lib/cn.ts`
- `src/components/app/AppointmentDesk.tsx:36` → `src/lib/client/use-single-flight.ts`
- `src/components/app/AppointmentDesk.tsx:37` → `src/lib/client/timed-fetch.ts`
- `src/components/app/AppointmentTestPanel.tsx:12` → `src/lib/client/timed-fetch.ts`
- `src/components/app/AppointmentTestPanel.tsx:13` → `src/lib/client/use-single-flight.ts`
- `src/components/app/AutomationTestPanel.tsx:7` → `src/lib/client/request.ts`
- `src/components/app/AutomationTestPanel.tsx:10` → `src/lib/client/use-single-flight.ts`
- `src/components/app/AvailabilityEditor.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/AvailabilityEditor.tsx:8` → `src/lib/time-zone.ts`
- `src/components/app/AvailabilityEditor.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/BillingPortalButton.tsx:5` → `src/lib/client/request.ts`
- `src/components/app/BillingPortalButton.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/BusinessAnalyticsFlag.tsx:4` → `src/lib/analytics.ts`
- `src/components/app/BusinessFeaturesForm.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/BusinessFeaturesForm.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/BusinessFeaturesForm.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/CalendarIntegrationPanel.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/CalendarIntegrationPanel.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ConversationControlSelect.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ConversationControlSelect.tsx:10` → `src/lib/client/use-single-flight.ts`
- `src/components/app/DiagnosticsPanel.tsx:8` → `src/lib/client/use-single-flight.ts`
- `src/components/app/DiagnosticsPanel.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/EmailAutomationPanel.tsx:12` → `src/lib/client/timed-fetch.ts`
- `src/components/app/EmailAutomationPanel.tsx:13` → `src/lib/client/use-single-flight.ts`
- `src/components/app/EscalationRulesForm.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/EscalationRulesForm.tsx:11` → `src/lib/client/use-single-flight.ts`
- `src/components/app/FallbackSettingsForm.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/FallbackSettingsForm.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ForgotPasswordForm.tsx:7` → `src/lib/client/request.ts`
- `src/components/app/ForgotPasswordForm.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/GmailInbox.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/GmailInbox.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/GmailMessageActions.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/GmailMessageActions.tsx:8` → `src/lib/client/use-single-flight.ts`
- `src/components/app/GmailSettings.tsx:12` → `src/lib/client/use-single-flight.ts`
- `src/components/app/GmailSettings.tsx:13` → `src/lib/client/timed-fetch.ts`
- `src/components/app/GmailSyncBadge.tsx:6` → `src/lib/client/poller.ts`
- `src/components/app/GmailSyncBadge.tsx:7` → `src/lib/client/request.ts`
- `src/components/app/InboxActions.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/InboxActions.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/InstallationCheckoutButton.tsx:5` → `src/lib/client/request.ts`
- `src/components/app/InstallationCheckoutButton.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/LeadWorkspace.tsx:14` → `src/lib/client/attempt-key.ts`
- `src/components/app/LeadWorkspace.tsx:15` → `src/lib/client/use-action.ts`
- `src/components/app/LeadWorkspace.tsx:16` → `src/lib/client/use-single-flight.ts`
- `src/components/app/LeadWorkspace.tsx:17` → `src/lib/client/timed-fetch.ts`
- `src/components/app/LivePhoneTesting.tsx:16` → `src/lib/client/use-single-flight.ts`
- `src/components/app/LivePhoneTesting.tsx:17` → `src/lib/client/timed-fetch.ts`
- `src/components/app/LoginForm.tsx:8` → `src/lib/client/request.ts`
- `src/components/app/LoginForm.tsx:9` → `src/lib/client/use-action.ts`
- `src/components/app/NewLeadForm.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/NewLeadForm.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/NotificationBell.tsx:6` → `src/lib/client/poller.ts`
- `src/components/app/NotificationBell.tsx:7` → `src/lib/client/request.ts`
- `src/components/app/NotificationCenter.tsx:9` → `src/lib/client/poller.ts`
- `src/components/app/NotificationCenter.tsx:10` → `src/lib/client/request.ts`
- `src/components/app/NotificationPreferencesForm.tsx:13` → `src/lib/client/timed-fetch.ts`
- `src/components/app/NotificationPreferencesForm.tsx:14` → `src/lib/client/use-single-flight.ts`
- `src/components/app/NotificationTestPanel.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/NotificationTestPanel.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/NotificationTestPanel.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/OnboardingWizard.tsx:8` → `src/lib/client/use-single-flight.ts`
- `src/components/app/OnboardingWizard.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/PasswordSettings.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/PasswordSettings.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/PhoneSettingsForm.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/PhoneSettingsForm.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/PilotFeedbackForm.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/PilotFeedbackForm.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/PipelineBoard.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/PrivacySettingsForm.tsx:10` → `src/lib/analytics.ts`
- `src/components/app/PrivacySettingsForm.tsx:11` → `src/lib/client/request.ts`
- `src/components/app/PrivacySettingsForm.tsx:12` → `src/lib/client/use-action.ts`
- `src/components/app/QuoteIngestForm.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/QuoteIngestForm.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/QuoteWordingApproval.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/QuoteWordingApproval.tsx:8` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReceptionistCallHistory.tsx:6` → `src/lib/phone.ts`
- `src/components/app/ReceptionistCallHistory.tsx:15` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReceptionistOverview.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReceptionistSettingsForm.tsx:17` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReceptionistSettingsForm.tsx:18` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReceptionistTestPanel.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/ReceptionistTestPanel.tsx:9` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReceptionistTestPanel.tsx:10` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReceptionistVoicePanel.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReceptionistVoicePanel.tsx:10` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReferralLinkCard.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReferralLinkCard.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReliabilityTestPanel.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReliabilityTestPanel.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ReviewsActions.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ReviewsActions.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SchedulePicker.tsx:19` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SecurityPanel.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/SecurityPanel.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/ServiceTypeEditor.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/ServiceTypeEditor.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SessionKeeper.tsx:4` → `src/lib/client/session-keeper.ts`
- `src/components/app/SetPasswordFlow.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SetPasswordFlow.tsx:8` → `src/lib/client/password-link.ts`
- `src/components/app/SetPasswordForm.tsx:7` → `src/lib/client/request.ts`
- `src/components/app/SetPasswordForm.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/SettingsIntegrationsForm.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/SettingsIntegrationsForm.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SimulateLeadButton.tsx:8` → `src/lib/client/use-single-flight.ts`
- `src/components/app/SimulateLeadButton.tsx:9` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SmsReceptionistSettingsForm.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/SmsReceptionistSettingsForm.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/SupportHome.tsx:9` → `src/lib/client/use-action.ts`
- `src/components/app/SupportHome.tsx:11` → `src/lib/client/attempt-key.ts`
- `src/components/app/SupportHome.tsx:12` → `src/lib/client/use-single-flight.ts`
- `src/components/app/SupportHome.tsx:13` → `src/lib/client/timed-fetch.ts`
- `src/components/app/TeamCalendarsPanel.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/TeamCalendarsPanel.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/TemplateManager.tsx:5` → `src/lib/client/request.ts`
- `src/components/app/TemplateManager.tsx:11` → `src/lib/client/use-single-flight.ts`
- `src/components/app/TestCenterActions.tsx:6` → `src/lib/client/use-single-flight.ts`
- `src/components/app/TestCenterActions.tsx:7` → `src/lib/client/timed-fetch.ts`
- `src/components/app/TicketThread.tsx:8` → `src/lib/client/use-action.ts`
- `src/components/app/TicketThread.tsx:10` → `src/lib/client/attempt-key.ts`
- `src/components/app/TicketThread.tsx:11` → `src/lib/client/use-single-flight.ts`
- `src/components/app/TicketThread.tsx:12` → `src/lib/client/timed-fetch.ts`
- `src/components/app/UsageOverageConfirm.tsx:7` → `src/lib/client/use-single-flight.ts`
- `src/components/app/UsageOverageConfirm.tsx:8` → `src/lib/client/timed-fetch.ts`
- `src/components/app/automation-client.ts:5` → `src/lib/client/request.ts`
- `src/components/app/dashboard/DashboardView.tsx:5` → `src/lib/client/poller.ts`
- `src/components/app/dashboard/DashboardView.tsx:6` → `src/lib/client/request.ts`
- `src/components/call-demo/CallControls.tsx:5` → `src/lib/cn.ts`
- `src/components/call-demo/CallPhone.tsx:28` → `src/lib/cn.ts`
- `src/components/home/HomeBenefits.tsx:12` → `src/lib/launch-flags.ts`
- `src/components/home/HomeMobile.tsx:11` → `src/lib/plans.ts`
- `src/components/home/HomeMobile.tsx:12` → `src/lib/plan-marketing.ts`
- `src/components/ui/FeedbackMessage.tsx:5` → `src/lib/client/use-action.ts`
- `src/components/ui/call-journey-phone.tsx:20` → `src/lib/cn.ts`
- `src/components/ui/call-journey-preview.tsx:2` → `src/lib/cn.ts`
- `src/components/ui/receptionist-call-phone.tsx:30` → `src/lib/cn.ts`
- `src/components/ui/sidebar.tsx:8` → `src/lib/cn.ts`
- `src/components/ui/tradecatch-offer-section.tsx:15` → `src/lib/cn.ts`
- `src/components/ui/tradecatch-product-preview.tsx:2` → `src/lib/cn.ts`
- `src/components/ui/tradecatch-sign-in.tsx:7` → `src/lib/contact.ts`
- `src/components/ui/tradecatch-sign-in.tsx:8` → `src/lib/cn.ts`
- `src/components/ui/workflow-phone.tsx:29` → `src/lib/cn.ts`
- `src/components/useAccountNav.ts:6` → `src/lib/client/account-session.ts`
- `src/components/useDemoVoice.ts:10` → `src/lib/browser-voice.ts`

## Web pages → Localization

[[Web pages]] → [[Localization]] (20 imports)

- `src/app/[locale]/admin/businesses/[id]/page.tsx:5` → `src/i18n/navigation.ts`
- `src/app/[locale]/admin/page.tsx:6` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/calls/page.tsx:11` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/conversations/page.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/leads/[id]/page.tsx:3` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/leads/page.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/mail/[id]/page.tsx:5` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/not-found.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/receptionist/page.tsx:11` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/receptionist/voice/page.tsx:4` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/referrals/page.tsx:3` → `src/i18n/pathname.ts`
- `src/app/[locale]/app/settings/page.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/app/test-center/page.tsx:2` → `src/i18n/navigation.ts`
- `src/app/[locale]/billing/page.tsx:8` → `src/i18n/navigation.ts`
- `src/app/[locale]/layout.tsx:11` → `src/i18n/routing.ts`
- `src/app/[locale]/layout.tsx:13` → `src/i18n/client-messages.ts`
- `src/app/[locale]/referral/page.tsx:11` → `src/i18n/pathname.ts`
- `src/app/sitemap.ts:2` → `src/i18n/routing.ts`

## Web pages → Other source

[[Web pages]] → [[Other source]] (1 imports)

- `src/app/[locale]/layout.tsx:25` → `src/fonts/index.ts`

## Web pages → Product - admin

[[Web pages]] → [[Product - admin]] (4 imports)

- `src/app/[locale]/admin/analytics/page.tsx:4` → `src/product/admin/platform-stats.ts`
- `src/app/[locale]/admin/analytics/page.tsx:5` → `src/product/admin/platform-snapshot.ts`
- `src/app/[locale]/admin/businesses/[id]/page.tsx:6` → `src/product/admin/platform-snapshot.ts`
- `src/app/[locale]/admin/page.tsx:7` → `src/product/admin/platform-snapshot.ts`

## Web pages → Product - crm

[[Web pages]] → [[Product - crm]] (6 imports)

- `src/app/[locale]/app/conversations/page.tsx:4` → `src/product/crm/runtime.ts`
- `src/app/[locale]/app/leads/[id]/page.tsx:5` → `src/product/crm/runtime.ts`
- `src/app/[locale]/app/leads/page.tsx:5` → `src/product/crm/phone.ts`
- `src/app/[locale]/app/leads/page.tsx:6` → `src/product/crm/record-quality.ts`
- `src/app/[locale]/app/leads/page.tsx:11` → `src/product/crm/runtime.ts`
- `src/app/[locale]/app/leads/page.tsx:15` → `src/product/crm/types.ts`

## Web pages → Product - email-automation

[[Web pages]] → [[Product - email-automation]] (1 imports)

- `src/app/[locale]/app/email/page.tsx:4` → `src/product/email-automation/runtime.ts`

## Web pages → Product - gmail

[[Web pages]] → [[Product - gmail]] (6 imports)

- `src/app/[locale]/app/mail/[id]/page.tsx:6` → `src/product/gmail/runtime.ts`
- `src/app/[locale]/app/mail/[id]/page.tsx:7` → `src/product/gmail/types.ts`
- `src/app/[locale]/app/mail/page.tsx:4` → `src/product/gmail/runtime.ts`
- `src/app/[locale]/app/settings/page.tsx:12` → `src/product/gmail/http.ts`
- `src/app/[locale]/app/settings/page.tsx:13` → `src/product/gmail/oauth.ts`
- `src/app/[locale]/app/settings/page.tsx:19` → `src/product/gmail/runtime.ts`

## Web pages → Product - growth

[[Web pages]] → [[Product - growth]] (6 imports)

- `src/app/[locale]/app/onboarding/page.tsx:3` → `src/product/growth/index.ts`
- `src/app/[locale]/app/pipeline/page.tsx:4` → `src/product/growth/index.ts`
- `src/app/[locale]/app/quotes/page.tsx:7` → `src/product/growth/runtime.ts`
- `src/app/[locale]/app/reviews/page.tsx:4` → `src/product/growth/index.ts`
- `src/app/[locale]/app/settings/page.tsx:10` → `src/product/growth/index.ts`
- `src/app/[locale]/app/timeline/page.tsx:4` → `src/product/growth/index.ts`

## Web pages → Product - missed-call

[[Web pages]] → [[Product - missed-call]] (6 imports)

- `src/app/[locale]/admin/businesses/[id]/page.tsx:8` → `src/product/missed-call/runtime.ts`
- `src/app/[locale]/app/calls/page.tsx:2` → `src/product/missed-call/runtime.ts`
- `src/app/[locale]/app/inbox/page.tsx:27` → `src/product/missed-call/runtime.ts`
- `src/app/[locale]/app/receptionist/page.tsx:6` → `src/product/missed-call/runtime.ts`
- `src/app/[locale]/app/settings/sms-receptionist/page.tsx:4` → `src/product/missed-call/runtime.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:4` → `src/product/missed-call/runtime.ts`

## Web pages → Product - privacy

[[Web pages]] → [[Product - privacy]] (2 imports)

- `src/app/[locale]/admin/businesses/[id]/page.tsx:11` → `src/product/privacy/runtime.ts`
- `src/app/[locale]/app/layout.tsx:11` → `src/product/privacy/runtime.ts`

## Web pages → Product - receptionist

[[Web pages]] → [[Product - receptionist]] (21 imports)

- `src/app/[locale]/admin/businesses/[id]/page.tsx:9` → `src/product/receptionist/profile.ts`
- `src/app/[locale]/admin/businesses/[id]/page.tsx:10` → `src/product/receptionist/runtime.ts`
- `src/app/[locale]/app/calls/page.tsx:3` → `src/product/receptionist/call-feed.ts`
- `src/app/[locale]/app/calls/page.tsx:4` → `src/product/receptionist/call-history-view.ts`
- `src/app/[locale]/app/calls/page.tsx:5` → `src/product/receptionist/call-format.ts`
- `src/app/[locale]/app/calls/page.tsx:9` → `src/product/receptionist/diagnostics.ts`
- `src/app/[locale]/app/calls/page.tsx:14` → `src/product/receptionist/plan-limits.ts`
- `src/app/[locale]/app/calls/page.tsx:15` → `src/product/receptionist/runtime.ts`
- `src/app/[locale]/app/calls/page.tsx:16` → `src/product/receptionist/summary.ts`
- `src/app/[locale]/app/calls/page.tsx:17` → `src/product/receptionist/types.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:5` → `src/product/receptionist/profile.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:6` → `src/product/receptionist/runtime.ts`
- `src/app/[locale]/app/receptionist/page.tsx:1` → `src/product/receptionist/call-history.ts`
- `src/app/[locale]/app/receptionist/page.tsx:7` → `src/product/receptionist/ai-receptionist-service.ts`
- `src/app/[locale]/app/receptionist/page.tsx:8` → `src/product/receptionist/plan-limits.ts`
- `src/app/[locale]/app/receptionist/page.tsx:9` → `src/product/receptionist/profile.ts`
- `src/app/[locale]/app/receptionist/page.tsx:10` → `src/product/receptionist/runtime.ts`
- `src/app/[locale]/app/receptionist/voice/page.tsx:5` → `src/product/receptionist/custom-voice/runtime.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:5` → `src/product/receptionist/plan-limits.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:6` → `src/product/receptionist/profile.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:7` → `src/product/receptionist/runtime.ts`

## Web pages → Product - referrals

[[Web pages]] → [[Product - referrals]] (8 imports)

- `src/app/[locale]/app/referrals/page.tsx:6` → `src/product/referrals/links.ts`
- `src/app/[locale]/app/referrals/page.tsx:7` → `src/product/referrals/log.ts`
- `src/app/[locale]/app/referrals/page.tsx:8` → `src/product/referrals/runtime.ts`
- `src/app/[locale]/app/referrals/page.tsx:9` → `src/product/referrals/service.ts`
- `src/app/[locale]/referral/page.tsx:14` → `src/product/referrals/code.ts`
- `src/app/[locale]/referral/page.tsx:15` → `src/product/referrals/log.ts`
- `src/app/[locale]/referral/page.tsx:16` → `src/product/referrals/model.ts`
- `src/app/[locale]/referral/page.tsx:22` → `src/product/referrals/runtime.ts`

## Web pages → Product - saas

[[Web pages]] → [[Product - saas]] (89 imports)

- `src/app/[locale]/admin/businesses/[id]/page.tsx:12` → `src/product/saas/runtime.ts`
- `src/app/[locale]/admin/layout.tsx:9` → `src/product/saas/platform-admin.ts`
- `src/app/[locale]/admin/layout.tsx:10` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/automations/history/page.tsx:5` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/automations/missed-call/page.tsx:5` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/automations/page.tsx:6` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/automations/quotes/page.tsx:7` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/automations/templates/page.tsx:4` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/bookings/availability/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/bookings/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/bookings/services/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/calls/page.tsx:12` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/calls/page.tsx:13` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:3` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:4` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/conversations/page.tsx:5` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/conversations/page.tsx:6` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/email/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/email/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/feedback/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/help/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/inbox/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/inbox/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/layout.tsx:3` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/layout.tsx:9` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/leads/[id]/page.tsx:6` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/leads/[id]/page.tsx:7` → `src/product/saas/runtime.ts`
- `src/app/[locale]/app/leads/[id]/page.tsx:8` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/leads/page.tsx:23` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/leads/page.tsx:24` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/mail/[id]/page.tsx:8` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/mail/page.tsx:5` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/notifications/escalation/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/notifications/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/onboarding/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/onboarding/page.tsx:6` → `src/product/saas/billing-access.ts`
- `src/app/[locale]/app/onboarding/page.tsx:7` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/page.tsx:4` → `src/product/saas/dashboard-load.ts`
- `src/app/[locale]/app/page.tsx:5` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/pipeline/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/pipeline/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/quotes/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/quotes/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/receptionist/fallback/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/receptionist/page.tsx:4` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/receptionist/page.tsx:5` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/receptionist/privacy/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/receptionist/voice/page.tsx:6` → `src/product/saas/billing-access.ts`
- `src/app/[locale]/app/receptionist/voice/page.tsx:7` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/receptionist/voice/page.tsx:8` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/referrals/page.tsx:10` → `src/product/saas/billing-access.ts`
- `src/app/[locale]/app/referrals/page.tsx:11` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/reviews/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/reviews/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/settings/account/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/settings/account/page.tsx:3` → `src/product/saas/runtime.ts`
- `src/app/[locale]/app/settings/account/page.tsx:4` → `src/product/saas/billing-access.ts`
- `src/app/[locale]/app/settings/calendar/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/settings/notifications/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/settings/page.tsx:4` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/settings/page.tsx:5` → `src/product/saas/plan-catalog.ts`
- `src/app/[locale]/app/settings/page.tsx:6` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/settings/security/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/settings/security/page.tsx:5` → `src/product/saas/auth/password-auth.ts`
- `src/app/[locale]/app/settings/sms-receptionist/page.tsx:3` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/settings/team/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/support/[ticketId]/page.tsx:6` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/support/diagnostics/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/support/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:3` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/test-center/page.tsx:3` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/timeline/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/timeline/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/website-leads/page.tsx:2` → `src/product/saas/tenant.ts`
- `src/app/[locale]/app/website-leads/page.tsx:3` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/app/website-services/page.tsx:4` → `src/product/saas/billing-access.ts`
- `src/app/[locale]/app/website-services/page.tsx:5` → `src/product/saas/tenant.ts`
- `src/app/[locale]/billing/page.tsx:3` → `src/product/saas/tenant.ts`
- `src/app/[locale]/billing/page.tsx:9` → `src/product/saas/entitlements.ts`
- `src/app/[locale]/billing/page.tsx:11` → `src/product/saas/plan-catalog.ts`
- `src/app/[locale]/billing/page.tsx:12` → `src/product/saas/billing-summary.ts`
- `src/app/[locale]/billing/page.tsx:13` → `src/product/saas/billing-view.ts`
- `src/app/[locale]/billing/page.tsx:14` → `src/product/saas/stripe-checkout.ts`
- `src/app/[locale]/billing/page.tsx:15` → `src/product/saas/usage-metering.ts`
- `src/app/[locale]/login/page.tsx:7` → `src/product/saas/auth/account-destination.ts`
- `src/app/[locale]/login/page.tsx:8` → `src/product/saas/auth/return-path.ts`
- `src/app/[locale]/pricing/page.tsx:33` → `src/product/saas/plan-catalog.ts`
- `src/app/[locale]/referral/page.tsx:23` → `src/product/saas/plan-catalog.ts`
- `src/app/[locale]/referral/page.tsx:24` → `src/product/saas/tenant.ts`

## Web pages → Product - scheduling

[[Web pages]] → [[Product - scheduling]] (7 imports)

- `src/app/[locale]/app/automations/history/page.tsx:4` → `src/product/scheduling/slots.ts`
- `src/app/[locale]/app/automations/page.tsx:5` → `src/product/scheduling/slots.ts`
- `src/app/[locale]/app/automations/quotes/page.tsx:6` → `src/product/scheduling/slots.ts`
- `src/app/[locale]/app/leads/page.tsx:12` → `src/product/scheduling/runtime.ts`
- `src/app/[locale]/app/leads/page.tsx:13` → `src/product/scheduling/slots.ts`
- `src/app/[locale]/app/leads/page.tsx:14` → `src/product/scheduling/types.ts`
- `src/app/[locale]/app/settings/team/page.tsx:5` → `src/product/scheduling/runtime.ts`

## Web pages → Product - security

[[Web pages]] → [[Product - security]] (4 imports)

- `src/app/[locale]/admin/layout.tsx:11` → `src/product/security/runtime.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:15` → `src/product/security/permissions.ts`
- `src/app/[locale]/app/notifications/escalation/page.tsx:4` → `src/product/security/permissions.ts`
- `src/app/[locale]/app/receptionist/privacy/page.tsx:3` → `src/product/security/permissions.ts`

## Web pages → Product - sms-automation

[[Web pages]] → [[Product - sms-automation]] (12 imports)

- `src/app/[locale]/app/automations/history/page.tsx:6` → `src/product/sms-automation/runtime.ts`
- `src/app/[locale]/app/automations/history/page.tsx:7` → `src/product/sms-automation/status.ts`
- `src/app/[locale]/app/automations/missed-call/page.tsx:6` → `src/product/sms-automation/runtime.ts`
- `src/app/[locale]/app/automations/missed-call/page.tsx:7` → `src/product/sms-automation/status-input.ts`
- `src/app/[locale]/app/automations/page.tsx:7` → `src/product/sms-automation/runtime.ts`
- `src/app/[locale]/app/automations/page.tsx:8` → `src/product/sms-automation/status-input.ts`
- `src/app/[locale]/app/automations/page.tsx:9` → `src/product/sms-automation/types.ts`
- `src/app/[locale]/app/automations/quotes/page.tsx:8` → `src/product/sms-automation/runtime.ts`
- `src/app/[locale]/app/automations/quotes/page.tsx:9` → `src/product/sms-automation/status-input.ts`
- `src/app/[locale]/app/automations/templates/page.tsx:5` → `src/product/sms-automation/runtime.ts`
- `src/app/[locale]/app/automations/templates/page.tsx:6` → `src/product/sms-automation/types.ts`
- `src/app/[locale]/app/test-center/page.tsx:10` → `src/product/sms-automation/runtime.ts`

## Web pages → Product - starter

[[Web pages]] → [[Product - starter]] (5 imports)

- `src/app/[locale]/app/inbox/page.tsx:4` → `src/product/starter/runtime.ts`
- `src/app/[locale]/app/quotes/page.tsx:4` → `src/product/starter/runtime.ts`
- `src/app/[locale]/app/quotes/page.tsx:8` → `src/product/starter/org-context.ts`
- `src/app/[locale]/app/quotes/page.tsx:9` → `src/product/starter/types.ts`
- `src/app/[locale]/app/website-leads/page.tsx:4` → `src/product/starter/runtime.ts`

## Web pages → Product - support

[[Web pages]] → [[Product - support]] (6 imports)

- `src/app/[locale]/app/help/[id]/page.tsx:4` → `src/product/support/help.ts`
- `src/app/[locale]/app/settings/account/page.tsx:6` → `src/product/support/access.ts`
- `src/app/[locale]/app/settings/account/page.tsx:7` → `src/product/support/runtime.ts`
- `src/app/[locale]/app/support/[ticketId]/page.tsx:4` → `src/product/support/errors.ts`
- `src/app/[locale]/app/support/[ticketId]/page.tsx:5` → `src/product/support/runtime.ts`
- `src/app/[locale]/help/[id]/page.tsx:5` → `src/product/support/help.ts`

## Web pages → Product - telephony

[[Web pages]] → [[Product - telephony]] (7 imports)

- `src/app/[locale]/app/calls/settings/page.tsx:7` → `src/product/telephony/phone-settings.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:13` → `src/product/telephony/ai-call-handling-service.ts`
- `src/app/[locale]/app/calls/settings/page.tsx:14` → `src/product/telephony/livekit-handoff.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:8` → `src/product/telephony/live-test-instructions.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:12` → `src/product/telephony/live-test.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:13` → `src/product/telephony/live-test-store.ts`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:14` → `src/product/telephony/runtime.ts`

## Web pages → Product - website-services

[[Web pages]] → [[Product - website-services]] (2 imports)

- `src/app/[locale]/app/website-services/page.tsx:6` → `src/product/website-services/model.ts`
- `src/app/[locale]/app/website-services/page.tsx:11` → `src/product/website-services/runtime.ts`

## Web pages → Shared libraries

[[Web pages]] → [[Shared libraries]] (43 imports)

- `src/app/[locale]/about/page.tsx:6` → `src/lib/seo.ts`
- `src/app/[locale]/acceptable-use-policy/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/accessibility-statement/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/admin/analytics/page.tsx:3` → `src/lib/plans.ts`
- `src/app/[locale]/admin/layout.tsx:8` → `src/lib/admin-auth.ts`
- `src/app/[locale]/app/calls/page.tsx:1` → `src/lib/phone.ts`
- `src/app/[locale]/app/receptionist/page.tsx:3` → `src/lib/api-error.ts`
- `src/app/[locale]/app/referrals/page.tsx:4` → `src/lib/plan-names.ts`
- `src/app/[locale]/app/referrals/page.tsx:5` → `src/lib/plans.ts`
- `src/app/[locale]/app/settings/page.tsx:3` → `src/lib/plans.ts`
- `src/app/[locale]/app/settings/sms-receptionist/page.tsx:2` → `src/lib/launch-flags.ts`
- `src/app/[locale]/app/settings/team/page.tsx:6` → `src/lib/plans.ts`
- `src/app/[locale]/app/website-services/page.tsx:3` → `src/lib/plans.ts`
- `src/app/[locale]/billing/page.tsx:10` → `src/lib/plans.ts`
- `src/app/[locale]/book-audit/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/cookie-policy/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/emergency-service-disclaimer/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/error.tsx:6` → `src/lib/contact.ts`
- `src/app/[locale]/error.tsx:7` → `src/lib/id.ts`
- `src/app/[locale]/faq/page.tsx:7` → `src/lib/seo.ts`
- `src/app/[locale]/how-it-works/page.tsx:6` → `src/lib/launch-flags.ts`
- `src/app/[locale]/how-it-works/page.tsx:7` → `src/lib/seo.ts`
- `src/app/[locale]/industries/page.tsx:6` → `src/lib/seo.ts`
- `src/app/[locale]/layout.tsx:12` → `src/lib/contact.ts`
- `src/app/[locale]/login/page.tsx:6` → `src/lib/launch-flags.ts`
- `src/app/[locale]/one-pager/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/page.tsx:16` → `src/lib/launch-flags.ts`
- `src/app/[locale]/page.tsx:17` → `src/lib/seo.ts`
- `src/app/[locale]/pricing/page.tsx:23` → `src/lib/launch-flags.ts`
- `src/app/[locale]/pricing/page.tsx:24` → `src/lib/plan-marketing.ts`
- `src/app/[locale]/pricing/page.tsx:25` → `src/lib/plan-names.ts`
- `src/app/[locale]/pricing/page.tsx:26` → `src/lib/plans.ts`
- `src/app/[locale]/pricing/page.tsx:32` → `src/lib/seo.ts`
- `src/app/[locale]/privacy-policy/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/receptionist/page.tsx:12` → `src/lib/plans.ts`
- `src/app/[locale]/receptionist/page.tsx:13` → `src/lib/seo.ts`
- `src/app/[locale]/referral/page.tsx:12` → `src/lib/plans.ts`
- `src/app/[locale]/referral/page.tsx:13` → `src/lib/seo.ts`
- `src/app/[locale]/services/page.tsx:6` → `src/lib/seo.ts`
- `src/app/[locale]/terms-of-service/page.tsx:4` → `src/lib/seo.ts`
- `src/app/[locale]/website-request/page.tsx:5` → `src/lib/seo.ts`
- `src/app/ready/route.ts:2` → `src/lib/postgres-pool.ts`
- `src/app/robots.ts:2` → `src/lib/environment.ts`

## Web pages → UI components

[[Web pages]] → [[UI components]] (211 imports)

- `src/app/[locale]/about/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/about/page.tsx:4` → `src/components/InternalHero.tsx`
- `src/app/[locale]/about/page.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/about/page.tsx:7` → `src/components/EmailContactLink.tsx`
- `src/app/[locale]/acceptable-use-policy/page.tsx:3` → `src/components/LegalDocument.tsx`
- `src/app/[locale]/accessibility-statement/page.tsx:3` → `src/components/LegalDocument.tsx`
- `src/app/[locale]/account-recovery/page.tsx:2` → `src/components/app/AccountRecoveryForm.tsx`
- `src/app/[locale]/account-recovery/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/account-recovery/page.tsx:4` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/admin/account-recovery/page.tsx:2` → `src/components/admin/AdminAccountRecovery.tsx`
- `src/app/[locale]/admin/analytics/page.tsx:2` → `src/components/admin/PlatformWidgets.tsx`
- `src/app/[locale]/admin/audit-logs/page.tsx:2` → `src/components/admin/console/AuditLogConsole.tsx`
- `src/app/[locale]/admin/businesses/[id]/page.tsx:3` → `src/components/admin/BusinessControls.tsx`
- `src/app/[locale]/admin/businesses/[id]/page.tsx:4` → `src/components/admin/console/BusinessProfile.tsx`
- `src/app/[locale]/admin/businesses/[id]/page.tsx:7` → `src/components/app/ReceptionistSettingsForm.tsx`
- `src/app/[locale]/admin/businesses/page.tsx:2` → `src/components/admin/console/BusinessesConsole.tsx`
- `src/app/[locale]/admin/installations/page.tsx:2` → `src/components/admin/InstallationApprovals.tsx`
- `src/app/[locale]/admin/launch/page.tsx:2` → `src/components/admin/LaunchReadinessPanel.tsx`
- `src/app/[locale]/admin/layout.tsx:3` → `src/components/admin/AdminMfaGate.tsx`
- `src/app/[locale]/admin/layout.tsx:4` → `src/components/admin/AdminNav.tsx`
- `src/app/[locale]/admin/layout.tsx:5` → `src/components/admin/AdminTokenGate.tsx`
- `src/app/[locale]/admin/layout.tsx:6` → `src/components/app/SessionKeeper.tsx`
- `src/app/[locale]/admin/layout.tsx:7` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/admin/monitoring/api/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/costs/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/database/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/deployments/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/errors/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/jobs/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/monitoring/receptionist/page.tsx:2` → `src/components/admin/MonitoringDesk.tsx`
- `src/app/[locale]/admin/page.tsx:2` → `src/components/admin/AdminDemoBusinesses.tsx`
- `src/app/[locale]/admin/page.tsx:3` → `src/components/admin/console/OverviewPanel.tsx`
- `src/app/[locale]/admin/page.tsx:4` → `src/components/admin/AdminSystemAlerts.tsx`
- `src/app/[locale]/admin/page.tsx:5` → `src/components/admin/PlatformWidgets.tsx`
- `src/app/[locale]/admin/payments/page.tsx:2` → `src/components/admin/console/PaymentsConsole.tsx`
- `src/app/[locale]/admin/pilots/page.tsx:2` → `src/components/admin/PilotDesk.tsx`
- `src/app/[locale]/admin/qa/page.tsx:2` → `src/components/admin/QaDesk.tsx`
- `src/app/[locale]/admin/referrals/page.tsx:2` → `src/components/admin/ReferralAdmin.tsx`
- `src/app/[locale]/admin/sales/page.tsx:2` → `src/components/admin/AdminSalesLeads.tsx`
- `src/app/[locale]/admin/subscriptions/page.tsx:2` → `src/components/admin/console/SubscriptionsConsole.tsx`
- `src/app/[locale]/admin/support/page.tsx:2` → `src/components/admin/AdminSupportDesk.tsx`
- `src/app/[locale]/admin/support/page.tsx:3` → `src/components/admin/AnnouncementForm.tsx`
- `src/app/[locale]/admin/system-health/page.tsx:2` → `src/components/admin/console/SystemHealthConsole.tsx`
- `src/app/[locale]/admin/website-requests/page.tsx:2` → `src/components/admin/console/WebsiteRequestsConsole.tsx`
- `src/app/[locale]/app/automations/history/page.tsx:2` → `src/components/app/AutomationSubnav.tsx`
- `src/app/[locale]/app/automations/history/page.tsx:3` → `src/components/app/automation-copy.ts`
- `src/app/[locale]/app/automations/missed-call/page.tsx:2` → `src/components/app/AutomationSettingsForm.tsx`
- `src/app/[locale]/app/automations/missed-call/page.tsx:3` → `src/components/app/AutomationSubnav.tsx`
- `src/app/[locale]/app/automations/missed-call/page.tsx:4` → `src/components/app/AutomationTestPanel.tsx`
- `src/app/[locale]/app/automations/page.tsx:2` → `src/components/app/AutomationBoard.tsx`
- `src/app/[locale]/app/automations/page.tsx:3` → `src/components/app/AutomationSubnav.tsx`
- `src/app/[locale]/app/automations/page.tsx:4` → `src/components/app/automation-copy.ts`
- `src/app/[locale]/app/automations/quotes/page.tsx:2` → `src/components/app/AutomationSettingsForm.tsx`
- `src/app/[locale]/app/automations/quotes/page.tsx:3` → `src/components/app/AutomationSubnav.tsx`
- `src/app/[locale]/app/automations/quotes/page.tsx:4` → `src/components/app/AutomationTestPanel.tsx`
- `src/app/[locale]/app/automations/quotes/page.tsx:5` → `src/components/app/automation-copy.ts`
- `src/app/[locale]/app/automations/templates/page.tsx:2` → `src/components/app/AutomationSubnav.tsx`
- `src/app/[locale]/app/automations/templates/page.tsx:3` → `src/components/app/TemplateManager.tsx`
- `src/app/[locale]/app/bookings/availability/page.tsx:3` → `src/components/app/AvailabilityEditor.tsx`
- `src/app/[locale]/app/bookings/availability/page.tsx:4` → `src/components/app/ProfessionalOnlyNotice.tsx`
- `src/app/[locale]/app/bookings/availability/page.tsx:5` → `src/components/app/ScheduleSubnav.tsx`
- `src/app/[locale]/app/bookings/page.tsx:3` → `src/components/app/AppointmentDesk.tsx`
- `src/app/[locale]/app/bookings/page.tsx:4` → `src/components/app/ProfessionalOnlyNotice.tsx`
- `src/app/[locale]/app/bookings/page.tsx:5` → `src/components/app/ScheduleSubnav.tsx`
- `src/app/[locale]/app/bookings/services/page.tsx:3` → `src/components/app/ProfessionalOnlyNotice.tsx`
- `src/app/[locale]/app/bookings/services/page.tsx:4` → `src/components/app/ScheduleSubnav.tsx`
- `src/app/[locale]/app/bookings/services/page.tsx:5` → `src/components/app/ServiceTypeEditor.tsx`
- `src/app/[locale]/app/calls/settings/page.tsx:11` → `src/components/app/PhoneSettingsForm.tsx`
- `src/app/[locale]/app/calls/settings/page.tsx:12` → `src/components/app/AiCallHandlingSection.tsx`
- `src/app/[locale]/app/conversations/page.tsx:3` → `src/components/app/ConversationControlSelect.tsx`
- `src/app/[locale]/app/email/page.tsx:8` → `src/components/app/EmailAutomationPanel.tsx`
- `src/app/[locale]/app/feedback/page.tsx:3` → `src/components/app/PilotFeedbackForm.tsx`
- `src/app/[locale]/app/help/[id]/page.tsx:3` → `src/components/support/HelpArticleBody.tsx`
- `src/app/[locale]/app/help/page.tsx:3` → `src/components/support/HelpCatalog.tsx`
- `src/app/[locale]/app/inbox/page.tsx:5` → `src/components/app/InboxActions.tsx`
- `src/app/[locale]/app/layout.tsx:7` → `src/components/app/AppShell.tsx`
- `src/app/[locale]/app/layout.tsx:8` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/app/layout.tsx:10` → `src/components/app/BusinessAnalyticsFlag.tsx`
- `src/app/[locale]/app/leads/[id]/page.tsx:4` → `src/components/app/LeadWorkspace.tsx`
- `src/app/[locale]/app/leads/page.tsx:3` → `src/components/app/NewLeadForm.tsx`
- `src/app/[locale]/app/leads/page.tsx:4` → `src/components/app/CustomerRecordCard.tsx`
- `src/app/[locale]/app/mail/[id]/page.tsx:3` → `src/components/app/GmailMessageActions.tsx`
- `src/app/[locale]/app/mail/[id]/page.tsx:4` → `src/components/app/GmailSyncBadge.tsx`
- `src/app/[locale]/app/mail/page.tsx:2` → `src/components/app/GmailInbox.tsx`
- `src/app/[locale]/app/mail/page.tsx:3` → `src/components/app/GmailSyncBadge.tsx`
- `src/app/[locale]/app/notifications/escalation/page.tsx:3` → `src/components/app/EscalationRulesForm.tsx`
- `src/app/[locale]/app/notifications/page.tsx:3` → `src/components/app/NotificationCenter.tsx`
- `src/app/[locale]/app/onboarding/page.tsx:4` → `src/components/app/OnboardingWizard.tsx`
- `src/app/[locale]/app/onboarding/page.tsx:5` → `src/components/app/OnboardingWebsiteOffer.tsx`
- `src/app/[locale]/app/page.tsx:2` → `src/components/app/GmailDashboardCard.tsx`
- `src/app/[locale]/app/page.tsx:3` → `src/components/app/dashboard/DashboardView.tsx`
- `src/app/[locale]/app/pipeline/page.tsx:5` → `src/components/app/PipelineBoard.tsx`
- `src/app/[locale]/app/quotes/page.tsx:5` → `src/components/app/QuoteIngestForm.tsx`
- `src/app/[locale]/app/quotes/page.tsx:6` → `src/components/app/QuoteWordingApproval.tsx`
- `src/app/[locale]/app/receptionist/fallback/page.tsx:3` → `src/components/app/FallbackSettingsForm.tsx`
- `src/app/[locale]/app/receptionist/page.tsx:12` → `src/components/app/ReceptionistManager.tsx`
- `src/app/[locale]/app/receptionist/privacy/page.tsx:4` → `src/components/app/PrivacySettingsForm.tsx`
- `src/app/[locale]/app/receptionist/voice/page.tsx:3` → `src/components/app/ReceptionistVoicePanel.tsx`
- `src/app/[locale]/app/referrals/page.tsx:2` → `src/components/app/ReferralLinkCard.tsx`
- `src/app/[locale]/app/reviews/page.tsx:5` → `src/components/app/ReviewsActions.tsx`
- `src/app/[locale]/app/settings/account/page.tsx:5` → `src/components/app/AccountManagement.tsx`
- `src/app/[locale]/app/settings/calendar/page.tsx:3` → `src/components/app/CalendarIntegrationPanel.tsx`
- `src/app/[locale]/app/settings/calendar/page.tsx:4` → `src/components/app/ProfessionalOnlyNotice.tsx`
- `src/app/[locale]/app/settings/calendar/page.tsx:5` → `src/components/app/ScheduleSubnav.tsx`
- `src/app/[locale]/app/settings/notifications/page.tsx:3` → `src/components/app/NotificationPreferencesForm.tsx`
- `src/app/[locale]/app/settings/page.tsx:7` → `src/components/app/ApiKeyCreateButton.tsx`
- `src/app/[locale]/app/settings/page.tsx:8` → `src/components/app/BusinessFeaturesForm.tsx`
- `src/app/[locale]/app/settings/page.tsx:9` → `src/components/app/SettingsIntegrationsForm.tsx`
- `src/app/[locale]/app/settings/page.tsx:11` → `src/components/app/GmailSettings.tsx`
- `src/app/[locale]/app/settings/security/page.tsx:3` → `src/components/app/SecurityPanel.tsx`
- `src/app/[locale]/app/settings/security/page.tsx:4` → `src/components/app/PasswordSettings.tsx`
- `src/app/[locale]/app/settings/sms-receptionist/page.tsx:5` → `src/components/app/SmsReceptionistSettingsForm.tsx`
- `src/app/[locale]/app/settings/team/page.tsx:3` → `src/components/app/ScheduleSubnav.tsx`
- `src/app/[locale]/app/settings/team/page.tsx:4` → `src/components/app/TeamCalendarsPanel.tsx`
- `src/app/[locale]/app/support/[ticketId]/page.tsx:3` → `src/components/app/TicketThread.tsx`
- `src/app/[locale]/app/support/diagnostics/page.tsx:3` → `src/components/app/DiagnosticsPanel.tsx`
- `src/app/[locale]/app/support/page.tsx:3` → `src/components/app/SupportHome.tsx`
- `src/app/[locale]/app/test-center/live-phone/page.tsx:15` → `src/components/app/LivePhoneTesting.tsx`
- `src/app/[locale]/app/test-center/page.tsx:4` → `src/components/app/TestCenterActions.tsx`
- `src/app/[locale]/app/test-center/page.tsx:5` → `src/components/app/SimulateLeadButton.tsx`
- `src/app/[locale]/app/test-center/page.tsx:6` → `src/components/app/AutomationTestPanel.tsx`
- `src/app/[locale]/app/test-center/page.tsx:7` → `src/components/app/AppointmentTestPanel.tsx`
- `src/app/[locale]/app/test-center/page.tsx:8` → `src/components/app/NotificationTestPanel.tsx`
- `src/app/[locale]/app/test-center/page.tsx:9` → `src/components/app/ReliabilityTestPanel.tsx`
- `src/app/[locale]/app/website-services/page.tsx:2` → `src/components/app/WebsiteServiceNewRequest.tsx`
- `src/app/[locale]/billing/page.tsx:4` → `src/components/app/BillingPortalButton.tsx`
- `src/app/[locale]/billing/page.tsx:5` → `src/components/app/CheckoutReturnWatcher.tsx`
- `src/app/[locale]/billing/page.tsx:6` → `src/components/app/InstallationCheckoutButton.tsx`
- `src/app/[locale]/billing/page.tsx:7` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/billing/page.tsx:16` → `src/components/app/UsageOverageConfirm.tsx`
- `src/app/[locale]/billing/page.tsx:17` → `src/components/app/SessionKeeper.tsx`
- `src/app/[locale]/book-audit/page.tsx:3` → `src/components/BookAuditForm.tsx`
- `src/app/[locale]/cookie-policy/page.tsx:3` → `src/components/LegalDocument.tsx`
- `src/app/[locale]/emergency-service-disclaimer/page.tsx:3` → `src/components/LegalDocument.tsx`
- `src/app/[locale]/error.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/faq/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/faq/page.tsx:4` → `src/components/InternalHero.tsx`
- `src/app/[locale]/faq/page.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/faq/page.tsx:6` → `src/components/FaqAccordion.tsx`
- `src/app/[locale]/forgot-password/page.tsx:2` → `src/components/app/ForgotPasswordForm.tsx`
- `src/app/[locale]/forgot-password/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/forgot-password/page.tsx:4` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/help/[id]/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/help/[id]/page.tsx:4` → `src/components/support/HelpArticleBody.tsx`
- `src/app/[locale]/help/page.tsx:2` → `src/components/Container.tsx`
- `src/app/[locale]/help/page.tsx:3` → `src/components/support/HelpCatalog.tsx`
- `src/app/[locale]/how-it-works/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/how-it-works/page.tsx:4` → `src/components/InternalHero.tsx`
- `src/app/[locale]/how-it-works/page.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/industries/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/industries/page.tsx:4` → `src/components/InternalHero.tsx`
- `src/app/[locale]/industries/page.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/layout.tsx:17` → `src/components/Header.tsx`
- `src/app/[locale]/layout.tsx:18` → `src/components/Footer.tsx`
- `src/app/[locale]/layout.tsx:19` → `src/components/CookieConsent.tsx`
- `src/app/[locale]/layout.tsx:20` → `src/components/Analytics.tsx`
- `src/app/[locale]/layout.tsx:21` → `src/components/HeadInlineScripts.tsx`
- `src/app/[locale]/layout.tsx:22` → `src/components/motion/ScrollReveal.tsx`
- `src/app/[locale]/layout.tsx:23` → `src/components/MarketingChrome.tsx`
- `src/app/[locale]/layout.tsx:24` → `src/components/DemoModeBanner.tsx`
- `src/app/[locale]/login/page.tsx:3` → `src/components/app/LoginForm.tsx`
- `src/app/[locale]/login/page.tsx:4` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/login/page.tsx:5` → `src/components/ui/tradecatch-sign-in.tsx`
- `src/app/[locale]/not-found.tsx:2` → `src/components/Container.tsx`
- `src/app/[locale]/not-found.tsx:3` → `src/components/CTAButton.tsx`
- `src/app/[locale]/one-pager/page.tsx:3` → `src/components/OnePagerContent.tsx`
- `src/app/[locale]/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/page.tsx:4` → `src/components/SectionHeading.tsx`
- `src/app/[locale]/page.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/page.tsx:6` → `src/components/FaqAccordion.tsx`
- `src/app/[locale]/page.tsx:7` → `src/components/FounderSection.tsx`
- `src/app/[locale]/page.tsx:8` → `src/components/PricingPreview.tsx`
- `src/app/[locale]/page.tsx:9` → `src/components/home/HomeBenefits.tsx`
- `src/app/[locale]/page.tsx:10` → `src/components/home/HomeMobile.tsx`
- `src/app/[locale]/page.tsx:11` → `src/components/home/LossRecovery.tsx`
- `src/app/[locale]/page.tsx:12` → `src/components/home/SignalFlow.tsx`
- `src/app/[locale]/page.tsx:13` → `src/components/home/loss-recovery-copy.ts`
- `src/app/[locale]/page.tsx:14` → `src/components/ui/tradecatch-cinematic-hero.tsx`
- `src/app/[locale]/page.tsx:15` → `src/components/WatchDemoButton.tsx`
- `src/app/[locale]/pricing/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/pricing/page.tsx:4` → `src/components/StickyAuditCta.tsx`
- `src/app/[locale]/pricing/page.tsx:5` → `src/components/PricingDetails.tsx`
- `src/app/[locale]/pricing/page.tsx:6` → `src/components/ui/tradecatch-offer-section.tsx`
- `src/app/[locale]/pricing/page.tsx:11` → `src/components/PlanComparison.tsx`
- `src/app/[locale]/pricing/page.tsx:15` → `src/components/WebsiteServiceAddOn.tsx`
- `src/app/[locale]/pricing/page.tsx:19` → `src/components/ReferralProgramTeaser.tsx`
- `src/app/[locale]/privacy-policy/page.tsx:3` → `src/components/LegalDocument.tsx`
- `src/app/[locale]/receptionist/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/receptionist/page.tsx:4` → `src/components/InternalHero.tsx`
- `src/app/[locale]/receptionist/page.tsx:5` → `src/components/SectionHeading.tsx`
- `src/app/[locale]/receptionist/page.tsx:6` → `src/components/CTAButton.tsx`
- `src/app/[locale]/receptionist/page.tsx:7` → `src/components/CallFlowDiagram.tsx`
- `src/app/[locale]/receptionist/page.tsx:8` → `src/components/CallSummaryCard.tsx`
- `src/app/[locale]/receptionist/page.tsx:9` → `src/components/CallDemo.tsx`
- `src/app/[locale]/receptionist/page.tsx:10` → `src/components/WatchDemoButton.tsx`
- `src/app/[locale]/receptionist/page.tsx:11` → `src/components/StoryDemos.tsx`
- `src/app/[locale]/referral/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/referral/page.tsx:4` → `src/components/ReferralCapture.tsx`
- `src/app/[locale]/referral/page.tsx:5` → `src/components/ReferralForm.tsx`
- `src/app/[locale]/referral/page.tsx:6` → `src/components/ui/tradecatch-offer-section.tsx`
- `src/app/[locale]/referral/page.tsx:10` → `src/components/CTAButton.tsx`
- `src/app/[locale]/services/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/services/page.tsx:4` → `src/components/InternalHero.tsx`
- `src/app/[locale]/services/page.tsx:5` → `src/components/CTAButton.tsx`
- `src/app/[locale]/set-password/page.tsx:2` → `src/components/Container.tsx`
- `src/app/[locale]/set-password/page.tsx:3` → `src/components/FullMessagesProvider.tsx`
- `src/app/[locale]/set-password/page.tsx:4` → `src/components/app/SetPasswordFlow.tsx`
- `src/app/[locale]/terms-of-service/page.tsx:3` → `src/components/LegalDocument.tsx`
- `src/app/[locale]/website-request/page.tsx:3` → `src/components/Container.tsx`
- `src/app/[locale]/website-request/page.tsx:4` → `src/components/WebsiteRequestForm.tsx`

## Worker → Product - installations

[[Worker]] → [[Product - installations]] (1 imports)

- `worker.ts:23` → `src/product/installations/gate.ts`

## Worker → Product - reliability

[[Worker]] → [[Product - reliability]] (3 imports)

- `worker.ts:12` → `src/product/reliability/job-health.ts`
- `worker.ts:13` → `src/product/reliability/observations.ts`
- `worker.ts:14` → `src/product/reliability/worker-observer.ts`

## Worker → Product - saas

[[Worker]] → [[Product - saas]] (1 imports)

- `worker.ts:18` → `src/product/saas/auth/login-preview.ts`

## Worker → Product - telephony

[[Worker]] → [[Product - telephony]] (1 imports)

- `worker.ts:19` → `src/product/telephony/relay-session.ts`

## Worker → Shared libraries

[[Worker]] → [[Shared libraries]] (4 imports)

- `worker.ts:5` → `src/lib/cors.ts`
- `worker.ts:6` → `src/lib/cloudflare-scheduler.ts`
- `worker.ts:10` → `src/lib/postgres-pool.ts`
- `worker.ts:11` → `src/lib/worker-fetch-guard.ts`
