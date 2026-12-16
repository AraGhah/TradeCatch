# TradeCatch - Folder inventory and cleanup

Snapshot of folders visible on 2026-12-07 at `C:/dev/tradecatch`. Counts are immediate children, not total sizes. Categories are review guidance, not proof that deletion is safe. No folders were deleted.

## What you can delete

**Keep `backups/` indefinitely.** TradeCatch’s written retention policy requires keeping every portable database dump together with its checksum and snapshot manifest. Its backup script records indefinite retention. Git ignores these files because they contain customer data. See `docs/BACKUP_AND_RECOVERY.md` lines 29–35 and `scripts/db-backup.js` lines 99–112.

**For disk space, start with the first two rows.** Both are local compiler caches. Together they held 1,316,237,262 bytes (about **1.23 GiB**) on December 7, 2026. Stop local builds and development servers using this checkout before clearing either directory. Only clear the named subdirectories.

| Exact path relative to the project | What I verified | Effect of deleting it |
| --- | --- | --- |
| `.next/cache/webpack/` | 30 compiler pack files, including previous pack versions, across the client, edge, and server production cache folders. 976,813,882 bytes. | Webpack rebuilds its cache when next used. The next Webpack compilation may take longer. |
| `.next/cache/turbopack/` | 31 files of Turbopack’s versioned filesystem cache. 339,423,380 bytes. The installed Next.js guide describes this cache as reusable between builds. | Turbopack rebuilds its cache when next used. The next Turbopack compilation may take longer. |
| `agents/receptionist/__pycache__/` | All 37 entries were compiled Python files with matching `.py` source present. 796,186 bytes. | Once the voice agent and tests are stopped, these bytecode files can be cleared. Python can compile their sources on the next import. |
| `tsconfig.tsbuildinfo` | The root TypeScript config enables incremental compilation. This file held 596,126 bytes. | Clear between type-check runs. The next incremental run recomputes its bookkeeping. |

I checked these exact paths against Git’s index. All four are untracked. Sizes are file lengths at inspection time and can change. The installed Next.js guides explain how the compiler reuses this data. See `01-app/02-guides/ci-build-caching.md` and `01-app/03-api-reference/05-config/01-next-config-js/turbopackFileSystemCache.md` under `node_modules/next/dist/docs/`.

## Source code to review before deletion

**One candidate pair.** `src/components/ui/receptionist-call-phone.tsx` (933 lines) draws an animated phone for a marketing preview. `src/components/ui/receptionist-call-copy.ts` (136 lines) builds the preview script and imports a type from the phone component. The repository search found their paths and exported names only inside this pair in code. The live receptionist and telephony services are separate modules.

I checked the repository’s `tsconfig.json` with the installed TypeScript compiler twice in memory. With both files present it checked 1,352 root files. With both hidden it checked 1,350. Both runs passed with zero diagnostics. Before removing this pair permanently, verify a production build and the English and French public demo pages with the files absent. Those runtime checks are still outstanding.

Two examples **to keep** show why a zero on the application import graph is insufficient. `next.config.ts:9` imports `password-link-headers.ts` for the set-password pages. `scripts/demo-media.ts:23` loads the demo video timeline to produce media.

## Keep during routine cleanup

- **Recovery data.** Keep `backups/`, all portable dumps, their checksums and manifests, and the restore tooling. Keep `.artifacts/` as a whole. It contains `branches-before-cleanup-20261110.bundle` (849,285,135 bytes) alongside PostgreSQL-related directories and release material. The Git bundle can preserve branch history independently of the current checkout.
- **Current working environment.** Keep `node_modules/`, the full `.next/` and `.open-next/` build outputs, and `.wrangler/` including its local state. Removing these wholesale can interrupt local operation, checks or deployment.
- **Git and project files.** Keep `.git/`, `.worktrees/`, the Obsidian vault, source, tests, configs, media, documents and scripts. The inventory below describes the role of each folder.
- **Last test result.** At inspection, `test-results/` held one 45-byte Playwright marker recording a passed run. Clearing it would discard that run history for negligible space.

## Top-level decisions

### `.artifacts/`

Keep the entire folder. It holds a Git backup bundle and PostgreSQL-related material alongside generated output.

### `.claude/`

Local/project assistant configuration. Preserve until its use and contents are reviewed.

### `.git/`

Git metadata and history. Keep; deletion removes repository history and Git state.

### `.github/`

Repository workflows and automation. Keep unless individual workflows have been reviewed.

### `.impeccable/`

Design/tooling configuration. Preserve until its use and contents are reviewed.

### `.next/`

Next.js generated build/cache. Rebuildable in principle; remove only with servers stopped and a rebuild planned.

### `.open-next/`

Generated OpenNext build output; required by Cloudflare build/deploy until regenerated.

### `.worktrees/`

Other checkouts. Do not delete blindly; inspect worktree registration and uncommitted changes with Git.

### `.wrangler/`

Wrangler local state/cache; may contain useful local development data. Review before cleanup.

### `TradeCatch/`

Existing Obsidian vault and personal notes. Preserve.

### `Videos/`

Keep the video assets and source media.

### `agents/`

Voice agent source and tests; separately deployed or invoked code may not appear in the web app dependency graph.

### `backups/`

Keep indefinitely. Store every portable dump together with its checksum and snapshot manifest under the project recovery policy.

### `contracts/`

Contract documents. Business/legal value requires owner review.

### `docs/`

Project documentation and operational guides. Review individual files for retention or consolidation.

### `founder/`

Founder/business planning documents. Owner content; not established as disposable.

### `node_modules/`

Keep for local development, builds and checks. Removing installed dependencies interrupts these workflows.

### `proof-assets/`

Project proof/demo assets. Usage and retention require review.

### `public/`

Static assets delivered by the web server. Their use may be through URLs rather than source imports.

### `scripts/`

Build, deployment, maintenance, migration and verification scripts. Some are referenced by package.json and CI.

### `src/`

Application source, route handlers, domain logic and assets. Do not delete based only on static import counts.

### `test-results/`

Keep for run history. The observed folder contains only a 45-byte last-run marker.

### `tests/`

Verification and regression tests. May not ship in production but support safe development.

### Other configuration directories

Keep until their role is understood. Hidden does not mean unused.

## Every enumerated folder

Some folders appear as a single inventory row when the scan skipped their contents. These include build output, dependencies, Git metadata, worktrees, backups, the Obsidian vault and Python caches. Links to the detailed component and source maps cover application code rather than these excluded descendants.

| Folder | Immediate subfolders | Immediate files | Interpretation |
| --- | ---: | ---: | --- |
| `./` | 23 | 27 | Project root |
| `.artifacts/` | 11 | 88 | KEEP (includes Git branch backup bundle and PostgreSQL-related material) |
| `.claude/` | 1 | 0 | Local/project assistant configuration |
| `.claude/skills/` | 1 | 0 | Local/project assistant configuration |
| `.claude/skills/receptionist-voice-optimization/` | 3 | 1 | Local/project assistant configuration |
| `.claude/skills/receptionist-voice-optimization/references/` | 0 | 7 | Local/project assistant configuration |
| `.claude/skills/receptionist-voice-optimization/scripts/` | 0 | 4 | Local/project assistant configuration |
| `.claude/skills/receptionist-voice-optimization/tests/` | 0 | 3 | Local/project assistant configuration |
| `.git/` | 8 | 11 | Git metadata and history; descendants not inspected |
| `.github/` | 1 | 1 | Repository workflows and automation |
| `.github/workflows/` | 0 | 3 | Repository workflows and automation |
| `.impeccable/` | 0 | 2 | Design/tooling configuration |
| `.next/` | 9 | 16 | Keep full build output. Only the two compiler caches above are listed for cleanup. |
| `.open-next/` | 8 | 1 | Generated OpenNext build output; required by Cloudflare build/deploy until regenerated; descendants not inspected |
| `.worktrees/` | 50 | 0 | Other checkouts; descendants not inspected |
| `.wrangler/` | 6 | 0 | Wrangler local state/cache; may contain useful local development data; descendants not inspected |
| `agents/` | 1 | 1 | Voice agent source and tests; separately deployed or invoked code may not appear in the web app dependency graph |
| `agents/receptionist/` | 2 | 53 | Voice agent source and tests; separately deployed or invoked code may not appear in the web app dependency graph |
| `agents/receptionist/__pycache__/` | 0 | 37 | Generated Python bytecode; rebuildable, inspect active processes before cleanup; descendants not inspected |
| `agents/receptionist/live_eval/` | 1 | 9 | Voice agent source and tests; separately deployed or invoked code may not appear in the web app dependency graph |
| `agents/receptionist/live_eval/calls/` | 0 | 2 | Voice agent source and tests; separately deployed or invoked code may not appear in the web app dependency graph |
| `backups/` | 1 | 6 | KEEP indefinitely (dump + checksum + manifest together) |
| `contracts/` | 1 | 4 | Contract documents |
| `contracts/schedules/` | 0 | 3 | Contract documents |
| `docs/` | 2 | 70 | Project documentation and operational guides |
| `docs/p0-2026-10-24/` | 0 | 9 | Project documentation and operational guides |
| `docs/p1-2026-10-24/` | 0 | 35 | Project documentation and operational guides |
| `founder/` | 3 | 21 | Founder/business planning documents |
| `founder/board/` | 0 | 4 | Founder/business planning documents |
| `founder/panel/` | 2 | 4 | Founder/business planning documents |
| `founder/panel/answers/` | 0 | 20 | Founder/business planning documents |
| `founder/panel/briefs/` | 0 | 20 | Founder/business planning documents |
| `founder/panel-v1/` | 2 | 4 | Founder/business planning documents |
| `founder/panel-v1/answers/` | 0 | 20 | Founder/business planning documents |
| `founder/panel-v1/briefs/` | 0 | 20 | Founder/business planning documents |
| `node_modules/` | 499 | 1 | Installed dependencies; descendants not inspected |
| `proof-assets/` | 0 | 2 | Project proof/demo assets |
| `public/` | 3 | 0 | Static assets delivered by the web server |
| `public/demo-audio/` | 2 | 0 | Static assets delivered by the web server |
| `public/demo-audio/en/` | 0 | 6 | Static assets delivered by the web server |
| `public/demo-audio/fr/` | 0 | 6 | Static assets delivered by the web server |
| `public/demo-video/` | 1 | 0 | Static assets delivered by the web server |
| `public/demo-video/stories/` | 1 | 3 | Static assets delivered by the web server |
| `public/demo-video/stories/captions/` | 0 | 2 | Static assets delivered by the web server |
| `public/help/` | 0 | 20 | Static assets delivered by the web server |
| `scripts/` | 2 | 37 | Build, deployment, maintenance, migration and verification scripts |
| `scripts/lib/` | 0 | 3 | Build, deployment, maintenance, migration and verification scripts |
| `scripts/sql/` | 0 | 1 | Build, deployment, maintenance, migration and verification scripts |
| `src/` | 7 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/` | 4 | 7 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/` | 26 | 4 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/about/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/acceptable-use-policy/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/accessibility-statement/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/account-recovery/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/` | 17 | 3 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/account-recovery/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/analytics/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/audit-logs/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/billing/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/businesses/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/businesses/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/installations/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/launch/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/` | 7 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/api/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/costs/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/database/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/deployments/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/errors/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/jobs/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/monitoring/receptionist/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/payments/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/pilots/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/qa/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/referrals/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/sales/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/subscriptions/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/support/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/system-health/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/admin/website-requests/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/` | 25 | 5 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/[...missing]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/analytics/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/automations/` | 4 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/automations/history/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/automations/missed-call/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/automations/quotes/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/automations/templates/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/bookings/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/bookings/availability/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/bookings/services/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/calls/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/calls/settings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/conversations/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/email/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/feedback/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/help/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/help/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/inbox/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/leads/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/leads/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/mail/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/mail/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/notifications/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/notifications/escalation/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/onboarding/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/pipeline/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/quotes/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/receptionist/` | 3 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/receptionist/fallback/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/receptionist/privacy/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/receptionist/voice/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/referrals/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/reviews/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/` | 6 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/account/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/calendar/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/notifications/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/security/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/sms-receptionist/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/settings/team/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/support/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/support/[ticketId]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/support/diagnostics/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/test-center/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/test-center/live-phone/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/timeline/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/website-leads/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/app/website-services/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/billing/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/book-audit/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/cookie-policy/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/demo-video/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/emergency-service-disclaimer/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/faq/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/forgot-password/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/help/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/help/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/how-it-works/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/industries/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/login/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/one-pager/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/pricing/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/privacy-policy/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/receptionist/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/referral/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/services/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/set-password/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/terms-of-service/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/[locale]/website-request/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/` | 28 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/` | 26 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/account-recovery/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/account-recovery/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/announcements/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/audit-logs/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/businesses/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/businesses/[id]/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/businesses/[id]/role/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/businesses/[id]/status/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/demo-businesses/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/demo-businesses/[id]/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/demo-businesses/[id]/reset/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/demo-businesses/[id]/seed/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/deployments/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/health/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/health/revision/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/incidents/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/incidents/[id]/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/incidents/[id]/acknowledge/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/incidents/[id]/resolve/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/installations/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/launch-readiness/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/me/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/` | 7 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/calls/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/costs/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/errors/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/integrations/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/jobs/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/overview/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/monitoring/test/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/notification-failures/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/overview/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/payments/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/pilots/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/pilots/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/platform/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/qa/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/recovery/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/recovery/jobs/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/recovery/jobs/[id]/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/recovery/jobs/[id]/retry/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/referrals/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/sales-leads/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/security/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/security/incidents/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/subscriptions/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/subscriptions/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/support/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/support/tickets/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/support/tickets/[ticketId]/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/support/tickets/[ticketId]/messages/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/system-alerts/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/website-requests/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/admin/website-requests/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/` | 24 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/analytics/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/api-keys/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/bookings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/contracts/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/contracts/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/crm-webhooks/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/crm-webhooks/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/dashboard/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/email-automation/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/` | 6 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/callback/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/connect/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/disconnect/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/messages/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/messages/[id]/` | 2 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/messages/[id]/attachment/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/messages/[id]/read/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/status/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/gmail/sync/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/inbox/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/leads/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/me/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/overview/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/pipeline/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/quotes/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/receptionist/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/receptionist/voice/` | 4 | 2 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/receptionist/voice/challenge/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/receptionist/voice/clone/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/receptionist/voice/preview/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/receptionist/voice/revoke/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/referrals/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/referrals/link/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/reviews/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/settings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/sms-receptionist/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/switch-organization/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/team/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/team/technicians/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/timeline/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/website-leads/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/app/website-services/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/` | 11 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/account-recovery/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/admin-token/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/callback/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/change-password/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/forgot-password/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/logout/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/magic-link/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/password-login/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/refresh/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/session/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/set-password/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/auth/set-password/check/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/automations/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/automations/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/billing/` | 4 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/billing/checkout/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/billing/overage-invoices/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/billing/overage-invoices/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/billing/portal/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/billing/usage-overage/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/book-audit/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/book-audit/notifications/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/book-audit/notifications/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/` | 29 | 2 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/` | 5 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/deletion-request/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/export/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/lifecycle/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/profile/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/requests/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/requests/[requestId]/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/account/requests/[requestId]/withdraw/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-call-handling/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-receptionist/` | 4 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-receptionist/activate/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-receptionist/calls/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-receptionist/calls/[callId]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-receptionist/deactivate/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/ai-receptionist/test/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointment-settings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointments/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointments/[appointmentId]/` | 3 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointments/[appointmentId]/approve/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointments/[appointmentId]/cancel/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointments/[appointmentId]/reschedule/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/appointments/test/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automation-history/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automation-jobs/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automation-jobs/[jobId]/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automation-jobs/[jobId]/cancel/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automation-templates/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automation-templates/[templateId]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automations/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automations/[automationId]/` | 3 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automations/[automationId]/activate/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automations/[automationId]/deactivate/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/automations/[automationId]/test/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/availability/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/` | 6 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/calcom/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/calendars/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/connect/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/disconnect/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/status/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calendar/sync/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/call-routing/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calls/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calls/[callId]/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calls/[callId]/events/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/calls/test/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/conversations/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/conversations/[conversationId]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/diagnostics/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/escalation-rules/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/fallback-settings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/feedback/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/knowledge/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/leads/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/leads/[leadId]/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/leads/[leadId]/messages/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/leads/simulate/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notification-history/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notification-preferences/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/` | 4 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/[notificationId]/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/[notificationId]/acknowledge/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/[notificationId]/read/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/read-all/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/test/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/notifications/unread-count/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/phone-settings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/privacy/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/privacy/requests/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/security/` | 2 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/security/mfa/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/security/sessions/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/security/sessions/[sessionId]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/service-types/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/support/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/support/tickets/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/support/tickets/[ticketId]/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/support/tickets/[ticketId]/messages/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/businesses/[id]/transfer-settings/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/calendar/` | 2 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/calendar/google/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/calendar/google/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/calendar/oauth/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/calendar/oauth/callback/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/client-error/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/email/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/email/unsubscribe/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/gmail/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/gmail/sync/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/gmail/sync/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/` | 8 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/contract-renewals/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/contract-renewals/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/crm/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/crm/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/email/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/email/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/live-demo/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/owner-briefing/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/owner-briefing/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/reactivation/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/reactivation/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/reminders/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/reminders/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/reviews/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/growth/reviews/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/health/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/help/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/help/articles/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/help/articles/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/installations/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/installations/verify/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/` | 5 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/escalations/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/escalations/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/leads/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/leads/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/ops/` | 3 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/ops/link-organization/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/ops/provision-number/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/ops/provision-organization/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/retention/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/retention/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/missed-call/sandbox/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/monitoring/` | 3 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/monitoring/ingest/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/monitoring/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/monitoring/watch/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/notifications/` | 2 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/notifications/daily-summary/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/notifications/daily-summary/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/notifications/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/ops/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/ops/demo/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/ops/demo/reset/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/` | 7 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/agent/` | 4 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/agent/appointments/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/agent/availability/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/agent/book/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/agent/report/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/agent-config/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/calls/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/calls/[id]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/demo/` | 1 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/demo/voice/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/ops/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/ops/profile/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/sandbox/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/receptionist/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/referrals/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/referrals/submit/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/scheduling/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/scheduling/reconcile/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/starter/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/starter/quotes/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/starter/quotes/tick/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/` | 2 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/sms/` | 2 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/sms/inbound/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/sms/status/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/voice/` | 3 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/voice/inbound/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/voice/receptionist/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/voice/receptionist/[step]/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/twilio/voice/status/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/voice/` | 2 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/voice/relay/` | 1 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/voice/relay/turn/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/voice/socket/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/` | 4 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/gmail/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/google-calendar/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/stripe/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/twilio/` | 4 | 0 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/twilio/dial-result/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/twilio/relay-ended/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/twilio/status/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/webhooks/twilio/voice/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/website-leads/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/api/website-requests/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/health/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/app/ready/` | 0 | 1 | Application source, route handlers, domain logic and assets |
| `src/components/` | 8 | 43 | Application source, route handlers, domain logic and assets |
| `src/components/admin/` | 1 | 19 | Application source, route handlers, domain logic and assets |
| `src/components/admin/console/` | 0 | 10 | Application source, route handlers, domain logic and assets |
| `src/components/app/` | 1 | 86 | Application source, route handlers, domain logic and assets |
| `src/components/app/dashboard/` | 0 | 4 | Application source, route handlers, domain logic and assets |
| `src/components/call-demo/` | 0 | 11 | Application source, route handlers, domain logic and assets |
| `src/components/demo-video/` | 0 | 4 | Application source, route handlers, domain logic and assets |
| `src/components/home/` | 0 | 5 | Application source, route handlers, domain logic and assets |
| `src/components/motion/` | 0 | 3 | Application source, route handlers, domain logic and assets |
| `src/components/support/` | 0 | 2 | Application source, route handlers, domain logic and assets |
| `src/components/ui/` | 0 | 17 | Application source, route handlers, domain logic and assets |
| `src/fonts/` | 0 | 14 | Application source, route handlers, domain logic and assets |
| `src/i18n/` | 0 | 5 | Application source, route handlers, domain logic and assets |
| `src/lib/` | 2 | 56 | Application source, route handlers, domain logic and assets |
| `src/lib/client/` | 0 | 9 | Application source, route handlers, domain logic and assets |
| `src/lib/validation/` | 0 | 3 | Application source, route handlers, domain logic and assets |
| `src/messages/` | 0 | 2 | Application source, route handlers, domain logic and assets |
| `src/product/` | 28 | 0 | Application source, route handlers, domain logic and assets |
| `src/product/account-export/` | 0 | 4 | Application source, route handlers, domain logic and assets |
| `src/product/admin/` | 0 | 4 | Application source, route handlers, domain logic and assets |
| `src/product/admin-console/` | 0 | 9 | Application source, route handlers, domain logic and assets |
| `src/product/agent-tools/` | 3 | 6 | Application source, route handlers, domain logic and assets |
| `src/product/agent-tools/agents/` | 0 | 3 | Application source, route handlers, domain logic and assets |
| `src/product/agent-tools/evals/` | 0 | 4 | Application source, route handlers, domain logic and assets |
| `src/product/agent-tools/migrations/` | 0 | 2 | Application source, route handlers, domain logic and assets |
| `src/product/crm/` | 0 | 12 | Application source, route handlers, domain logic and assets |
| `src/product/demo/` | 0 | 3 | Application source, route handlers, domain logic and assets |
| `src/product/email-automation/` | 0 | 10 | Application source, route handlers, domain logic and assets |
| `src/product/gmail/` | 0 | 14 | Application source, route handlers, domain logic and assets |
| `src/product/growth/` | 0 | 9 | Application source, route handlers, domain logic and assets |
| `src/product/installations/` | 0 | 4 | Application source, route handlers, domain logic and assets |
| `src/product/launch/` | 0 | 5 | Application source, route handlers, domain logic and assets |
| `src/product/missed-call/` | 1 | 23 | Application source, route handlers, domain logic and assets |
| `src/product/missed-call/migrations/` | 0 | 2 | Application source, route handlers, domain logic and assets |
| `src/product/notifications/` | 0 | 15 | Application source, route handlers, domain logic and assets |
| `src/product/privacy/` | 0 | 5 | Application source, route handlers, domain logic and assets |
| `src/product/qa/` | 0 | 5 | Application source, route handlers, domain logic and assets |
| `src/product/receptionist/` | 1 | 56 | Application source, route handlers, domain logic and assets |
| `src/product/receptionist/custom-voice/` | 0 | 9 | Application source, route handlers, domain logic and assets |
| `src/product/referrals/` | 0 | 12 | Application source, route handlers, domain logic and assets |
| `src/product/reliability/` | 0 | 23 | Application source, route handlers, domain logic and assets |
| `src/product/saas/` | 1 | 34 | Application source, route handlers, domain logic and assets |
| `src/product/saas/auth/` | 0 | 19 | Application source, route handlers, domain logic and assets |
| `src/product/sales-crm/` | 0 | 3 | Application source, route handlers, domain logic and assets |
| `src/product/scheduling/` | 2 | 17 | Application source, route handlers, domain logic and assets |
| `src/product/scheduling/calcom/` | 0 | 5 | Application source, route handlers, domain logic and assets |
| `src/product/scheduling/gcal/` | 0 | 6 | Application source, route handlers, domain logic and assets |
| `src/product/security/` | 0 | 11 | Application source, route handlers, domain logic and assets |
| `src/product/sms-automation/` | 0 | 13 | Application source, route handlers, domain logic and assets |
| `src/product/sms-receptionist/` | 0 | 7 | Application source, route handlers, domain logic and assets |
| `src/product/starter/` | 0 | 9 | Application source, route handlers, domain logic and assets |
| `src/product/support/` | 0 | 11 | Application source, route handlers, domain logic and assets |
| `src/product/telephony/` | 0 | 20 | Application source, route handlers, domain logic and assets |
| `src/product/website-services/` | 0 | 8 | Application source, route handlers, domain logic and assets |
| `test-results/` | 0 | 1 | Ignored test output; descendants not inspected |
| `tests/` | 3 | 49 | Verification and regression tests |
| `tests/qa/` | 0 | 1 | Verification and regression tests |
| `tests/support/` | 0 | 14 | Verification and regression tests |
| `tests/unit/` | 2 | 275 | Verification and regression tests |
| `tests/unit/helpers/` | 0 | 1 | Verification and regression tests |
| `tests/unit/support/` | 0 | 4 | Verification and regression tests |
| `TradeCatch/` | 1 | 2 | Existing Obsidian vault and personal notes; descendants not inspected |
| `Videos/` | 3 | 0 | Keep the video assets and source media |
| `Videos/_official_voice/` | 0 | 8 | Keep the video assets and source media |
| `Videos/_site_probe/` | 0 | 0 | Keep the video assets and source media |
| `Videos/ads_v2/` | 3 | 0 | Keep the video assets and source media |
| `Videos/ads_v2/_source/` | 3 | 17 | Keep the video assets and source media |
| `Videos/ads_v2/_source/__pycache__/` | 0 | 9 | Generated Python bytecode; rebuildable, inspect active processes before cleanup; descendants not inspected |
| `Videos/ads_v2/_source/assets/` | 3 | 0 | Keep the video assets and source media |
| `Videos/ads_v2/_source/assets/music/` | 0 | 9 | Keep the video assets and source media |
| `Videos/ads_v2/_source/assets/sfx/` | 0 | 49 | Keep the video assets and source media |
| `Videos/ads_v2/_source/assets/voice/` | 2 | 2 | Keep the video assets and source media |
| `Videos/ads_v2/_source/assets/voice/en/` | 0 | 46 | Keep the video assets and source media |
| `Videos/ads_v2/_source/assets/voice/fr/` | 0 | 46 | Keep the video assets and source media |
| `Videos/ads_v2/_source/ui/` | 0 | 2 | Keep the video assets and source media |
| `Videos/ads_v2/captions/` | 0 | 13 | Keep the video assets and source media |
| `Videos/ads_v2/web/` | 0 | 6 | Keep the video assets and source media |
