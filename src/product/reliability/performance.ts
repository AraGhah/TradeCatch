import {
  countSlowerThan,
  histogramOf,
  percentileOf,
  summarizeLatency,
  type LatencyRow,
  type LatencySummary,
  type PercentileEstimate,
} from "./latency";
import { FINE_BINS, FINE_EDGES_MS, LATENCY_EDGES_MS } from "./observations";
import type { LatencyTrendPoint } from "./store";
import type { RouteDelta } from "./types";

/**
 * Per-route performance diagnostics for the System Health console and the
 * Reliability Desk. Pure: built from the stored per-route rows and hourly
 * histograms, so it is unit-tested with plain data.
 *
 * Averages over requests are measured (exact sums divided by exact counts).
 * Percentiles are estimates with bounds (see latency.ts). Database and
 * provider time are per request on average; database time adds up concurrent
 * queries, so it can exceed the request's own duration.
 */

/** A request slower than this counts as slow in the trend and route tables. */
export const SLOW_REQUEST_MS = 1_000;

export type RouteDiagnostic = {
  route: string;
  requests: number;
  /** Share answered 5xx. */
  errorRate: number;
  /** Share answered 4xx (refusals, validation, not found). */
  clientErrorRate: number;
  latency: LatencySummary;
  /** Requests slower than SLOW_REQUEST_MS. */
  slowRequests: number;
  /** Requests slower than the alert threshold. */
  overThreshold: number;
  timeouts: number;
  db: { avgMs: number; avgQueries: number; avgConnects: number };
  external: { avgMs: number; calls: number; timeouts: number };
};

export type TrendPoint = {
  hour: string;
  requests: number;
  p95: PercentileEstimate | null;
  slowRequests: number;
  overThreshold: number;
};

const per = (value: number, requests: number, digits = 0) => {
  if (requests <= 0) return 0;
  const factor = 10 ** digits;
  return Math.round((value / requests) * factor) / factor;
};

/** Folds fine bin counts into the coarse bins (every coarse edge is a fine edge). */
export function coarseFromFine(fine: number[]): number[] {
  const coarse = new Array(LATENCY_EDGES_MS.length + 1).fill(0);
  if (fine.length !== FINE_BINS) return coarse;
  fine.forEach((count, index) => {
    const upper = index < FINE_EDGES_MS.length ? FINE_EDGES_MS[index] : Infinity;
    const bin = LATENCY_EDGES_MS.findIndex((edge) => upper <= edge);
    coarse[bin === -1 ? LATENCY_EDGES_MS.length : bin] += count;
  });
  return coarse;
}

/** A route row as a latency row: route rows only store the fine histogram. */
function latencyRowOf(row: RouteDelta): LatencyRow {
  return { lat: coarseFromFine(row.fine), fine: row.fine, durSumMs: row.durSumMs, durMaxMs: row.durMaxMs };
}

export function routeDiagnostics(rows: RouteDelta[], thresholdMs: number): RouteDiagnostic[] {
  return rows
    .filter((row) => row.total > 0)
    .map((row) => {
      const latencyRow = latencyRowOf(row);
      const histogram = histogramOf([latencyRow]);
      return {
        route: row.route,
        requests: row.total,
        errorRate: per(row.s5xx, row.total, 4),
        clientErrorRate: per(row.s4xx, row.total, 4),
        latency: summarizeLatency([latencyRow]),
        slowRequests: countSlowerThan(histogram, SLOW_REQUEST_MS).count,
        overThreshold: countSlowerThan(histogram, thresholdMs).count,
        timeouts: row.timeouts,
        db: {
          avgMs: per(row.dbMs, row.total),
          avgQueries: per(row.dbQueries, row.total, 1),
          avgConnects: per(row.dbConnects, row.total, 2),
        },
        external: { avgMs: per(row.extMs, row.total), calls: row.extCalls, timeouts: row.extTimeouts },
      };
    })
    .sort(
      (a, b) =>
        b.overThreshold - a.overThreshold ||
        b.slowRequests - a.slowRequests ||
        b.requests - a.requests ||
        a.route.localeCompare(b.route),
    );
}

export function latencyTrend(points: LatencyTrendPoint[], thresholdMs: number): TrendPoint[] {
  return points.map((point) => {
    const histogram = histogramOf([point]);
    return {
      hour: point.hour,
      requests: histogram.samples,
      p95: percentileOf(histogram, 0.95),
      slowRequests: countSlowerThan(histogram, SLOW_REQUEST_MS).count,
      overThreshold: countSlowerThan(histogram, thresholdMs).count,
    };
  });
}

export type PerformanceDiagnostics = {
  windowHours: number;
  thresholdMs: number;
  api: LatencySummary;
  pages: LatencySummary;
  /** False until per-route rows exist (performance schema 064 not applied, or no API traffic yet). */
  routesAvailable: boolean;
  routes: RouteDiagnostic[];
  trend: TrendPoint[];
};
