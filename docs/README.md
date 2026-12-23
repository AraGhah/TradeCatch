# TradeCatch documentation

Start with the [project README](../README.md) for local setup, tests and deployment. Use the guides below for feature behavior, integrations and operations.

| Section | Where to start |
| --- | --- |
| [Architecture](architecture/) | [Authentication](architecture/authentication.md), [notification delivery](architecture/notification-delivery.md), [subscription plan synchronization](architecture/subscription-plan-synchronization.md) |
| [Product](product/) | [Capability matrix](product/capability-matrix.md), [AI receptionist configuration](product/ai-receptionist-configuration.md), [call management](product/phone-call-management.md), [call transfer](product/call-transfer.md), [calendar availability](product/calendar-availability.md), [platform sales CRM](product/platform-sales-crm.md) |
| [Integrations](integrations/) | [Twilio](integrations/twilio-receptionist-setup.md), [Google Calendar](integrations/google-calendar-sync.md), [Cal.com](integrations/calcom-scheduling.md), [Stripe](integrations/stripe-billing.md), [Gmail](integrations/gmail-setup.md) |
| [Operations](operations/) | [Staging](operations/staging-environment.md), [launch readiness](operations/launch-readiness.md), [demo businesses](operations/demo-businesses.md), [database backup and restore](operations/database-backup-and-restore.md), [provider health](operations/provider-health.md), [missed-call maintenance](operations/missed-call-maintenance.md) |
| [Security](security/) | [CORS policy](security/cors-policy.md), [rate limits](security/rate-limits.md), [installation approval](security/installation-approval.md), [account data export](security/account-data-export.md) |
| [Verification](verification/) | [Browser compatibility](verification/browser-compatibility.md), [live notification delivery](verification/live-notification-delivery.md) |
| [History](history/) | [Incidents](history/incidents/), [verification records](history/verification/), [project architecture audit](history/project-architecture-audit.html) |

Code-level notes live with the [missed-call recovery module](../src/product/missed-call/README.md) and the [voice receptionist module](../src/product/receptionist/README.md). The [critical issue review](history/critical-issue-review-2026-10-24/) and [high-priority issue review](history/high-priority-issue-review-2026-10-24/) retain the original ticket IDs in their contents.
