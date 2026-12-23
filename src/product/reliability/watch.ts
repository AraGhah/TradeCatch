import { createId } from "@/lib/id";
import { classifyDatabaseFailure, databaseFailureCode } from "@/lib/postgres-pool";
import {
  AlertNotConfiguredError,
  composeDatabaseOutageNotice,
  describeFailureClass,
  safePayload,
  type AlertNotifier,
  type DeliveryRun,
} from "./alerts";
import { backoffDelayMs, sleep as realSleep } from "./backoff";
import type { CollectedSignals, DatabaseProbe } from "./collectors";
import type { IncidentEngine } from "./incidents";
import type { LedgerOutage, OutageLedger } from "./outage-ledger";
import {
  DATABASE_SERVICE,
  DATABASE_UNAVAILABLE_FINGERPRINT,
  evaluateApiTraffic,
  evaluateDatabaseSlow,
  evaluatePageTraffic,
  evaluateSignals,
  evaluateWebsite,
  type Finding,
} from "./rules";
import type { ReliabilityStore } from "./store";
import type { MonitorThresholds } from "./thresholds";
import type { ProbeRecord } from "./types";

/**
 * The once-a-minute monitor run (KAN-28).
 *
 * Checks the site and the database, reads the real counts the product already
 * records, applies the threshold rules, and hands what it finds to the incident
 * engine, which decides whether an administrator is emailed. It then resolves
 * incidents whose condition has cleared and sends any alerts that are due.
 *
 * Two promises shape everything here:
 *  - it never throws. Monitoring is not allowed to break the thing it watches,
 *    so every stage is isolated: a failed stage is logged with a short code and
 *    the next one still runs.
 *  - an outage of the database is still reported. The database cannot store an
 *    incident about itself, so that one case is emailed directly and written to
 *    the outage ledger (Durable Object storage, outside the database). The
 *    first run that can store again records it as an incident with its original
 *    start time and sends the resolution email. Without a ledger the incident
 *    comes from the gap in the monitor's own heartbeat, as before.
 */

export const LAST_RUN_META = "monitor_last_run";

export type MonitorDeps = {
  store: ReliabilityStore;
  engine: Pick<IncidentEngine, "report" | "sweepRecovered" | "recordPastOutage">;
  deliverAlerts: () => Promise<DeliveryRun>;
  /** Undefined when there is no safe address to probe: reported as "not measured". */
  checkWebsite?: () => Promise<ProbeRecord[]>;
  /** Undefined when no database is configured. */
  checkDatabase?: () => Promise<DatabaseProbe>;
  collectSignals?: () => Promise<CollectedSignals>;
  /** Sends one alert without touching the database. */
  emergencyNotify?: AlertNotifier;
  /**
   * Durable storage is required but DATABASE_URL is missing. The store then
   * falls back to memory, which would make every run look healthy while
   * nothing is saved; it is reported as a database outage instead.
   */
  databaseUnconfigured?: boolean;
  thresholds: MonitorThresholds;
  now: () => Date;
  siteUrl?: string;
  /** Staging and test environments record incidents but never email anyone. */
  simulated?: boolean;
  /** Database outages kept outside the database; undefined where there is none. */
  outageLedger?: OutageLedger;
  /** Waits between storage retries (tests pass an instant one). */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

export type MonitorRun = {
  ranAt: string;
  checks: {
    website: "ok" | "failing" | "not_measured";
    database: "ok" | "slow" | "unavailable" | "not_measured";
  };
  findings: number;
  incidentsOpened: number;
  incidentsResolved: number;
  /** Signals that could not be measured this run. */
  degraded: string[];
  alerts: DeliveryRun;
  emergency?: "sent" | "failed" | "not_configured";
  /** Why storage failed, when it did (see databaseFailureCode). */
  storageFailure?: string;
  /** Whether this run's database outage reached the outage ledger. */
  ledger?: "recorded" | "failed" | "not_configured";
  /** Outages from the ledger recorded as incidents by this run. */
  outagesRecovered: number;
  /**
   * The database check split in two: the database's own answer time, and the
   * time to open the connection to it (see probeDatabase). Absent when the
   * check failed or did not run.
   */
  databaseTiming?: { responseMs: number; connectMs?: number };
  pastOutageRecorded: boolean;
  pruned: boolean;
};

/** What the monitor records about its own last run (the dashboard reads it). */
export type Heartbeat = {
  at: string;
  prunedAt?: string;
  website?: MonitorRun["checks"]["website"];
  database?: MonitorRun["checks"]["database"];
  /** Signals that could not be measured in that run. */
  degraded?: string[];
};

const MINUTE = 60_000;
/** How far back probes and request buckets are read: more than any rule needs. */
const LOOKBACK_MS = 15 * MINUTE;

function logStage(stage: string, error: unknown, attempt?: number) {
  // databaseFailureCode names uncoded timeouts too (CONNECT_TIMEOUT,
  // QUERY_TIMEOUT), which used to be logged as UNKNOWN. Never the message.
  const code = databaseFailureCode(error);
  console.warn(
    JSON.stringify({
      event: "tradecatch.monitoring.stage_failed",
      stage,
      code,
      failureClass: classifyDatabaseFailure(code),
      ...(attempt === undefined ? {} : { attempt }),
    }),
  );
}

/** The Cloudflare location in a cf-ray ("a665d53fac3ee407-SIN" -> "SIN"). */
export function coloFromRay(ray: string | undefined): string | undefined {
  return ray?.match(/^[0-9a-f]{16}-([A-Z]{3})$/)?.[1];
}

/** Failures worth retrying inside one run: not a refused login or a missing setting. */
function transient(code: string): boolean {
  const kind = classifyDatabaseFailure(code);
  return kind !== "authentication" && kind !== "configuration";
}

export function parseHeartbeat(
  meta: { value: string; updatedAt: string } | null,
): Heartbeat | null {
  if (!meta) return null;
  try {
    const parsed = JSON.parse(meta.value) as Partial<Heartbeat>;
    if (typeof parsed.at === "string" && Number.isFinite(Date.parse(parsed.at)))
      return {
        at: parsed.at,
        prunedAt: typeof parsed.prunedAt === "string" ? parsed.prunedAt : undefined,
        website: parsed.website,
        database: parsed.database,
        degraded: Array.isArray(parsed.degraded)
          ? parsed.degraded.filter((name): name is string => typeof name === "string")
          : [],
      };
  } catch {
    // fall through to the column timestamp
  }
  return Number.isFinite(Date.parse(meta.updatedAt)) ? { at: meta.updatedAt } : null;
}

function raceTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function runMonitor(deps: MonitorDeps): Promise<MonitorRun> {
  const now = deps.now();
  const at = now.toISOString();
  const t = deps.thresholds;
  const simulated = Boolean(deps.simulated);
  const run: MonitorRun = {
    ranAt: at,
    checks: { website: "not_measured", database: "not_measured" },
    findings: 0,
    incidentsOpened: 0,
    incidentsResolved: 0,
    degraded: [],
    alerts: { attempted: 0, sent: 0, failed: 0, exhausted: 0 },
    outagesRecovered: 0,
    pastOutageRecorded: false,
    pruned: false,
  };
  const wait = deps.sleep ?? realSleep;

  // 1. Checks that need nothing from the database.
  const [dbProbe, sites] = await Promise.all([
    deps.checkDatabase
      ? deps.checkDatabase().catch<DatabaseProbe>((error) => {
          logStage("database_probe", error);
          return {
            ok: false,
            readOk: false,
            writeOk: false,
            durationMs: t.database.probeTimeoutMs,
            failureCode: databaseFailureCode(error),
          };
        })
      : undefined,
    deps.checkWebsite
      ? deps.checkWebsite().catch((error) => {
          logStage("website_probe", error);
          return undefined;
        })
      : undefined,
  ]);
  if (sites) run.checks.website = sites.every((site) => site.ok) ? "ok" : "failing";
  if (dbProbe) {
    run.checks.database = !dbProbe.ok
      ? "unavailable"
      : dbProbe.durationMs >= t.database.slowMs
        ? "slow"
        : "ok";
    if (dbProbe.ok)
      run.databaseTiming = { responseMs: dbProbe.durationMs, connectMs: dbProbe.connectMs };
    // One line a minute, so the split between the database and the path to
    // it can be read back from the Worker logs when an alert needs explaining.
    console.log(
      JSON.stringify({
        event: "tradecatch.monitoring.database_probe",
        ok: dbProbe.ok,
        responseMs: dbProbe.ok ? dbProbe.durationMs : undefined,
        connectMs: dbProbe.connectMs,
        code: dbProbe.failureCode,
      }),
    );
  }

  // 2. Can anything be stored? Reading the heartbeat answers that and gives the
  // time of the last good run in one query. Each read is bounded: on
  // 2026-12-07 an unbounded read on a stalled connection hung the run for
  // ~260 s, so 10 of 11 failed runs neither stored nor alerted. A transient
  // failure is retried with exponential backoff and jitter before storage
  // counts as down.
  let lastRun: Heartbeat | null = null;
  let storageFailure: string | undefined;
  if (deps.databaseUnconfigured) {
    storageFailure = "NOT_CONFIGURED";
    run.checks.database = "unavailable";
  } else
    for (let attempt = 0; attempt < t.database.storageAttempts; attempt += 1) {
      try {
        lastRun = parseHeartbeat(
          await raceTimeout(deps.store.getMeta(LAST_RUN_META), t.database.storageTimeoutMs),
        );
        storageFailure = undefined;
        break;
      } catch (error) {
        storageFailure = databaseFailureCode(error);
        logStage("storage", error, attempt + 1);
        if (!transient(storageFailure) || attempt === t.database.storageAttempts - 1) break;
        await wait(backoffDelayMs(attempt, t.database, deps.random));
      }
    }

  // Where this run's checks went out from (its own cf-ray), when known.
  const checkedFrom = sites?.map((site) => coloFromRay(site.requestId)).find(Boolean);

  if (storageFailure) {
    // The storage error is the operation that actually failed; the probe's code
    // only stands in when the storage error carried none.
    const code =
      storageFailure === "UNKNOWN" && dbProbe?.failureCode ? dbProbe.failureCode : storageFailure;
    run.storageFailure = code;
    const failureClass = classifyDatabaseFailure(code);
    // Email first (it is the alert), then the ledger. Both are time-bounded and
    // neither depends on the other succeeding.
    run.emergency = await sendEmergency(deps, now, simulated, code, dbProbe, checkedFrom);
    run.ledger = await recordOutage(deps, {
      at,
      failureCode: code,
      failureClass,
      checkedFrom,
      window: Math.floor(now.getTime() / t.monitor.emergencyWindowMs),
      emergency: run.emergency,
    });
    console.error(
      JSON.stringify({
        event: "tradecatch.monitoring.database_unavailable",
        emergency: run.emergency,
        ledger: run.ledger,
        code,
        failureClass,
        checkedFrom: checkedFrom ?? null,
      }),
    );
    return run;
  }

  async function stage<T>(name: string, work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (error) {
      logStage(name, error);
      return undefined;
    }
  }

  // 3a. Outages the ledger kept while the database could store nothing. Each
  // becomes one incident with its original start time, resolved now, with the
  // resolution email queued for step 6. Removed from the ledger only once
  // recorded; if the removal fails, the incident engine's start-time check
  // keeps the next run from recording it twice.
  let ledgerCoversGap = false;
  if (deps.outageLedger && dbProbe?.ok !== false) {
    const pending = (await stage("ledger_read", () => deps.outageLedger!.pending())) ?? [];
    for (const outage of pending) {
      const recorded = await stage("ledger_record", () =>
        deps.engine.recordPastOutage({
          fingerprint: DATABASE_UNAVAILABLE_FINGERPRINT,
          service: DATABASE_SERVICE,
          category: "health_check",
          priority: "critical",
          title: "Database was unavailable",
          summary: ledgerSummary(outage, at),
          correlationId: outage.id,
          startedAt: outage.startedAt,
          simulated,
        }),
      );
      if (!recorded) continue;
      run.outagesRecovered += 1;
      run.pastOutageRecorded = true;
      if (lastRun && Date.parse(outage.lastSeenAt) >= Date.parse(lastRun.at)) ledgerCoversGap = true;
      await stage("ledger_acknowledge", () =>
        deps.outageLedger!.acknowledge(outage.id, outage.lastSeenAt),
      );
    }
  }

  // 3b. An earlier outage that ended before this run: no successful run for too
  // long means monitoring or its database was down. Recorded with its true start,
  // unless the ledger has just recorded the failures inside this same gap.
  if (lastRun && dbProbe?.ok !== false && !ledgerCoversGap) {
    const gap = now.getTime() - Date.parse(lastRun.at);
    if (gap >= t.monitor.gapMs) {
      // Ties this resolution to the "Database is unavailable" emails sent while
      // nothing could be stored: theirs are the only references in this range.
      const windowMs = t.monitor.emergencyWindowMs;
      const firstWindow = Math.floor(Date.parse(lastRun.at) / windowMs);
      const lastWindow = Math.floor(now.getTime() / windowMs);
      const recorded = await stage("past_outage", () =>
        deps.engine.recordPastOutage({
          fingerprint: DATABASE_UNAVAILABLE_FINGERPRINT,
          service: DATABASE_SERVICE,
          category: "health_check",
          priority: "critical",
          title: "Database or monitoring was unavailable",
          summary:
            `No successful monitor run for ${Math.round(gap / MINUTE)} minutes, from ${lastRun!.at} to ${at}. ` +
            `Any database-down alert in this period: between dbdown-${firstWindow} and dbdown-${lastWindow}.` +
            // A database that answers again is no proof it was down: the
            // scheduled Worker run itself may have been stopped (Cloudflare
            // "exceededResources"), as it was three times on 2026-11-26. Last,
            // so a cut at the alert's length limit only shortens this hint.
            (dbProbe?.ok ? " If none came, the monitor run itself was stopped." : ""),
          correlationId: createId("gap"),
          startedAt: lastRun!.at,
          simulated,
        }),
      );
      run.pastOutageRecorded = Boolean(recorded);
    }
  }

  // 4. Remember what was just measured, then judge it.
  const lookback = new Date(now.getTime() - LOOKBACK_MS).toISOString();
  const records: ProbeRecord[] = [...(sites ?? [])];
  if (dbProbe)
    records.push({ at, target: "database", ok: dbProbe.ok, durationMs: dbProbe.durationMs });
  await stage("save_probe", () => deps.store.saveProbes(records));

  const findings: Finding[] = [];
  if (dbProbe && !dbProbe.ok)
    findings.push({
      fingerprint: DATABASE_UNAVAILABLE_FINGERPRINT,
      service: DATABASE_SERVICE,
      category: "health_check",
      priority: "critical",
      title: "Database is unavailable",
      summary:
        dbProbe.readOk && !dbProbe.writeOk
          ? `The database answers reads but rejects writes (${t.database.probeAttempts} attempts).`
          : `The database did not answer ${t.database.probeAttempts} checks in a row.`,
      quietMs: t.database.quietMs,
    });
  const probes = (await stage("read_probes", () => deps.store.listProbes(lookback))) ?? [];
  findings.push(
    ...evaluateWebsite(
      probes.filter((probe) => probe.target !== "database"),
      t,
      sites ?? [],
    ),
  );
  if (deps.checkDatabase) findings.push(...evaluateDatabaseSlow(probes, t));
  const buckets = (await stage("read_buckets", () => deps.store.listBuckets(lookback))) ?? [];
  findings.push(...evaluateApiTraffic(buckets, now, t));
  findings.push(...evaluatePageTraffic(buckets, now, t));
  // Counts are only ever read from real tables. With no database to read them
  // from, or a collector that failed, the dashboard must say "not measured".
  run.degraded = ["signals"];
  if (deps.collectSignals) {
    const collected = await stage("collect_signals", () => deps.collectSignals!());
    if (collected) {
      run.degraded = collected.degraded;
      findings.push(...evaluateSignals(collected.signals, t));
    }
  }
  run.findings = findings.length;

  // 5. Hand every finding to the incident engine, one at a time and isolated.
  for (const finding of findings) {
    const outcome = await stage("report", () =>
      deps.engine.report({ ...finding, correlationId: createId("mon"), simulated }),
    );
    if (outcome && (outcome.outcome === "created" || outcome.outcome === "reopened"))
      run.incidentsOpened += 1;
  }

  // 6. Close what has cleared, and send what is due (including retries).
  const resolved = await stage("sweep", () => deps.engine.sweepRecovered());
  run.incidentsResolved = resolved?.length ?? 0;
  const delivered = await stage("deliver", () => deps.deliverAlerts());
  if (delivered) run.alerts = delivered;

  // 7. Old data is removed about once an hour, not every minute.
  let prunedAt = lastRun?.prunedAt;
  if (!prunedAt || now.getTime() - Date.parse(prunedAt) >= t.monitor.pruneEveryMs) {
    const pruned = await stage("prune", () => deps.store.prune(at, t.retention));
    if (pruned) {
      prunedAt = at;
      run.pruned = true;
    }
  }

  // 8. Heartbeat, with what the dashboard shows about this run.
  await stage("heartbeat", () =>
    deps.store.setMeta(
      LAST_RUN_META,
      JSON.stringify({
        at,
        prunedAt,
        website: run.checks.website,
        database: run.checks.database,
        degraded: run.degraded,
      }),
      at,
    ),
  );
  return run;
}

/**
 * What the resolution email says about an outage from the ledger. Codes,
 * classes and locations are validated when stored (outage-ledger.ts), so only
 * fixed vocabulary reaches the alert. The dbdown range ties it to the emails
 * sent during the outage.
 */
function ledgerSummary(outage: LedgerOutage, recoveredAt: string): string {
  const kinds = outage.failureClasses.map((kind) => describeFailureClass(kind).split(":")[0]).join(", ");
  const from = outage.checkedFrom.length ? `, from Cloudflare ${outage.checkedFrom.join(", ")}` : "";
  // The alert keeps the first 280 characters: times and the dbdown range
  // first. A number never directly follows the range: "dbdown-1996295. 1 ..."
  // reads as a phone number to the alert redactor and was blanked.
  return (
    `Database unreachable for the monitor from ${outage.startedAt} until ${recoveredAt}. ` +
    `Any database-down alert for this outage: between dbdown-${outage.firstWindow} and dbdown-${outage.lastWindow}. ` +
    `Failed runs: ${outage.failures}, ${outage.failureCodes.join(", ")} (${kinds})${from}.`
  );
}

async function recordOutage(
  deps: MonitorDeps,
  observation: Parameters<OutageLedger["record"]>[0],
): Promise<"recorded" | "failed" | "not_configured"> {
  if (!deps.outageLedger) return "not_configured";
  try {
    await raceTimeout(deps.outageLedger.record(observation), deps.thresholds.database.storageTimeoutMs);
    return "recorded";
  } catch (error) {
    logStage("ledger_record_outage", error);
    return "failed";
  }
}

async function sendEmergency(
  deps: MonitorDeps,
  now: Date,
  simulated: boolean,
  failureCode: string,
  probe: DatabaseProbe | undefined,
  checkedFrom: string | undefined,
): Promise<"sent" | "failed" | "not_configured"> {
  if (simulated) return "not_configured";
  if (!deps.emergencyNotify) return "not_configured";
  try {
    const payload = safePayload(
      composeDatabaseOutageNotice({
        now,
        siteUrl: deps.siteUrl,
        windowMs: deps.thresholds.monitor.emergencyWindowMs,
        failureCode,
        check: probe ? { readOk: probe.readOk, writeOk: probe.writeOk } : undefined,
        checkedFrom,
      }),
    );
    await raceTimeout(deps.emergencyNotify(payload), deps.thresholds.alerts.retry.sendTimeoutMs);
    return "sent";
  } catch (error) {
    return error instanceof AlertNotConfiguredError ? "not_configured" : "failed";
  }
}
