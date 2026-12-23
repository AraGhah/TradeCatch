import type { Pool, PoolClient } from "pg";
import { PROBE_HEADER } from "./probe-token";
import { databaseFailureCode, safeDatabaseErrorCode } from "@/lib/postgres-pool";
import { backoffDelayMs, sleep as realSleep } from "./backoff";
import { emptySignals, type Signals } from "./rules";
import type { MonitorThresholds } from "./thresholds";
import type { ProbeRecord } from "./types";

/**
 * What the monitor measures (KAN-28): counts read from the tables the product
 * already writes, and a check of the database itself.
 *
 * Each collector is independent. A table that is missing (an older database)
 * or a query that times out disables only that one signal, which is reported
 * as `degraded` so the dashboard can say "not measured" instead of "fine".
 * Nothing here reads message bodies, transcripts, names, phone numbers or
 * payment data: every query returns a count or a business identifier.
 */

type Queryable = Pick<Pool, "query">;

const DAY = 24 * 60 * 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

async function counts(
  db: Queryable,
  sql: string,
  params: unknown[],
): Promise<Record<string, number>> {
  const result = await db.query(sql, params);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value ?? 0)]));
}

export type CollectedSignals = {
  signals: Signals;
  /** Signals that could not be measured this run. */
  degraded: string[];
};

export async function collectSignals(
  db: Queryable,
  now: Date,
  t: MonitorThresholds,
): Promise<CollectedSignals> {
  const at = now.getTime();
  const signals = emptySignals();
  const degraded: string[] = [];

  async function collect(name: string, run: () => Promise<void>) {
    try {
      await run();
    } catch (error) {
      degraded.push(name);
      console.warn(
        JSON.stringify({
          event: "tradecatch.monitoring.collector_failed",
          collector: name,
          code: safeDatabaseErrorCode(error) ?? "UNKNOWN",
        }),
      );
    }
  }

  // Calls. A caller hanging up is a normal outcome (outcome = caller_hung_up on a
  // completed call) and is only counted for context. A failure is a session the
  // system marked failed. A call with no final status long after it started is
  // a failure to finalize, which is its own signal.
  await collect("calls", async () => {
    const row = await counts(
      db,
      `SELECT
         count(*) FILTER (WHERE started_at >= $1)::int AS total,
         count(*) FILTER (WHERE started_at >= $1 AND (status = 'failed' OR outcome = 'failed'))::int AS failed,
         count(*) FILTER (WHERE started_at >= $1 AND status <> 'failed' AND outcome = 'caller_hung_up')::int AS hung_up,
         count(*) FILTER (WHERE finalized_at IS NULL AND status IN ('in_progress', 'transferring') AND updated_at < $2)::int AS stale
       FROM rc_call_sessions
       WHERE started_at >= $3`,
      [iso(at - t.calls.windowMs), iso(at - t.calls.staleAfterMs), iso(at - DAY)],
    );
    signals.calls = {
      totalSessions: row.total ?? 0,
      failedSessions: row.failed ?? 0,
      hungUpSessions: row.hung_up ?? 0,
      staleUnfinalized: row.stale ?? 0,
    };
  });

  // Text messages: automation follow-ups, missed-call texts and owner alerts.
  // Test (simulated) sends never count; queued ones have not been attempted yet.
  const smsSince = iso(at - t.sms.windowMs);
  let smsFailed = 0;
  let smsTotal = 0;
  await collect("sms_automation", async () => {
    const row = await counts(
      db,
      `SELECT
         count(*) FILTER (WHERE status IN ('submitted', 'sent', 'delivered', 'failed', 'undelivered'))::int AS total,
         count(*) FILTER (WHERE status IN ('failed', 'undelivered'))::int AS failed
       FROM tc_sms_jobs
       WHERE NOT simulated AND updated_at >= $1`,
      [smsSince],
    );
    smsTotal += row.total ?? 0;
    smsFailed += row.failed ?? 0;
  });
  await collect("sms_missed_call", async () => {
    const row = await counts(
      db,
      `SELECT
         count(*) FILTER (WHERE status NOT IN ('queued', 'retry', 'sending'))::int AS total,
         count(*) FILTER (WHERE status IN ('failed', 'undelivered'))::int AS failed
       FROM mc_outbound_messages
       WHERE updated_at >= $1`,
      [smsSince],
    );
    smsTotal += row.total ?? 0;
    smsFailed += row.failed ?? 0;
  });
  await collect("sms_notifications", async () => {
    const row = await counts(
      db,
      `SELECT
         count(*) FILTER (WHERE status IN ('sent', 'submitted', 'delivered', 'failed', 'dead'))::int AS total,
         count(*) FILTER (WHERE status IN ('failed', 'dead'))::int AS failed
       FROM tc_notification_deliveries
       WHERE channel = 'sms' AND NOT simulated AND updated_at >= $1`,
      [smsSince],
    );
    smsTotal += row.total ?? 0;
    smsFailed += row.failed ?? 0;
  });
  signals.sms = { failed: smsFailed, total: smsTotal };

  // Follow-up automations. Quiet-hours sends are dropped (skipped), never left
  // pending, so a pending job long past its time is genuinely stuck.
  await collect("automations", async () => {
    const stuckBefore = iso(at - t.automations.stuckAfterMs);
    const since = iso(at - t.automations.windowMs);
    const row = await counts(
      db,
      `SELECT
         count(*) FILTER (
           WHERE (status = 'pending' AND scheduled_at < $1)
              OR (status = 'processing' AND COALESCE(claimed_at, updated_at) < $1)
         )::int AS stuck,
         count(*) FILTER (WHERE status = 'failed' AND attempts >= 2 AND updated_at >= $2)::int AS exhausted
       FROM tc_sms_jobs
       WHERE NOT simulated AND scheduled_at >= $3`,
      [stuckBefore, since, iso(at - 7 * DAY)],
    );
    const duplicates = await counts(
      db,
      `SELECT count(*)::int AS duplicates FROM (
         SELECT job_id FROM tc_sms_executions
         WHERE status = 'success' AND NOT simulated AND at >= $1
         GROUP BY job_id HAVING count(*) > 1
       ) d`,
      [since],
    );
    signals.automations = {
      stuckJobs: row.stuck ?? 0,
      retryExhausted: row.exhausted ?? 0,
      duplicateExecutions: duplicates.duplicates ?? 0,
    };
  });

  // Calendar: businesses whose connection is expired or revoked (demo and
  // suspended businesses are not worth an alert), and recorded sync/booking failures.
  await collect("calendar_credentials", async () => {
    const result = await db.query(
      `SELECT c.organization_id
       FROM tc_calendar_connections c
       JOIN tc_organizations o ON o.id = c.organization_id
       WHERE c.status IN ('expired', 'error')
         AND o.status = 'active' AND o.account_type <> 'demo'
       ORDER BY c.organization_id
       LIMIT 200`,
    );
    signals.calendar.credentialProblemBusinesses = result.rows.map((row) =>
      String((row as { organization_id: string }).organization_id),
    );
  });
  await collect("calendar_failures", async () => {
    const row = await counts(
      db,
      `SELECT count(*)::int AS failed FROM tc_system_errors
       WHERE service IN ('google_calendar', 'calcom') AND severity <> 'low'
         AND NOT simulated AND created_at >= $1`,
      [iso(at - t.calendar.windowMs)],
    );
    signals.calendar.failedSyncs = row.failed ?? 0;
  });

  // Stripe. Webhook failures and signature failures are recorded by the webhook
  // route itself; inconsistent billing is the unambiguous case of one business
  // holding more than one live subscription (a double charge waiting to happen).
  await collect("stripe_webhooks", async () => {
    const row = await counts(
      db,
      `SELECT
         count(*) FILTER (WHERE operation <> 'webhook.signature' AND severity IN ('high', 'critical'))::int AS failures,
         count(*) FILTER (WHERE operation = 'webhook.signature')::int AS signatures
       FROM tc_system_errors
       WHERE service = 'stripe' AND operation LIKE 'webhook.%'
         AND NOT simulated AND created_at >= $1`,
      [iso(at - t.stripe.windowMs)],
    );
    signals.stripe.webhookFailures = row.failures ?? 0;
    signals.stripe.signatureFailures = row.signatures ?? 0;
  });
  await collect("stripe_billing", async () => {
    const row = await counts(
      db,
      `SELECT count(*)::int AS inconsistent FROM (
         SELECT s.organization_id FROM tc_stripe_subscriptions s
         JOIN tc_organizations o ON o.id = s.organization_id
         WHERE s.status IN ('active', 'trialing', 'past_due')
           AND o.status = 'active' AND o.account_type <> 'demo'
         GROUP BY s.organization_id HAVING count(*) > 1
       ) d`,
      [],
    );
    signals.stripe.inconsistentBilling = row.inconsistent ?? 0;
  });

  return { signals, degraded };
}

export type DatabaseProbe = {
  /** Read and write both worked. */
  ok: boolean;
  readOk: boolean;
  writeOk: boolean;
  /**
   * How long the database took to answer the read and the write, on a
   * connection that was already open. This is what the "slow" rule judges.
   */
  durationMs: number;
  /**
   * How long it took to get that connection: on Cloudflare a new TCP, TLS and
   * pooler login from wherever the run was placed. Measured separately because
   * it says nothing about the database itself (see probeDatabase). Absent when
   * the target cannot lend a connection.
   */
  connectMs?: number;
  /** Why the last attempt failed (see databaseFailureCode); absent when ok. */
  failureCode?: string;
};

/** A pool lends one connection for the whole check; a bare query target may not. */
type ProbeTarget = Queryable & { connect?: () => Promise<PoolClient> };

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("database check timed out")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * Is the database answering, and can it be written to? A read-only or full
 * database still answers SELECT 1 while every customer write fails, so the check
 * writes a heartbeat row too. It only gives up after `probeAttempts` tries, so
 * one dropped connection is not an outage. Between tries it waits with
 * exponential backoff and jitter (backoff.ts), so a database that is briefly
 * overloaded is not hit again at once.
 *
 * The response time is measured on an open connection, and getting that
 * connection is timed apart (`connectMs`). A Worker cannot keep a socket
 * between runs, so every run opens a new one: TCP, TLS and a pooler login,
 * about five network round trips from wherever Cloudflare placed the cron.
 * Timing the two together made the "slow" rule judge network distance: from
 * 2026-12-05 to 2026-12-07 the check took about 1,050 ms at the median, and
 * about one in seven runs passed 1,500 ms, while the database spent about
 * 0.6 ms on the check's SQL (pg_stat_statements). Five such runs in a row
 * raised "Database responses are slow" (inc_c2e68848, 2026-12-07 21:50 UTC).
 *
 * Both statements run on the same connection, so a job sharing the pool cannot
 * take it between them and make the write open a second one. Availability is
 * judged exactly as before: getting the connection and reading share one
 * `probeTimeoutMs`, the write has its own.
 */
export async function probeDatabase(
  db: ProbeTarget,
  t: MonitorThresholds,
  clock: () => number = Date.now,
  retry: { sleep?: (ms: number) => Promise<void>; random?: () => number } = {},
): Promise<DatabaseProbe> {
  const wait = retry.sleep ?? realSleep;
  let readOk = false;
  let writeOk = false;
  let failureCode = "UNKNOWN";
  for (let attempt = 0; attempt < t.database.probeAttempts; attempt += 1) {
    const started = clock();
    let client: PoolClient | undefined;
    let abandoned = false;
    let failed = false;
    let connectedAt = started;
    try {
      const connectAndRead = async () => {
        if (typeof db.connect === "function") {
          const lent = await db.connect();
          // The check already gave up on this attempt: hand the late connection
          // back closed rather than leaving it checked out.
          if (abandoned) {
            lent.release(true);
            return;
          }
          client = lent;
        }
        connectedAt = clock();
        await (client ?? db).query("SELECT 1");
      };
      try {
        await withTimeout(connectAndRead(), t.database.probeTimeoutMs);
      } catch (error) {
        abandoned = true;
        throw error;
      }
      readOk = true;
      await withTimeout(
        (client ?? db).query(
          `INSERT INTO mc_ops_meta (key, value, updated_at) VALUES ('monitor_write_probe', $1, now())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
          [String(started)],
        ),
        t.database.probeTimeoutMs,
      );
      writeOk = true;
      return {
        ok: true,
        readOk,
        writeOk,
        durationMs: Math.max(0, clock() - connectedAt),
        connectMs: db.connect ? Math.max(0, connectedAt - started) : undefined,
      };
    } catch (error) {
      // try again; only the last answer matters
      failed = true;
      failureCode = databaseFailureCode(error);
    } finally {
      // A connection that failed or timed out is closed, not reused.
      (client as PoolClient | undefined)?.release(failed || undefined);
    }
    if (attempt < t.database.probeAttempts - 1)
      await wait(backoffDelayMs(attempt, t.database, retry.random));
  }
  return { ok: false, readOk, writeOk, durationMs: t.database.probeTimeoutMs, failureCode };
}

/**
 * One availability check of the public site: a plain GET with no cookies and
 * no credentials. "Reachable" is what is measured, not "authorized": a refused
 * (401/403) or rate-limited (429) probe still proves the site is answering, so
 * those never count as an outage. Server errors, a missing page, a dropped
 * connection and a hung request do.
 */
const ERROR_PAGE_BYTES = 16_384;

/**
 * The Cloudflare error code on a server-error page (`cf_1102`), read from at
 * most the first 16 KiB, or undefined when the page names none (an error the
 * application itself returned). Never throws.
 */
async function cloudflareErrorCode(response: Response): Promise<string | undefined> {
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.length < ERROR_PAGE_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return undefined;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const match =
    /error code:?\s*(1\d{3})\b/i.exec(text) ?? /\bError\s+(1\d{3})\b/.exec(text);
  return match ? `cf_${match[1]}` : undefined;
}

export async function probeWebsite(input: {
  fetchImpl: typeof fetch;
  url: string;
  target: string;
  timeoutMs: number;
  now: () => Date;
  clock?: () => number;
  /** Marks the check as the monitor's own (probe-token.ts) so it is not counted as real traffic. */
  probeToken?: string;
}): Promise<ProbeRecord> {
  const clock = input.clock ?? Date.now;
  const started = clock();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);
  try {
    const response = await input.fetchImpl(input.url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "user-agent": "TradeCatch-Monitor/1.0",
        accept: "text/html,application/json",
        ...(input.probeToken ? { [PROBE_HEADER]: input.probeToken } : {}),
      },
    });
    const status = response.status;
    // A server error is read just far enough to learn which one it was: an
    // error page served by Cloudflare names its code ("Error 1102" = the Worker
    // was stopped for exceeding its CPU or memory limit). Successful pages are
    // never read.
    const errorCode =
      status >= 500 ? await cloudflareErrorCode(response) : undefined;
    await response.body?.cancel().catch(() => undefined);
    const ray = response.headers.get("cf-ray")?.trim();
    return {
      at: input.now().toISOString(),
      target: input.target,
      ok: status < 400 || status === 401 || status === 403 || status === 429,
      statusCode: status,
      durationMs: Math.max(0, clock() - started),
      ...(errorCode ? { errorCode } : {}),
      ...(ray && /^[0-9a-f]{16}-[A-Z]{3}$/i.test(ray) ? { requestId: ray } : {}),
    };
  } catch (error) {
    return {
      at: input.now().toISOString(),
      target: input.target,
      ok: false,
      durationMs: Math.max(0, clock() - started),
      errorCode:
        controller.signal.aborted || (error instanceof Error && error.name === "AbortError")
          ? "timeout"
          : "network",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The website checks the monitor runs, or undefined when there is nothing safe
 * to probe: no public address configured, a local address, or a workers.dev
 * address (a Worker cannot call itself there, so every probe would fail and
 * raise a false outage). The dashboard then reports the site as "not measured".
 */
export function createWebsiteCheck(input: {
  siteUrl: string | undefined;
  fetchImpl: typeof fetch;
  now: () => Date;
  timeoutMs: number;
  /** Resolves the probe marker (probe-token.ts); undefined leaves checks unmarked. */
  probeToken?: () => Promise<string | undefined>;
}): (() => Promise<ProbeRecord[]>) | undefined {
  let origin: URL;
  try {
    origin = new URL(input.siteUrl ?? "");
  } catch {
    return undefined;
  }
  const host = origin.hostname.toLowerCase();
  if (
    origin.protocol !== "https:" ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".workers.dev") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  )
    return undefined;
  const targets: { target: string; path: string }[] = [
    { target: "page", path: "/" },
    { target: "api", path: "/api/health" },
  ];
  return async () => {
    const token = await input.probeToken?.().catch(() => undefined);
    return Promise.all(
      targets.map(({ target, path }) =>
        probeWebsite({
          fetchImpl: input.fetchImpl,
          url: new URL(path, origin).toString(),
          target,
          timeoutMs: input.timeoutMs,
          now: input.now,
          probeToken: token,
        }),
      ),
    );
  };
}
