# TradeCatch - Start here

This learning map describes the local source at `C:/dev/tradecatch` as scanned on 2026-12-07. It is a static snapshot, not a live connection: regenerate it after significant code changes.

**Cleanup review.** [[TradeCatch - Folder inventory and cleanup#What you can delete|What you can delete]] for the exact paths and their effects. Keep portable database backups indefinitely.

## How to explore

1. Open the TradeCatch vault, then open **Project Review / TradeCatch - Start here**.
2. Click **Open graph view** in Obsidian. Each component note is a dot; an internal note link forms a line. Graph view does not explain direction by itself.
3. Open a component note to see what it does, its outgoing imports, incoming imports, and source examples.
4. Open **TradeCatch - Architecture.canvas** for a smaller, labeled overview.
5. Open [[TradeCatch - Import evidence]] to inspect all detected cross-component imports.

## How the application fits together

A customer uses the bilingual [[Web pages]], which use [[UI components]]. Requests are handled by the relevant API route and product services; [[Shared libraries]] provide common functionality. The [[Worker]] hosts the application and triggers scheduled work. [[Product - saas]] covers organizations and access; [[Product - missed-call]], [[Product - receptionist]], [[Product - scheduling]], and CRM modules contain business features. Integrations and runtime paths depend on configuration and plan.

## Example journeys

- **Missed call:** the Twilio webhook receives a call or status event; the missed-call service can start an SMS conversation, collect information, alert a technician and escalate when needed. See [[API - twilio]] and [[Product - missed-call]].
- **Voice receptionist:** an incoming voice webhook connects to receptionist and telephony logic, which can collect details, transfer or record a message depending on configuration. See [[API - webhooks]], [[Product - receptionist]] and [[Product - telephony]].
- **Business workspace:** the customer uses localized pages; authenticated APIs and SaaS services resolve the organization and check access before feature services read or change data. See [[Web pages]], [[API - app]] and [[Product - saas]].
- **Background jobs:** scheduled events enter [[Worker]], which calls the scheduler in [[Shared libraries]]; job routes perform their configured work.

## All scanned components

- [[API - admin]]
- [[API - app]]
- [[API - auth]]
- [[API - automations]]
- [[API - billing]]
- [[API - book-audit]]
- [[API - businesses]]
- [[API - calendar]]
- [[API - client-error]]
- [[API - email]]
- [[API - gmail]]
- [[API - growth]]
- [[API - health]]
- [[API - help]]
- [[API - installations]]
- [[API - missed-call]]
- [[API - monitoring]]
- [[API - notifications]]
- [[API - ops]]
- [[API - receptionist]]
- [[API - referrals]]
- [[API - scheduling]]
- [[API - starter]]
- [[API - twilio]]
- [[API - voice]]
- [[API - webhooks]]
- [[API - website-leads]]
- [[API - website-requests]]
- [[Localization]]
- [[Other source]]
- [[Product - account-export]]
- [[Product - admin]]
- [[Product - admin-console]]
- [[Product - agent-tools]]
- [[Product - crm]]
- [[Product - demo]]
- [[Product - email-automation]]
- [[Product - gmail]]
- [[Product - growth]]
- [[Product - installations]]
- [[Product - launch]]
- [[Product - missed-call]]
- [[Product - notifications]]
- [[Product - privacy]]
- [[Product - qa]]
- [[Product - receptionist]]
- [[Product - referrals]]
- [[Product - reliability]]
- [[Product - saas]]
- [[Product - sales-crm]]
- [[Product - scheduling]]
- [[Product - security]]
- [[Product - sms-automation]]
- [[Product - sms-receptionist]]
- [[Product - starter]]
- [[Product - support]]
- [[Product - telephony]]
- [[Product - website-services]]
- [[Shared libraries]]
- [[UI components]]
- [[Web pages]]
- [[Worker]]

## Important limits

This map groups source files into components; it is not a complete runtime trace or a guarantee that a feature is enabled. Lines are derived from static relative and `@/` imports, including type-only imports and literal dynamic imports. External packages, HTTP/provider calls, database relationships, config-driven wiring, generated code, and unresolved or computed imports are not fully represented. The Canvas shows a selected subset of the import connections. Source examples are paths in your project, not copied files.

## Project review

- [[TradeCatch - Folder inventory and cleanup]] — folder-by-folder guidance and limits.
- [[TradeCatch - Improvement candidates]] — evidence, proposed changes and verification.
- [[TradeCatch - Source file index]] — detailed TypeScript and Python import graph.
- [[Python voice agent]] — separate voice agent and its code files.
