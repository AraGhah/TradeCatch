# Incident 2026-12-07: "Database is unavailable" (CONNECT_TIMEOUT, dbdown-1996295)

Alert: `[TradeCatch CRITICAL] Database is unavailable`, sent 2026-12-07T17:56:38.508Z,
failure code `CONNECT_TIMEOUT`, database check "read failed, write failed",
reference `dbdown-1996295`. No resolution email followed, and no incident was
recorded.

## Summary

The database did not go down. Between 12:27 and 17:56 UTC, 11 scheduled
(per-minute) Worker runs that Cloudflare placed in **Singapore (SIN)** stalled on
their database sockets for about 260 seconds each. Runs from every other location
in the same minutes, and all other minutes, reached the database normally.

The stalls came from outside the code: most likely the network path between
Cloudflare SIN and the Supabase pooler in AWS us-west-2. That part is **not
confirmed** (see Limitations). What turned the stalls into a misleading,
unresolved CRITICAL alert, and hid 10 of the 11 failures, was in our code and is
fixed here:

1. `pg` waits forever by default. Eight of the nine pool factories set no
   connection timeout, and none set a query timeout. A stalled socket therefore
   held each failing run for ~260 s instead of failing.
2. The monitor's own heartbeat read had no time limit. In 10 of the 11 failing
   runs it hung behind a stalled socket, so the monitor neither stored a probe
   nor sent an alert. Only the 17:56 run failed fast enough (at connect, with
   CONNECT_TIMEOUT) to email.
3. A single failed read made the run send a CRITICAL email. There was no retry.
4. An outage that the monitor could only email about was recorded afterwards
   only through the gap in its heartbeat, and only when that gap was at least
   `monitor.gapMs` (4 minutes) long. At 17:56 the gap was 2 minutes, so no
   incident was recorded and no resolution email was sent.

## Evidence (all read-only)

| Source | Finding |
|---|---|
| Wrangler deployments | Production = version `801c5ab5` = git `0ca4d46f` (current `main`), deployed 2026-12-02 01:10 UTC. Nothing was deployed on 2026-12-07, so this is not a release regression. |
| Cloudflare GraphQL `workersInvocationsAdaptive`, cron | 2026-12-07: 11 `scriptThrewException` runs, **all in SIN** (12:27, 13:10, 13:32, 13:43, 14:16, 14:53, 15:38, 15:40, 16:58, 17:14, 17:56). Each had wall time 259.3–260.3 s and 21 subrequests (normal runs: 6). On 2026-12-01..06, SIN had 0 failures out of 111–144 runs/day. Normal per-minute wall time by location (p50): LAX 5.2 s, DFW 6.5 s, EWR 9 s, ICN 12.6 s, LHR 14 s, SIN 15.7 s, FRA 16 s. |
| `tc_monitor_probes` (production) | 12:00–18:05 UTC: database probes exist for 354 of 365 minutes. The 11 missing minutes are exactly the 11 failed SIN runs. Every stored probe succeeded (0.44–2.2 s). |
| Gmail | One "Database is unavailable" email for the 11 failures. |
| Postgres (production, read-only + rolled-back temp-table write) | PostgreSQL 17.11, running since 2026-10-17 (no restart or pause). 10 backends out of `max_connections` 60. No query active for more than 5 s. 0 deadlocks. 35 MB. Connect ~0.6 s, `SELECT 1` ~0.1 s, write OK. Monitor heartbeat current (19:03:38 UTC). |
| Supabase pooler `aws-1-us-west-2.pooler.supabase.com` | All three load-balancer IPs accept TCP and a full Postgres login from North America. |
| Cloudflare zone analytics | During the window, SIN served 57 monitor self-checks and 1 other request. No edge 5xx anywhere. The 17:56 SIN `/api/health` self-check took 20 s and still returned 200. Customer impact was effectively none. |
| Status pages | Supabase: no incident on Dec 5–7. Cloudflare: SIN (and other Asian locations) maintenance 18:00–22:00 UTC on Dec 7. That window starts after our failures; this is circumstantial only. |

## Fixes (this branch)

- **`src/lib/postgres-pool.ts`**: every managed pool gets `connectionTimeoutMillis`
  8 s and `query_timeout` 30 s unless it sets its own. Explicit settings are kept,
  never raised. 30 s is far above normal queries and below the server's 120 s
  `statement_timeout`. `Query read timeout` is classified as `QUERY_TIMEOUT`.
  New `classifyDatabaseFailure()` returns connectivity / authentication /
  overload / provider / configuration.
- **`src/product/email-automation/postgres-store.ts`**: it was the only store
  still on a raw `new Pool` (no timeouts, and not request-scoped on Workers). It
  now uses the shared `createPostgresPoolCache`.
- **`src/product/admin-console/db.ts`**: a lock request that fails (e.g. by the
  new query limit) discards its connection instead of returning it to the pool,
  so a later lock grant cannot sit on an idle pooled session.
- **Monitor (`watch.ts`, `collectors.ts`, `thresholds.ts`, `backoff.ts`)**:
  - The heartbeat read is bounded (`storageTimeoutMs` 6 s) and retried up to 3
    times with exponential backoff and full jitter (500 ms base, 2 s cap).
    Refused logins and missing settings are not retried.
  - The database probe also backs off between its attempts.
  - Stage logs carry `CONNECT_TIMEOUT` / `QUERY_TIMEOUT` and the failure class.
    These used to be logged as `UNKNOWN`.
  - The emergency email gains **Failure type** and **Checked from** (the
    Cloudflare location, read from the run's own cf-ray).
- **Outage ledger (`outage-ledger.ts`, `outage-ledger-object.ts`, `worker.ts`,
  `wrangler.jsonc`)**:
  - A Durable Object, `MonitorOutageLedger` (binding `MONITOR_OUTAGES`, migration
    `v2-monitor-outage-ledger`), keeps each outage outside Postgres. It stores
    only validated facts: times, failure codes, classes, location codes and
    dbdown windows.
  - The first run that can store again records each outage as **one** incident
    with its **original start time**, resolves it, and queues the
    `[TradeCatch RESOLVED]` email. That email names the dbdown range it closes.
  - Duplicates are prevented by the ledger's compare-and-acknowledge step and
    the engine's start-time check. The heartbeat-gap path is skipped for a
    period the ledger already covers.
  - If the ledger is unreachable, the alert still goes out and the gap fallback
    still applies.

Monitoring was not disabled and no alert was suppressed. A run that really
cannot store still sends the CRITICAL email; it now does so within about 30 s
instead of hanging.

## Verification

- `tests/unit/database-outage-lifecycle.test.ts` (27 tests). It covers:
  - real stalled sockets: a silent TCP server gives CONNECT_TIMEOUT; a fake
    Postgres that logs in and then never answers gives QUERY_TIMEOUT, and the
    pool recovers afterwards
  - failure classification and backoff
  - storage retry, hang bound, and no retry on 28P01
  - a replay of the 17:56 incident from failure to one resolved incident and one
    resolution email
  - long outages, failed acknowledgements, ledger down, email down, separate
    outages
  - the Durable Object handler's validation
- Full unit suite: 3805 tests, 0 failures. `tsc`, eslint, the secret scan and
  the Cloudflare binding-types check all pass.
- **Real PostgreSQL 16 (docker), real stall**: the container was paused during a
  monitor run (TCP accepted, nothing answered).
  - The stalled run ended in 27 s with `QUERY_TIMEOUT`, failure type
    Connectivity, emergency sent, and the outage recorded in the ledger.
  - After unpausing, the next run recorded one critical incident with
    `first_seen_at` equal to the failed run's time, resolved it, and delivered
    one `[TradeCatch RESOLVED] Resolved: Database was unavailable` email.
  - The ledger was empty afterwards. Two more runs made no duplicate. A
    read/write afterwards succeeded.
  - `admin-real-postgres` (advisory locks) passed against the same server.

## Limitations and remaining risks

- **The stall's own cause is unconfirmed.**
  - The Worker logs, which name the failing stage and code of each SIN run,
    could not be read: the Wrangler login lacks the Workers Observability scope
    (HTTP 403).
  - The Supabase project's Postgres/pooler logs are not in the connected Supabase
    organization.
  - The path could not be tested from Singapore.
- The 260 s figure is the platform's own socket give-up. Which exact operation
  stalled in the other jobs of those runs is inferred from the code, not
  observed.
- The fix is **not deployed**. Deploying creates the Durable Object class
  (data-free migration).
- Placement hints do not apply to cron invocations, so the scheduled jobs still
  run wherever Cloudflare places them (any colo worldwide, up to ~16 s per
  minute run from Europe/Asia).
- A run that hits a stall now still emails CRITICAL. That is correct (the
  platform could not use its database from there), but a regional path problem
  will keep producing alerts until the path recovers. The new "Checked from"
  line shows when it is one location.
- `query_timeout` stops the client waiting; the server may still finish the
  statement. Workers close request-scoped pools at the end of each invocation,
  so nothing lingers there.

## Recommendations

1. Owner: open Cloudflare dashboard → Workers → `tradecatch` → Observability →
   Logs for the 11 failed run times above (2026-12-07, 12:27–18:01 UTC), and
   look at `tradecatch.cron.route_failed`, `tradecatch.cron.failed`,
   `tradecatch.monitoring.stage_failed` and `tradecatch.postgres.idle_error`.
   Or grant the Wrangler token the Observability read scope so this can be done
   from the CLI.
2. Owner: Supabase dashboard → project logs (Pooler/Postgres) for the same
   window, filtered on connections from Cloudflare SIN egress.
3. If SIN keeps failing after this deploy, the "Checked from" line will show it.
   Open a Cloudflare support case with the cron run timestamps above.
4. Consider running the scheduled jobs through a placed `fetch` invocation
   (service binding to a Worker with `placement.region = "aws:us-west-2"`). This
   would cut per-minute wall time from up to 16 s to about 5 s and remove
   cross-ocean database paths. It is an architectural change and was not done
   here.
5. Keep the bounded-timeout rule for any new pool: use `createPostgresPool` /
   `createPostgresPoolCache`, never a raw `new Pool`.
