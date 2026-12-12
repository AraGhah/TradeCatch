# Incident 2026-12-07: "Database responses are slow" (WARNING)

- Diagnostic reference: `inc_c2e68848-694a-4f37-a24c-4400e8390b28`
- Request reference: `mon_4819c370-0475-4da2-b738-58ebf792e6dd`
- Raised 2026-12-07 21:50:45 UTC: five database checks in a row (21:46:38 to
  21:50:38 UTC) took 1,510, 1,846, 1,658, 1,736 and 1,616 ms. The threshold is
  1,500 ms.
- Production code at the time: `0ca4d46f` (deployed 2026-12-02 01:10 UTC).

## Root cause (confirmed)

The database was not slow. The check timed the wrong thing.

`probeDatabase` started its stopwatch before its first query. On Cloudflare
Workers a socket cannot outlive the invocation that opened it
(`src/lib/postgres-pool.ts`), so every per-minute run opens a new connection
before that query: TCP, the pooler's startup and SASL login. That is about
five network round trips to the Supabase pooler in AWS us-west-2, from
wherever Cloudflare placed the cron. Scheduled runs are not placed near the
database: they ran in LAX, DFW, EWR, ICN, LHR, SIN and FRA (see
`INCIDENT-2026-12-07-DATABASE-CONNECT-TIMEOUT.md`). The 1,500 ms "slow" rule
was therefore judging network distance and connection setup, of which the
database's own work was well under 1 ms.

Evidence:

| Source | Finding |
| --- | --- |
| `pg_stat_statements` (production, read-only) | The check's write (`INSERT INTO mc_ops_meta … ON CONFLICT`) runs in 0.55 ms on average; `SELECT 1` is negligible. |
| `tc_monitor_probes` (production, 2026-12-05 02:00 to 2026-12-08 03:00 UTC) | Every hour, the check's median is 800 to 1,230 ms and its p90 1,300 to 1,840 ms. About 15% of checks are at or above 1,500 ms, every day. Runs of three slow checks in a row happen several times a day. Five in a row happened at 19:10 to 19:14 and 21:46 to 21:50 on Dec 7. This is the normal shape of the measurement, not an event. |
| Website checks of the same minutes | 21:46 to 21:50: page and API answered 200 in 392 to 1,432 ms. No errors. |
| Postgres (production, read-only) | PostgreSQL 17.11, up since 2026-10-17. 11 client backends out of `max_connections` 60. 0 lock waits, 0 deadlocks, 100.00% cache hit ratio, 35 MB database. |
| Measured from this workstation (≈88 ms RTT) | New connection 407 to 506 ms; `SELECT 1` on an open connection 80 to 133 ms (≈1 RTT). |
| Reproduction with added latency (below) | Old check: p50 985 ms at +80 ms RTT, and 1,442 to 1,510 ms at +180 ms RTT. These are the production median and the incident's values. |

Hourly medians on Dec 7 from 14:00 to 22:00 UTC (1,100 to 1,230 ms) were
higher than on Dec 5 and 6 (≈1,000 to 1,050 ms). Cloudflare had announced
maintenance in Asian locations from 18:00 to 22:00 UTC on Dec 7, which could
move cron placement. That is plausible but **unconfirmed**: per-run placement
(`coloCode`) could not be read this time (see Limitations).

## Bottlenecks found

1. **The check measured connection setup as database latency** (the cause).
2. **The check could open two connections.** It used `pool.query` twice, so a
   job running beside it in the same invocation could take the idle connection
   between the read and the write.
3. **`tc_health_checks` grew without limit.** Each health overview inserts one
   row per service and nothing removed them: 42,308 rows (9.9 MB) by Dec 7,
   ≈881 more a day. `listHealth()` (`SELECT DISTINCT ON (service) …`) reads
   and sorts the whole table. It is the database's most expensive statement:
   4,678 calls, 266 ms mean, 1,164 ms max, 1,246 s total. The sort spills to
   disk (external merge, 5.3 MB, 133 to 473 ms per run in EXPLAIN ANALYZE),
   which explains most of the 29,410 temp files since the stats reset. Only the
   newest row per service is ever read.
4. **The monitor saved its probes one statement at a time:** three inserts a
   minute, each a full round trip from a distant location.

Checked and **not** a cause:

- Connection limits: 11 of 60 in use. Pools are `max: 5` per invocation.
- Locks: no waiting locks at the time of the check. One historical outlier:
  `pg_advisory_xact_lock` has a 57 s maximum (mean 1.6 ms over 135,641 calls).
  It is used by notifications, SaaS, Stripe billing and scheduling, not by the
  monitor. See Remaining risks.
- Concurrency: ten checks at once answer like one (p50 210 vs 225 ms, 0
  failures).
- Background jobs: the per-minute chain runs sequentially, one connection at a
  time. The monitor runs beside it with at most one more connection.
- The monitor's own load: per minute, a few small statements plus a bucket
  upsert caused by its two self-probes. That is real but small. The probe
  inserts are reduced by this change; nothing in it is near the cost of item 3.
- Relation to earlier incidents: the same underlying fact, cron runs placed far
  from us-west-2, is behind the CONNECT_TIMEOUT stalls in SIN earlier on Dec 7.
  This incident is the mild end of it: slow handshakes, not hung sockets. It is
  not a database availability problem, and Nov 24 / Nov 25 had other causes.

## Fixes (branch `resolve-database-performance-issue`)

| File | Change |
| --- | --- |
| `src/product/reliability/collectors.ts` | `probeDatabase` borrows one connection, times getting it apart (`connectMs`), and times the read and the write on it (`durationMs`, the value the slow rule judges). Availability is judged as before: getting the connection and reading share `probeTimeoutMs`, and the write has its own. A connection that failed or timed out is closed, never reused, and one that arrives after the check gave up is closed on arrival. Targets that can only `query` (tests) keep working. |
| `src/product/reliability/watch.ts` | The run result carries `databaseTiming { responseMs, connectMs }`. One `tradecatch.monitoring.database_probe` log line per run gives the split for future investigations. The run's probes are saved in one statement. |
| `src/product/reliability/store.ts`, `postgres-store.ts` | New `saveProbes(rows)` (one multi-row INSERT). The hourly prune removes `tc_health_checks` history older than `retention.healthCheckDays` (7), always keeping each service's newest row, in one ranked pass (173 ms against production's 42k rows, read-only EXPLAIN). |
| `src/product/reliability/thresholds.ts` | `retention.healthCheckDays: 7`. **No threshold or timeout was changed** (`slowMs` 1,500, `slowConsecutive` 5 and `probeTimeoutMs` 2,500 are the same). |

No schema migration, no new binding, no deploy step beyond a normal release.

## Measurements

Database check against the **production database**, using the real code of
`main` ("before") and of this branch ("after"). Each run has a new pool, as in a
Worker. The check's heartbeat write was replaced by `SELECT $1::text` (same
single round trip, no write to production). Extra latency was added with a
local TCP delay proxy to model distant Cloudflare locations. Script:
scratchpad `bench-probe.ts`.

| Path | Before: value judged by the slow rule | After: value judged (database response) | After: connection setup (reported apart) |
| --- | --- | --- | --- |
| Direct (≈88 ms RTT), 30 runs | p50 574, p90 724, max 778 ms | p50 187, p90 234, max 282 ms | p50 380, p90 500 ms |
| +80 ms RTT (≈ production median), 20 runs | p50 985, p90 1,104, max 1,149 ms | p50 368, p90 418, max 469 ms | p50 618, p90 671 ms |
| +180 ms RTT (≈ the incident), 20 runs | p50 1,442, p90 1,481, max 1,510 ms (1 ≥ 1,500) | p50 573, p90 604, max 657 ms (0 ≥ 1,500) | p50 871, p90 923 ms |
| Concurrency: 1 vs 10 checks at once, 3 rounds each | n/a | p50 210 vs 225 ms, max 229 vs 339 ms, 0 failed | p50 395 vs 422 ms |

The new value still includes two network round trips, so a database that really
slows down (locks, CPU, I/O) still crosses 1,500 ms and still raises the
warning. That is covered by a test.

`listHealth()` at production scale (PGlite, 42,308 rows, 26 services, 5 runs):
median **69.9 ms before → 18.4 ms after** the first prune (5,923 rows left).
The first prune removed 36,385 rows in 181 ms. Every service's newest row was
unchanged. In production the before figure is 133 to 473 ms with a disk sort.
The after figure has not been measured in production; that needs the deploy.

## Tests

- New `tests/unit/database-probe-timing.test.ts` (7 tests). A slow connection
  to a fast database: the incident's five durations no longer raise "slow". A
  slow database still does, at the unchanged threshold. Read and write share
  one connection, which is returned. A failed write closes the connection and
  still tells read-only apart. A connection that never comes times out and is
  closed when it arrives late. Query-only targets still work.
- `tests/unit/monitoring-watch.test.ts`: slow connections raise nothing and are
  reported in `databaseTiming`. A slow-database incident still opens, emails
  once and resolves (warnings get no recovery email by existing policy; see
  below).
- `tests/unit/monitoring-postgres.test.ts` (real SQL on PGlite): one INSERT for
  a run's probes, and health history pruning that keeps each service's newest
  row and leaves `listHealth()` unchanged.
- Full unit suite: **3,787 tests, 3,776 pass, 0 fail, 11 skipped**. The skips
  need an external PostgreSQL server or Stripe mock. All 248 monitoring tests
  ran on real SQL, none skipped (PGlite was linked for the run). `tsc --noEmit`,
  ESLint, `check:secrets` and `cf-typecheck` are clean.

## Limitations

- **Cloudflare analytics and Worker logs were not read.** The local wrangler
  OAuth token could not be used this time, and Worker logs need an
  observability scope it lacks. Per-run placement (`coloCode`) for 21:46 to
  21:50 UTC is therefore not confirmed. The connection-distance explanation
  rests on the code path, the 72-hour probe distribution, `pg_stat_statements`,
  and a reproduction with added latency, all consistent with each other.
- **Supabase metrics (CPU, memory, I/O) were not read.** The TradeCatch project
  is not in the Supabase organization connected here (only "Preframe" is).
  Database health comes from `pg_stat_*` views instead.
- The incident row could not be read by name (`tc_system_incidents` was found
  only after the read-only session ended). Its state was not changed.
- Not deployed. "After" numbers in production need a deploy and a day of
  `tc_monitor_probes`.

## Remaining risks and recommendations

1. **Every database round trip from a distant cron location costs 150 to
   250 ms, and every run pays a new handshake.** This is why per-minute cron
   wall time ranges from 5 s (LAX) to 16 s (FRA), and why SIN stalled earlier on
   Dec 7. The durable fix is **Cloudflare Hyperdrive** in front of the
   database. It keeps warm pooled connections near the database and removes the
   per-run handshake. This is an owner action: create the Hyperdrive config
   (caching disabled, pointing at the direct or session-mode connection), add
   the binding, then pass its connection string to `getPgPool`. This change
   does not create or use Hyperdrive.
2. **TLS.** The `DATABASE_URL` in `.env.local` has no `sslmode`, and the code
   sets no `ssl` option, so `pg` connects without TLS. Check whether the
   Worker's `DATABASE_URL` secret has `sslmode=require`. If it does not,
   database traffic between Cloudflare and AWS is unencrypted. Turning TLS on
   adds about one round trip to each new connection; Hyperdrive avoids that cost.
3. **`pg_advisory_xact_lock` waited up to 57 s once.** Find which job (the four
   stores that take it) and whether two cron runs overlapped. It is not related
   to this incident.
4. **Warnings resolve silently.** Only critical and high incidents send a
   recovery email. `inc_c2e68848` will resolve on its own once the deployed
   check stops finding five slow answers in a row, with no email.
5. Optional: add an index on `tc_health_checks (service, checked_at DESC, id
   DESC)` in a future migration. With the prune, the table stays near 6,000
   rows, so it is not required.
6. After deploy, compare a day of `tc_monitor_probes` (target `database`) with
   the 72-hour baseline above, and watch the
   `tradecatch.monitoring.database_probe` log for `connectMs`.
