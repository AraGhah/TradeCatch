import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countSlowerThan,
  describePercentile,
  hasFineHistogram,
  histogramOf,
  percentileOf,
  summarizeLatency,
} from "../../src/product/reliability/latency";
import {
  createObserver,
  FINE_BINS,
  FINE_EDGES_MS,
  LATENCY_EDGES_MS,
  normalizeRoute,
  OVERFLOW_ROUTE,
} from "../../src/product/reliability/observations";
import { coarseFromFine, latencyTrend, routeDiagnostics } from "../../src/product/reliability/performance";
import { PROBE_HEADER, probeToken, sameToken } from "../../src/product/reliability/probe-token";
import {
  currentRequestTiming,
  installFetchTiming,
  newRequestTiming,
  noteDatabaseQuery,
  runWithRequestTiming,
} from "../../src/product/reliability/request-timing";
import {
  evaluateApiTraffic,
  evaluatePageTraffic,
  latencyVerdict,
  summarizeTraffic,
} from "../../src/product/reliability/rules";
import { DEFAULT_THRESHOLDS } from "../../src/product/reliability/thresholds";
import type { BucketDelta, RouteDelta } from "../../src/product/reliability/types";

const MIN = 60_000;
const NOW = new Date("2026-12-22T18:30:00.000Z");
const T = DEFAULT_THRESHOLDS;

/** Records the given durations through the real recorder and returns its rows. */
async function recorded(
  durations: number[],
  options: { pathname?: string; status?: number; minutesAgo?: number } = {},
): Promise<{ rows: BucketDelta[]; routes: RouteDelta[] }> {
  const clock = NOW.getTime() - (options.minutesAgo ?? 1) * MIN;
  const observer = createObserver({ now: () => clock });
  for (const durationMs of durations)
    observer.record({ pathname: options.pathname ?? "/api/x", status: options.status ?? 200, durationMs });
  let rows: BucketDelta[] = [];
  let routes: RouteDelta[] = [];
  await observer.flush(async (r, rr) => {
    rows = r;
    routes = rr;
  }, true);
  return { rows, routes };
}

/** A coarse-only row, as written before the fine histogram existed. */
function coarseRow(lat: number[], scope: BucketDelta["scope"] = "api", minutesAgo = 1): BucketDelta {
  const total = lat.reduce((a, b) => a + b, 0);
  return {
    at: new Date(NOW.getTime() - minutesAgo * MIN).toISOString(),
    scope,
    total,
    s2xx: total,
    s3xx: 0,
    s401: 0,
    s403: 0,
    s429: 0,
    s4xxOther: 0,
    s5xx: 0,
    lat,
  };
}

const repeat = (value: number, times: number) => Array.from({ length: times }, () => value);

describe("histogram boundaries", () => {
  it("files a duration on an edge in the bin that ends there, and one past it in the next", async () => {
    const { rows } = await recorded([100, 101, 4000, 4001, 30000, 30001]);
    const fine = rows[0].fine!;
    const at = (edge: number) => FINE_EDGES_MS.indexOf(edge as (typeof FINE_EDGES_MS)[number]);
    assert.equal(fine[at(100)], 1);
    assert.equal(fine[at(150)], 1, "101 ms is in (100, 150]");
    assert.equal(fine[at(4000)], 1);
    assert.equal(fine[at(5000)], 1, "4,001 ms is in (4,000, 5,000]");
    assert.equal(fine[at(30000)], 1);
    assert.equal(fine[FINE_BINS - 1], 1, "past the last edge is the open bin");
  });

  it("keeps the coarse histogram exactly in step with the fine one", async () => {
    const durations = [0, 3, 50, 99, 100, 240, 260, 999, 1000, 2400, 2600, 4999, 5000, 5001, 60000];
    const { rows } = await recorded(durations);
    assert.deepEqual(rows[0].lat, coarseFromFine(rows[0].fine!));
    assert.equal(rows[0].lat.length, LATENCY_EDGES_MS.length + 1);
    assert.equal(hasFineHistogram(rows[0]), true);
  });

  it("records the exact sum and maximum, and treats bad durations as zero", async () => {
    const { rows } = await recorded([10, 20, 4321, Number.NaN, -5]);
    assert.equal(rows[0].durSumMs, 4351);
    assert.equal(rows[0].durMaxMs, 4321);
    assert.equal(rows[0].total, 5);
  });
});

describe("percentile accuracy", () => {
  it("always puts the true percentile inside the reported bounds", async () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let trial = 0; trial < 25; trial += 1) {
      const durations = Array.from({ length: 50 + Math.floor(random() * 400) }, () =>
        Math.round(Math.exp(random() * 10)),
      );
      const { rows } = await recorded(durations);
      const sorted = [...durations].sort((a, b) => a - b);
      for (const ratio of [0.5, 0.95, 0.99]) {
        const truth = sorted[Math.ceil(ratio * sorted.length) - 1];
        const estimate = percentileOf(histogramOf(rows), ratio)!;
        assert.ok(truth > estimate.lowerMs || (estimate.lowerMs === 0 && truth >= 0), `p${ratio * 100} ${truth} > ${estimate.lowerMs}`);
        assert.ok(estimate.upperMs === null || truth <= estimate.upperMs, `p${ratio * 100} ${truth} <= ${estimate.upperMs}`);
        assert.ok(estimate.estimateMs >= estimate.lowerMs);
        assert.ok(estimate.upperMs === null || estimate.estimateMs <= estimate.upperMs);
      }
    }
  });

  it("uses the measured maximum as the upper bound of the open bin, and never invents one", async () => {
    const { rows } = await recorded([...repeat(10, 10), 41_200]);
    const p99 = percentileOf(histogramOf(rows), 1)!;
    assert.equal(p99.lowerMs, 30_000);
    assert.equal(p99.upperMs, 41_200, "the slowest request actually measured");
    const withoutMax = { ...rows[0], durMaxMs: undefined, durSumMs: undefined };
    const unknown = percentileOf(histogramOf([withoutMax]), 1)!;
    assert.equal(unknown.upperMs, null);
    assert.equal(describePercentile(unknown), "over 30,000 ms");
  });

  it("before: the old coarse histogram cannot tell 2,600 ms from 5,000 ms, and now says so instead of claiming 5,000", () => {
    const row = coarseRow([0, 0, 0, 0, 0, 40, 0]); // every request somewhere in (2,500, 5,000]
    const p95 = percentileOf(histogramOf([row]), 0.95)!;
    assert.equal(p95.basis, "coarse");
    assert.equal(p95.lowerMs, 2_500);
    assert.equal(p95.upperMs, 5_000);
    assert.match(describePercentile(p95), /between 2,500 ms and 5,000 ms, estimated/);
  });

  it("handles empty and tiny samples without inventing numbers", () => {
    const empty = summarizeLatency([]);
    assert.equal(empty.samples, 0);
    assert.equal(empty.p50, null);
    assert.equal(empty.p95, null);
    assert.equal(empty.p99, null);
    assert.equal(empty.avgMs, null);
    assert.equal(empty.maxMs, null);
    assert.equal(empty.reliable, false);
    assert.equal(describePercentile(null), "no data");
  });

  it("only reports a 99th percentile with enough requests, and flags small samples as unreliable", async () => {
    const few = summarizeLatency((await recorded(repeat(80, 12))).rows);
    assert.equal(few.p99, null);
    assert.equal(few.reliable, false);
    assert.ok(few.p95);
    const many = summarizeLatency((await recorded(repeat(80, 150))).rows);
    assert.ok(many.p99);
    assert.equal(many.reliable, true);
    assert.equal(many.avgMs, 80, "measured, not estimated");
  });

  it("reads a minute shared by an old and a new writer coarsely, never mixing the two", async () => {
    const fresh = (await recorded(repeat(4500, 10))).rows[0];
    const shared: BucketDelta = { ...fresh, lat: fresh.lat.map((n, i) => n + (i === 2 ? 5 : 0)), total: fresh.total + 5 };
    assert.equal(hasFineHistogram(shared), false);
    assert.equal(histogramOf([shared]).basis, "coarse");
    assert.equal(histogramOf([fresh, coarseRow([5, 0, 0, 0, 0, 0, 0])]).basis, "coarse");
    assert.equal(histogramOf([fresh]).basis, "fine");
  });

  it("counts slow requests exactly when the threshold is an edge", async () => {
    const { rows } = await recorded([3999, 4000, 4001, 4500, 9000]);
    const slow = countSlowerThan(histogramOf(rows), 4000);
    assert.deepEqual(slow, { count: 3, exact: true });
  });
});

describe("API latency rule", () => {
  it("before: 2,600 ms responses used to alert as 'at least 5000 ms'; on coarse data they no longer alert at all", () => {
    const rows = [coarseRow([0, 0, 0, 0, 0, 40, 0])];
    assert.equal(evaluateApiTraffic(rows, NOW, T).some((f) => f.fingerprint === "api:latency"), false);
  });

  it("does not alert when the 95th percentile is measured under the threshold", async () => {
    const { rows } = await recorded([...repeat(200, 30), ...repeat(3_000, 10)]);
    assert.equal(latencyVerdict(rows, NOW, "api", T.api.latency).state, "clear");
    assert.equal(evaluateApiTraffic(rows, NOW, T).length, 0);
  });

  it("alerts on a real violation, with bounds, counts and measured values in the summary", async () => {
    const { rows } = await recorded([...repeat(300, 30), ...repeat(4_600, 10)]);
    const finding = evaluateApiTraffic(rows, NOW, T).find((f) => f.fingerprint === "api:latency");
    assert.ok(finding);
    assert.equal(finding.title, "Abnormal API response latency");
    assert.match(finding.summary, /between 4,000 ms and 4,600 ms, estimated/, "the measured maximum tightens the bin");
    assert.match(finding.summary, /over 40 API requests/);
    assert.match(finding.summary, /10 took longer than 4,000 ms/);
    assert.match(finding.summary, /slowest 4,600 ms/);
    assert.doesNotMatch(finding.summary, /at least/);
  });

  it("needs enough requests: a quiet window is 'insufficient', not an alert", async () => {
    const { rows } = await recorded(repeat(9_000, T.api.latency.minRequests - 1));
    assert.equal(latencyVerdict(rows, NOW, "api", T.api.latency).state, "insufficient");
    assert.equal(evaluateApiTraffic(rows, NOW, T).length, 0);
  });

  it("is not tipped over by one or two outliers in a small sample", async () => {
    // 30 requests: the 95th percentile is the 29th slowest, so 2 stragglers put it over.
    const { rows } = await recorded([...repeat(120, 28), 25_000, 26_000]);
    const verdict = latencyVerdict(rows, NOW, "api", T.api.latency);
    assert.ok(verdict.summary.p95!.lowerMs >= 4_000, "p95 alone would alert");
    assert.equal(verdict.slowRequests, 2);
    assert.equal(verdict.state, "clear");
    const third = await recorded([...repeat(120, 27), 25_000, 26_000, 27_000]);
    assert.equal(latencyVerdict(third.rows, NOW, "api", T.api.latency).state, "slow");
  });

  it("ignores traffic outside the window", async () => {
    const { rows } = await recorded(repeat(9_000, 60), { minutesAgo: 30 });
    assert.equal(latencyVerdict(rows, NOW, "api", T.api.latency).state, "insufficient");
  });
});

describe("API and website traffic are judged apart", () => {
  it("slow pages do not raise an API latency alert, and raise their own", async () => {
    const pages = (await recorded(repeat(6_000, 40), { pathname: "/en/pricing" })).rows;
    const api = (await recorded(repeat(80, 40))).rows;
    const rows = [...pages, ...api];
    assert.equal(evaluateApiTraffic(rows, NOW, T).some((f) => f.fingerprint === "api:latency"), false);
    const page = evaluatePageTraffic(rows, NOW, T);
    assert.equal(page.length, 1);
    assert.equal(page[0].fingerprint, "pages:latency");
    assert.equal(page[0].service, "website");
    assert.match(page[0].summary, /over 40 page requests/);
  });

  it("page traffic neither dilutes nor pads the API sample: counts match the requests judged", async () => {
    const api = (await recorded([...repeat(80, 25), ...repeat(6_000, 5)])).rows;
    const pages = (await recorded(repeat(20, 500), { pathname: "/" })).rows;
    const verdict = latencyVerdict([...api, ...pages], NOW, "api", T.api.latency);
    assert.equal(verdict.requests, 30);
    assert.equal(verdict.state, "slow");
    const finding = evaluateApiTraffic([...api, ...pages], NOW, T).find((f) => f.fingerprint === "api:latency");
    assert.match(finding!.summary, /over 30 API requests/);
  });

  it("the dashboard summary is per scope and agrees with its request count", async () => {
    const api = (await recorded(repeat(80, 25))).rows;
    const pages = (await recorded(repeat(20, 500), { pathname: "/" })).rows;
    const summary = summarizeTraffic([...api, ...pages], NOW, 15 * MIN, "api");
    assert.equal(summary.requests, 25);
    assert.equal(summary.latency.samples, 25);
  });
});

describe("the recorder", () => {
  it("leaves the monitor's own checks out entirely", async () => {
    const observer = createObserver({ now: () => NOW.getTime() });
    observer.record({ pathname: "/api/health", status: 200, durationMs: 9_000, synthetic: true });
    observer.record({ pathname: "/", status: 200, durationMs: 9_000, synthetic: true });
    assert.equal(observer.pending(), 0);
    assert.equal(await observer.flush(async () => undefined, true), "empty");
  });

  it("files API requests under a normalized route with their database and provider time", async () => {
    const observer = createObserver({ now: () => NOW.getTime() });
    const timing = { ...newRequestTiming(), dbMs: 820, dbQueries: 6, dbConnects: 2, extMs: 300, extCalls: 1 };
    observer.record({ pathname: "/api/businesses/org_7f3c9a2e-1111-4bcd-8eee-123456789abc/calls", status: 200, durationMs: 1_900, timing });
    observer.record({ pathname: "/api/businesses/org_00000000-2222-4bcd-8eee-000000000000/calls", status: 504, durationMs: 8_000, timing: { ...newRequestTiming(), extTimeouts: 1, extCalls: 1, extMs: 8_000 } });
    observer.record({ pathname: "/en/app", status: 200, durationMs: 50 });
    let routes: RouteDelta[] = [];
    await observer.flush(async (_rows, r) => void (routes = r), true);
    assert.equal(routes.length, 1, "pages are not broken down by route");
    const [row] = routes;
    assert.equal(row.route, "/api/businesses/:id/calls");
    assert.equal(row.total, 2);
    assert.equal(row.s5xx, 1);
    assert.equal(row.timeouts, 1);
    assert.equal(row.dbMs, 820);
    assert.equal(row.dbConnects, 2);
    assert.equal(row.extCalls, 2);
    assert.equal(row.extTimeouts, 1);
    assert.equal(row.durMaxMs, 8_000);
    assert.equal(JSON.stringify(routes).includes("7f3c9a2e"), false);
  });

  it("bounds the routes it keeps: past the budget, new routes fold into one overflow row", async () => {
    const observer = createObserver({ now: () => NOW.getTime(), maxRouteRows: 5 });
    for (let i = 0; i < 50; i += 1) observer.record({ pathname: `/api/route-${String.fromCharCode(97 + (i % 20))}`, status: 200, durationMs: 5 });
    let routes: RouteDelta[] = [];
    let rows: BucketDelta[] = [];
    await observer.flush(async (r, rr) => {
      rows = r;
      routes = rr;
    }, true);
    assert.ok(routes.length <= 5);
    assert.ok(routes.some((row) => row.route === OVERFLOW_ROUTE));
    assert.equal(rows[0].total, 50, "the scope totals the alert rules read are complete");
  });
});

describe("route normalization keeps no customer value", () => {
  const cases: [string, string][] = [
    ["/api/businesses/org_7f3c9a2e-1111-4bcd-8eee-123456789abc/calls", "/api/businesses/:id/calls"],
    ["/api/missed-call/leads/123456", "/api/missed-call/leads/:id"],
    ["/api/leads/abc123def", "/api/leads/:id"],
    ["/api/x/jane%40example.com", "/api/x/:id"],
    ["/api/x/+15145551234", "/api/x/:id"],
    ["/api/x/AbCdEfGh", "/api/x/:id"],
    ["/api/x/%E0%A4%A", "/api/x/:id"],
    ["/api/v1/health", "/api/v1/health"],
    ["/api/admin/monitoring/overview", "/api/admin/monitoring/overview"],
    ["/api/a/b/c/d/e/f/g/h", "/api/a/b/c/d/e/…"],
  ];
  for (const [input, expected] of cases)
    it(`${input} -> ${expected}`, () => assert.equal(normalizeRoute(input), expected));
});

describe("the probe marker", () => {
  it("is derived from the secret, matches only itself, and is absent without a secret", async () => {
    const token = await probeToken("s3cret");
    assert.match(token!, /^[0-9a-f]{32}$/);
    assert.equal(token, await probeToken("  s3cret  "));
    assert.notEqual(token, await probeToken("other"));
    assert.equal(await probeToken(undefined), undefined);
    assert.equal(sameToken(token, token), true);
    assert.equal(sameToken("x".repeat(32), token), false);
    assert.equal(sameToken(null, token), false);
    assert.equal(sameToken(token, undefined), false, "with no expected token nothing counts as a probe");
    assert.equal(PROBE_HEADER, "x-tradecatch-probe");
  });
});

describe("request timing", () => {
  it("times outbound calls only inside a request, and leaves results and errors untouched", async () => {
    let clock = 0;
    const target = {
      fetch: (async (input: RequestInfo | URL) => {
        clock += 250;
        if (String(input).includes("slow")) throw Object.assign(new Error("t"), { name: "TimeoutError" });
        return new Response("ok");
      }) as typeof fetch,
    };
    installFetchTiming(target, () => clock);
    const outside = await target.fetch("https://a.test/");
    assert.equal(await outside.text(), "ok");
    assert.equal(currentRequestTiming(), undefined);

    const timing = newRequestTiming();
    await runWithRequestTiming(timing, async () => {
      assert.equal(await (await target.fetch("https://a.test/")).text(), "ok");
      await assert.rejects(() => target.fetch("https://a.test/slow"), { name: "TimeoutError" });
      noteDatabaseQuery(40);
    });
    assert.equal(timing.extCalls, 2);
    assert.equal(timing.extMs, 500);
    assert.equal(timing.extTimeouts, 1);
    assert.equal(timing.dbQueries, 1);
    assert.equal(timing.dbMs, 40);
    noteDatabaseQuery(1_000);
    assert.equal(timing.dbQueries, 1, "nothing is added once the request is over");
  });

  it("keeps two concurrent requests' timings apart", async () => {
    const a = newRequestTiming();
    const b = newRequestTiming();
    await Promise.all([
      runWithRequestTiming(a, async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        noteDatabaseQuery(10);
      }),
      runWithRequestTiming(b, async () => {
        noteDatabaseQuery(20);
        await new Promise((resolve) => setTimeout(resolve, 1));
        noteDatabaseQuery(20);
      }),
    ]);
    assert.deepEqual([a.dbQueries, a.dbMs, b.dbQueries, b.dbMs], [1, 10, 2, 40]);
  });

  it("adds almost nothing to a request: 10,000 recorded requests in well under a second", () => {
    const observer = createObserver({ now: () => NOW.getTime() });
    const started = performance.now();
    for (let i = 0; i < 10_000; i += 1)
      observer.record({ pathname: `/api/businesses/org_${i}/calls`, status: 200, durationMs: i % 5_000, timing: newRequestTiming() });
    const perRequestMs = (performance.now() - started) / 10_000;
    assert.ok(perRequestMs < 0.1, `${perRequestMs.toFixed(4)} ms per request`);
  });
});

describe("per-route diagnostics", () => {
  it("ranks routes by requests over the threshold and reports measured averages", async () => {
    const slow = (await recorded([...repeat(300, 5), ...repeat(4_500, 5)], { pathname: "/api/businesses/abc0000/calls" })).routes;
    const fast = (await recorded(repeat(40, 100), { pathname: "/api/health" })).routes;
    slow[0].dbMs = 5_000;
    slow[0].dbConnects = 20;
    const [first, second] = routeDiagnostics([...fast, ...slow], 4_000);
    assert.equal(first.route, "/api/businesses/:id/calls");
    assert.equal(first.overThreshold, 5);
    assert.equal(first.db.avgMs, 500);
    assert.equal(first.db.avgConnects, 2);
    assert.equal(first.latency.avgMs, 2_400);
    assert.equal(second.route, "/api/health");
    assert.equal(second.latency.p95?.upperMs, 40, "measured maximum bounds the bin");
  });

  it("builds an hourly slow-request trend", async () => {
    const { rows } = await recorded([...repeat(100, 10), ...repeat(1_500, 3), ...repeat(4_200, 2)]);
    const [point] = latencyTrend([{ hour: "2026-12-22T18:00:00.000Z", total: rows[0].total, lat: rows[0].lat, fine: rows[0].fine, durSumMs: rows[0].durSumMs, durMaxMs: rows[0].durMaxMs }], 4_000);
    assert.equal(point.requests, 15);
    assert.equal(point.slowRequests, 5);
    assert.equal(point.overThreshold, 2);
  });
});
