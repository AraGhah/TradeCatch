import { COARSE_BINS, FINE_BINS, FINE_EDGES_MS, LATENCY_EDGES_MS } from "./observations";

/**
 * Latency statistics read off the request histograms (performance monitoring).
 *
 * A histogram only knows which bin each request fell into, so every percentile
 * it yields is reported as three things, never as one bare number:
 *  - `lowerMs` / `upperMs`: the bin's bounds. These are facts: the percentile
 *    is slower than `lowerMs` and no slower than `upperMs`. In the open last
 *    bin the upper bound is the slowest request actually measured, when known,
 *    otherwise unknown (`null`); it is never invented.
 *  - `estimateMs`: a linear interpolation inside the bin. An estimate, and
 *    labelled as one wherever it is shown.
 * The average and the maximum, when present, are measured values (the Worker
 * keeps the exact sum and maximum of durations alongside the bins).
 *
 * Alert rules decide on the bounds, not on the estimate: "the 95th percentile
 * is slower than 4,000 ms" is only claimed when the bin's lower bound proves it.
 * Because 4,000 ms is a bin edge of the fine histogram, that decision is exact.
 * Older rows only have the coarse histogram (bins 2,500-5,000 ms wide); a
 * window that includes any of them is read coarsely, and then a p95 somewhere
 * between 2,500 and 5,000 ms is reported as exactly that, and does not alert.
 */

export type LatencyRow = {
  lat: number[];
  fine?: number[];
  durSumMs?: number;
  durMaxMs?: number;
};

export type Histogram = {
  basis: "fine" | "coarse";
  edges: readonly number[];
  counts: number[];
  samples: number;
  /** Measured: exact sum and maximum of durations, when every row carried them. */
  durSumMs?: number;
  durMaxMs?: number;
};

export type PercentileEstimate = {
  ratio: number;
  samples: number;
  basis: Histogram["basis"];
  /** The percentile is slower than this (the bin's lower edge; 0 for the first bin). */
  lowerMs: number;
  /** The percentile is no slower than this; null when unknown (open bin, no measured maximum). */
  upperMs: number | null;
  /** Interpolated inside the bin. An estimate, never presented as a measurement. */
  estimateMs: number;
};

export type LatencySummary = {
  samples: number;
  basis: Histogram["basis"];
  p50: PercentileEstimate | null;
  p95: PercentileEstimate | null;
  /** Null below MIN_P99_SAMPLES: with fewer requests the 99th percentile is just the slowest one. */
  p99: PercentileEstimate | null;
  /** Measured mean, when every row in the window carried duration sums. */
  avgMs: number | null;
  /** Measured maximum, when every row in the window carried it. */
  maxMs: number | null;
  /** False below MIN_RELIABLE_SAMPLES: show the numbers, but do not trust a p95 from a handful of requests. */
  reliable: boolean;
};

export const MIN_RELIABLE_SAMPLES = 20;
export const MIN_P99_SAMPLES = 100;

const sumOf = (values: readonly number[] | undefined) =>
  (values ?? []).reduce((total, value) => total + (Number.isFinite(value) ? value : 0), 0);

/** Whether a row's fine histogram can be trusted: present, full length, and in step with its coarse counts. */
export function hasFineHistogram(row: LatencyRow): boolean {
  return (
    Array.isArray(row.fine) &&
    row.fine.length === FINE_BINS &&
    sumOf(row.fine) === sumOf(row.lat) &&
    sumOf(row.fine) > 0
  );
}

/** One histogram over the rows: fine when every row with requests has a usable fine histogram, otherwise coarse. */
export function histogramOf(rows: LatencyRow[]): Histogram {
  const counted = rows.filter((row) => sumOf(row.lat) > 0 || sumOf(row.fine) > 0);
  const fine = counted.length > 0 && counted.every(hasFineHistogram);
  if (fine) {
    const counts = new Array(FINE_BINS).fill(0);
    let durSumMs = 0;
    let durMaxMs = 0;
    let measured = true;
    for (const row of counted) {
      row.fine!.forEach((count, index) => (counts[index] += count));
      if (typeof row.durSumMs !== "number" || typeof row.durMaxMs !== "number") measured = false;
      durSumMs += row.durSumMs ?? 0;
      durMaxMs = Math.max(durMaxMs, row.durMaxMs ?? 0);
    }
    return {
      basis: "fine",
      edges: FINE_EDGES_MS,
      counts,
      samples: sumOf(counts),
      ...(measured ? { durSumMs, durMaxMs } : {}),
    };
  }
  const counts = new Array(COARSE_BINS).fill(0);
  for (const row of counted)
    row.lat.forEach((count, index) => {
      if (index < COARSE_BINS) counts[index] += count;
    });
  return { basis: "coarse", edges: LATENCY_EDGES_MS, counts, samples: sumOf(counts) };
}

/**
 * The `ratio` percentile (0.95 for p95) by nearest rank: the value below which
 * `ratio` of the requests fall. Null with no samples.
 */
export function percentileOf(histogram: Histogram, ratio: number): PercentileEstimate | null {
  const { samples, counts, edges } = histogram;
  if (samples <= 0 || !(ratio > 0 && ratio <= 1)) return null;
  const rank = Math.max(1, Math.ceil(ratio * samples));
  let before = 0;
  for (let index = 0; index < counts.length; index += 1) {
    const count = counts[index];
    if (count > 0 && before + count >= rank) {
      const lowerMs = index === 0 ? 0 : edges[index - 1];
      let upperMs: number | null = index < edges.length ? edges[index] : null;
      // The slowest measured request bounds every percentile from above.
      if (histogram.durMaxMs !== undefined && (upperMs === null || histogram.durMaxMs < upperMs))
        upperMs = Math.max(lowerMs, histogram.durMaxMs);
      const position = (rank - before - 0.5) / count;
      const estimateMs =
        upperMs === null ? lowerMs : Math.round(lowerMs + (upperMs - lowerMs) * position);
      return { ratio, samples, basis: histogram.basis, lowerMs, upperMs, estimateMs };
    }
    before += count;
  }
  return null;
}

/**
 * How many requests were certainly slower than `thresholdMs` (in bins whose
 * lower edge is at or above it). Exact when the threshold is a bin edge.
 */
export function countSlowerThan(histogram: Histogram, thresholdMs: number): { count: number; exact: boolean } {
  let count = 0;
  histogram.counts.forEach((value, index) => {
    const lowerMs = index === 0 ? 0 : histogram.edges[index - 1];
    if (lowerMs >= thresholdMs) count += value;
  });
  return { count, exact: thresholdMs === 0 || histogram.edges.includes(thresholdMs) };
}

export function summarizeLatency(rows: LatencyRow[]): LatencySummary {
  const histogram = histogramOf(rows);
  const { samples } = histogram;
  return {
    samples,
    basis: histogram.basis,
    p50: percentileOf(histogram, 0.5),
    p95: percentileOf(histogram, 0.95),
    p99: samples >= MIN_P99_SAMPLES ? percentileOf(histogram, 0.99) : null,
    avgMs:
      samples > 0 && histogram.durSumMs !== undefined ? Math.round(histogram.durSumMs / samples) : null,
    maxMs: samples > 0 && histogram.durMaxMs !== undefined ? histogram.durMaxMs : null,
    reliable: samples >= MIN_RELIABLE_SAMPLES,
  };
}

const ms = (value: number) => `${Math.round(value).toLocaleString("en-US")} ms`;

/**
 * A percentile in words that never overstates it: "about 4,600 ms (between
 * 4,000 and 5,000 ms, estimated)", "over 30,000 ms", "up to 100 ms".
 */
export function describePercentile(estimate: PercentileEstimate | null): string {
  if (!estimate) return "no data";
  const { lowerMs, upperMs, estimateMs } = estimate;
  if (upperMs === null) return `over ${ms(lowerMs)}`;
  if (lowerMs === 0) return `up to ${ms(upperMs)}`;
  if (upperMs === lowerMs) return ms(upperMs);
  return `about ${ms(estimateMs)} (between ${ms(lowerMs)} and ${ms(upperMs)}, estimated)`;
}
