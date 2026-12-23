import type { RequestTiming } from "./request-timing";
import type { BucketDelta, RouteDelta } from "./types";

/**
 * Upper edges (ms) of the coarse latency histogram bins; a final open bin
 * follows. Kept because stored rows and older isolates use it. A p95 read from
 * it is only known to lie inside a wide bin (2,500 to 5,000 ms), which is why
 * the fine histogram below exists.
 */
export const LATENCY_EDGES_MS = [100, 250, 500, 1000, 2500, 5000] as const;

/**
 * Upper edges (ms) of the fine latency histogram; a final open bin follows.
 * Every coarse edge is also a fine edge, so fine counts always add up exactly
 * to coarse counts, and the alert threshold (4,000 ms) is an edge, so "the
 * 95th percentile is at least 4,000 ms" can be decided exactly, not estimated.
 */
export const FINE_EDGES_MS = [
  50, 100, 150, 250, 350, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000,
  30000,
] as const;
export const FINE_BINS = FINE_EDGES_MS.length + 1;
export const COARSE_BINS = LATENCY_EDGES_MS.length + 1;

/**
 * Real request outcomes (KAN-28), recorded by the Worker itself.
 *
 * Every response is counted into a per-minute bucket held in memory: a few
 * increments, no I/O, and nothing about the request is kept except its status
 * class, its latency bin, its duration totals and, for API requests, the
 * normalized route template (identifiers removed, see normalizeRoute) with the
 * database and provider time it spent. No path value, user, header or body.
 * The counters are written to the database in one small batch, at most every
 * few seconds per isolate, after the response has already gone out.
 *
 * Requests made by the monitor's own availability checks are not counted: they
 * are measured separately (tc_monitor_probes), and on a quiet site they were
 * most of the "API traffic" the latency rule judged.
 *
 * It exists to be harmless. `record` cannot throw. The buffers are bounded. A
 * database that is slow or down opens a circuit breaker so it is not hammered,
 * and the counters of a failed flush are dropped rather than retried
 * indefinitely. None of it can delay or fail a customer's request.
 *
 * This module is imported by the Worker entry point, so it must stay tiny and
 * free of database code.
 */

const MINUTE = 60_000;

export type RequestScope = BucketDelta["scope"];

const STATIC_FILE =
  /\.(?:ico|png|jpe?g|gif|svg|webp|avif|css|js|map|woff2?|ttf|otf|txt|xml|json|webmanifest|mp4|webm|pdf)$/i;

/** Which traffic a path belongs to, or null for assets that are not worth counting. */
export function scopeOf(pathname: string): RequestScope | null {
  if (typeof pathname !== "string") return null;
  if (pathname === "/api" || pathname.startsWith("/api/")) return "api";
  if (pathname.startsWith("/_next/")) return null;
  if (STATIC_FILE.test(pathname)) return null;
  return "page";
}

/** Most path segments kept in a route template; deeper paths end in "/…". */
const MAX_ROUTE_SEGMENTS = 6;
/**
 * A segment is kept only if it is a fixed route word: lowercase letters in
 * dash- or underscore-separated runs, optionally ending in one digit (`v1`).
 * Every static segment under src/app/api fits; no generated identifier does
 * (a v4 UUID always carries digits inside it, prefixed or not).
 */
const ROUTE_WORD = /^[a-z]+(?:[-_][a-z]+)*[0-9]?$/;

/**
 * The route template of an API path, safe to store: every segment that is not
 * a plain lowercase route word (an ID, a UUID, a number, a token, an email, a
 * phone number, anything with upper case, digits runs or odd characters)
 * becomes `:id`. `/api/businesses/7f3c.../calls` -> `/api/businesses/:id/calls`.
 * Built by construction rather than by spotting identifiers, so a new kind of
 * identifier cannot slip through.
 */
export function normalizeRoute(pathname: string): string {
  if (typeof pathname !== "string" || !pathname.startsWith("/")) return "/:invalid";
  const segments = pathname.split("/").filter(Boolean);
  const kept = segments.slice(0, MAX_ROUTE_SEGMENTS).map((segment) => {
    let word = segment;
    try {
      word = decodeURIComponent(segment);
    } catch {
      return ":id";
    }
    return word.length <= 40 && ROUTE_WORD.test(word) ? word : ":id";
  });
  const route = `/${kept.join("/")}${segments.length > MAX_ROUTE_SEGMENTS ? "/…" : ""}`;
  return route.length > 120 ? route.slice(0, 120) : route;
}

function fineBinFor(durationMs: number): number {
  for (let index = 0; index < FINE_EDGES_MS.length; index += 1)
    if (durationMs <= FINE_EDGES_MS[index]) return index;
  return FINE_EDGES_MS.length;
}

function coarseBinFor(durationMs: number): number {
  for (let index = 0; index < LATENCY_EDGES_MS.length; index += 1)
    if (durationMs <= LATENCY_EDGES_MS[index]) return index;
  return LATENCY_EDGES_MS.length;
}

export type ObserverOptions = {
  now?: () => number;
  /** Minimum time between flushes. */
  flushEveryMs?: number;
  /** Most per-minute scope buckets kept in memory; the oldest are dropped past this. */
  maxBuckets?: number;
  /** Most per-minute route rows kept in memory; past this, new routes fold into one overflow row. */
  maxRouteRows?: number;
  /** Pause after the 1st, 2nd, ... consecutive failed flush (the last value repeats). */
  breakerMs?: number[];
  /** A flush that has not answered by then counts as failed. */
  sinkTimeoutMs?: number;
};

export type FlushOutcome = "empty" | "sent" | "failed" | "skipped";

export type BucketSink = (rows: BucketDelta[], routes: RouteDelta[]) => Promise<void>;

/** The route every request lands in once the per-minute route budget is spent. */
export const OVERFLOW_ROUTE = "/api/:other";

function emptyBucket(at: string, scope: RequestScope): BucketDelta {
  return {
    at,
    scope,
    total: 0,
    s2xx: 0,
    s3xx: 0,
    s401: 0,
    s403: 0,
    s429: 0,
    s4xxOther: 0,
    s5xx: 0,
    lat: new Array(COARSE_BINS).fill(0),
    fine: new Array(FINE_BINS).fill(0),
    durSumMs: 0,
    durMaxMs: 0,
  };
}

function emptyRoute(at: string, route: string): RouteDelta {
  return {
    at,
    route,
    total: 0,
    s2xx: 0,
    s3xx: 0,
    s4xx: 0,
    s5xx: 0,
    timeouts: 0,
    fine: new Array(FINE_BINS).fill(0),
    durSumMs: 0,
    durMaxMs: 0,
    dbMs: 0,
    dbQueries: 0,
    dbConnects: 0,
    extMs: 0,
    extCalls: 0,
    extTimeouts: 0,
  };
}

export type RecordInput = {
  pathname: string;
  status: number;
  durationMs: number;
  /** The monitor's own availability check: measured elsewhere, not counted here. */
  synthetic?: boolean;
  /** Where the request's time went, when a timing context was open. */
  timing?: RequestTiming;
};

export function createObserver(options: ObserverOptions = {}) {
  const now = options.now ?? Date.now;
  const flushEveryMs = options.flushEveryMs ?? 30_000;
  const maxBuckets = options.maxBuckets ?? 30;
  const maxRouteRows = options.maxRouteRows ?? 200;
  const breakerMs = options.breakerMs?.length ? options.breakerMs : [60_000, 5 * MINUTE, 15 * MINUTE];
  const sinkTimeoutMs = options.sinkTimeoutMs ?? 5_000;

  let buckets = new Map<string, BucketDelta>();
  let routes = new Map<string, RouteDelta>();
  let lastFlushAt: number | undefined;
  let breakerUntil = 0;
  let failures = 0;
  let inFlight = false;

  function trim() {
    if (buckets.size <= maxBuckets) return;
    const oldest = [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b));
    for (const [key] of oldest.slice(0, buckets.size - maxBuckets)) buckets.delete(key);
    // Route rows never outlive the minutes their scope buckets cover.
    const kept = new Set([...buckets.values()].map((bucket) => bucket.at));
    for (const [key, row] of routes) if (!kept.has(row.at)) routes.delete(key);
  }

  function routeRow(minuteIso: string, route: string): RouteDelta {
    const key = `${minuteIso}|${route}`;
    let row = routes.get(key);
    if (row) return row;
    // Out of budget: fold into the overflow row instead of growing.
    const overflowKey = `${minuteIso}|${OVERFLOW_ROUTE}`;
    if (routes.size >= maxRouteRows) {
      row = routes.get(overflowKey);
      if (row) return row;
      // Make room for the overflow row by dropping the oldest minute's rows.
      const oldest = [...routes.keys()].sort()[0];
      if (oldest) routes.delete(oldest);
      row = emptyRoute(minuteIso, OVERFLOW_ROUTE);
      routes.set(overflowKey, row);
      return row;
    }
    row = emptyRoute(minuteIso, route);
    routes.set(key, row);
    return row;
  }

  const breakerOpen = () => now() < breakerUntil;
  const pendingCount = () => buckets.size + routes.size;

  function due(): boolean {
    if (pendingCount() === 0 || inFlight || breakerOpen()) return false;
    return lastFlushAt === undefined || now() - lastFlushAt >= flushEveryMs;
  }

  return {
    /** Counts one finished request. Never throws. */
    record(input: RecordInput): void {
      try {
        if (input.synthetic) return;
        const scope = scopeOf(input.pathname);
        const status = Number(input.status);
        if (!scope || !Number.isFinite(status)) return;
        const raw = Number(input.durationMs);
        const ms = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
        const minute = Math.floor(now() / MINUTE) * MINUTE;
        const minuteIso = new Date(minute).toISOString();
        const key = `${minuteIso}|${scope}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = emptyBucket(minuteIso, scope);
          buckets.set(key, bucket);
          trim();
        }
        bucket.total += 1;
        if (status >= 500) bucket.s5xx += 1;
        else if (status === 429) bucket.s429 += 1;
        else if (status === 403) bucket.s403 += 1;
        else if (status === 401) bucket.s401 += 1;
        else if (status >= 400) bucket.s4xxOther += 1;
        else if (status >= 300) bucket.s3xx += 1;
        else bucket.s2xx += 1;
        const fineBin = fineBinFor(ms);
        bucket.lat[coarseBinFor(ms)] += 1;
        bucket.fine![fineBin] += 1;
        bucket.durSumMs! += ms;
        if (ms > bucket.durMaxMs!) bucket.durMaxMs = ms;

        if (scope !== "api") return;
        const row = routeRow(minuteIso, normalizeRoute(input.pathname));
        row.total += 1;
        if (status >= 500) row.s5xx += 1;
        else if (status >= 400) row.s4xx += 1;
        else if (status >= 300) row.s3xx += 1;
        else row.s2xx += 1;
        row.fine[fineBin] += 1;
        row.durSumMs += ms;
        if (ms > row.durMaxMs) row.durMaxMs = ms;
        const timing = input.timing;
        const sawTimeout = Boolean(timing && (timing.dbTimeouts > 0 || timing.extTimeouts > 0));
        if (status === 408 || status === 504 || sawTimeout) row.timeouts += 1;
        if (timing) {
          row.dbMs += Math.round(timing.dbMs);
          row.dbQueries += timing.dbQueries;
          row.dbConnects += timing.dbConnects;
          row.extMs += Math.round(timing.extMs);
          row.extCalls += timing.extCalls;
          row.extTimeouts += timing.extTimeouts;
        }
      } catch {
        // Monitoring must never affect the request it observes.
      }
    },

    due,
    /** Buffered per-minute scope buckets (route rows are bounded by the same minutes). */
    pending: () => buckets.size,

    /**
     * Hands the buffered counters to `sink`. `force` skips the interval (the
     * breaker and the one-at-a-time rule still apply). Never throws.
     */
    async flush(sink: BucketSink, force = false): Promise<FlushOutcome> {
      if (inFlight || breakerOpen()) return "skipped";
      if (!force && !due()) return "skipped";
      if (pendingCount() === 0) return "empty";
      const rows = [...buckets.values()];
      const routeRows = [...routes.values()];
      buckets = new Map();
      routes = new Map();
      inFlight = true;
      lastFlushAt = now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          sink(rows, routeRows),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("flush timed out")), sinkTimeoutMs);
          }),
        ]);
        failures = 0;
        return "sent";
      } catch {
        failures += 1;
        breakerUntil = now() + breakerMs[Math.min(failures - 1, breakerMs.length - 1)];
        return "failed";
      } finally {
        if (timer) clearTimeout(timer);
        inFlight = false;
      }
    },
  };
}

export type Observer = ReturnType<typeof createObserver>;
