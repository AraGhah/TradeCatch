# TradeCatch - Improvement candidates

These are review candidates from static inspection on 2026-12-07, not fixes or measured speedups. Each should be verified against current requirements and tested before implementation. No project code was changed.

## 1. Conversation list: repeated database lookups

**Evidence:** `src/product/crm/service.ts:530` loads conversations, then loops and awaits `getCustomer`, optional `getLead`, and `latestMessage` separately for each conversation. PostgreSQL store methods are in `src/product/crm/postgres-store.ts:223`, `:309`, `:497`, and `:585`. Used by `src/app/[locale]/app/conversations/page.tsx:26` and `src/app/api/businesses/[id]/conversations/route.ts:14`.

**Why consider it:** With the PostgreSQL store, loading N conversations can require one list query and up to three further sequential queries per conversation. Latency may rise as the list grows; this is a code-path observation, not a benchmark.

**Possible improvement:** Add a store method that fetches the view with tenant-scoped joins and a latest-message query (for example a lateral join), or batch-load related records. Add pagination or an explicit limit if compatible with UI needs.

**Verify:** Compare query counts and latency on representative data; preserve organization isolation, ordering, missing-customer behavior, optional leads and latest-message selection. Test both memory and PostgreSQL stores.

Related: [[Product - crm]], [[API - businesses]], [[Web pages]].

## 2. Calendar backfill: query per appointment

**Evidence:** `src/product/scheduling/gcal/sync.ts:211` obtains a list of appointments and `:224` reads an event link inside the loop; `enqueue` can read it again at `:156`. PostgreSQL `getEventLink` is implemented at `src/product/scheduling/postgres-store.ts:550`.

**Why consider it:** Larger calendars can produce many sequential store calls and repeated lookups. No performance measurement was performed.

**Possible improvement:** Load relevant links in one query keyed by appointment ID and pass an already-read link into the enqueue path where safe. Consider batching writes.

**Verify:** Test concurrent backfill, existing legacy Google events, detached links, calendar changes, duplicates and retry behavior before changing the flow.

Related: [[Product - scheduling]].

## 3. Demo business listing: repeated organization lookups

**Evidence:** `src/product/demo/business-service.ts:225` loads organizations then sequentially fetches memberships and, when present, the owner for each organization. The admin endpoint calls it at `src/app/api/admin/demo-businesses/route.ts:18`.

**Why consider it:** This makes up to two further store calls per organization and can slow the admin listing as demo accounts accumulate.

**Possible improvement:** Batch-load owner memberships and users, or provide a store query that returns profiles. A bounded concurrency approach is simpler but does not reduce query count.

**Verify:** Preserve fallback to the first member, accounts without members, tenant scoping, ordering and memory-store behavior; measure before and after.

Related: [[Product - demo]], [[Product - saas]], [[API - admin]].

## 4. Admin date helpers repeat validation

**Evidence:** `src/components/admin/console/ui.tsx:165` and `:175` both check for missing or invalid timestamps, choose the locale and format a date; the first also formats time.

**Possible improvement:** Extract one small private formatter with an option for time, keeping the two exported wrappers so call sites remain clear. This removes a small amount of duplication, not a performance bottleneck.

**Verify:** Check invalid/missing dates and exact English/French output for both wrappers. Do not blindly merge the two `formatMoney` functions: the admin version accepts cents and currency while `src/components/app/dashboard/format.ts:21` accepts whole amounts in CAD and rounds differently.

Related: [[UI components]].

## 5. Documented scheduler wiring gap

**Evidence:** `README.md:28` and `:122` state renewal and reactivation endpoints exist but are not wired into the cron map. Check the current map in `src/lib/cloudflare-scheduler.ts` and the endpoint implementations before changing it.

**Possible improvement:** If those features should run automatically, design scheduled invocation with the existing authentication, idempotency, monitoring and deployment controls. If intentionally manual, clarify this in product and operational documentation.

**Verify:** Test on isolated data, account for retries and duplicate sends, and confirm schedule/plan requirements. Do not enable production jobs as part of this documentation review.

Related: [[Worker]], [[Shared libraries]], [[Product - crm]].

## 6. Graph and documentation freshness

The source maps are generated snapshots; they do not automatically track edits. Add an agreed regeneration step or a CI documentation check only if maintaining this map proves useful. Static imports do not capture all runtime, database, URL, configuration, build, Python, or external-provider relationships.

See [[TradeCatch - Folder inventory and cleanup]] for deletion guidance, [[TradeCatch - Source file index]] for individual code files, and [[TradeCatch - Import evidence]] for grouped TypeScript connections.
