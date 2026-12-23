/**
 * Performance monitoring (064) on real SQL (PGlite): the migration applies on
 * top of 063 and again; the store keeps writing the older columns while 064 is
 * missing; fine histograms and duration totals merge the way the database
 * merges them (sum, GREATEST); route rows upsert, summarize and prune.
 * Skips when PGlite is not installed.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { histogramOf } from "../../src/product/reliability/latency";
import { createObserver } from "../../src/product/reliability/observations";
import { createPostgresReliabilityStore } from "../../src/product/reliability/postgres-store";
import { DEFAULT_THRESHOLDS } from "../../src/product/reliability/thresholds";
import type { BucketDelta, RouteDelta } from "../../src/product/reliability/types";
import { createPglite, pgliteAvailable, poolOf, type PgliteDb } from "../support/pglite-pool";

const MIN = 60_000;
const T0 = Date.parse("2026-12-22T18:00:00.000Z");
const sql = (file: string) =>
  readFileSync(path.join(process.cwd(), "src", "product", "reliability", file), "utf8");

async function counters(durations: number[], pathname = "/api/businesses/org_7f3c9a2e-1111-4bcd-8eee-123456789abc/calls") {
  const observer = createObserver({ now: () => T0 });
  for (const durationMs of durations) observer.record({ pathname, status: 200, durationMs });
  let rows: BucketDelta[] = [];
  let routes: RouteDelta[] = [];
  await observer.flush(async (r, rr) => {
    rows = r;
    routes = rr;
  }, true);
  return { rows, routes };
}

describe("performance monitoring on real SQL (PGlite)", { skip: !pgliteAvailable() && "PGlite not installed" }, () => {
  let db: PgliteDb;
  let pool: ReturnType<typeof poolOf>;
  const since = new Date(T0 - 60 * MIN).toISOString();

  before(async () => {
    db = await createPglite();
    await db.exec(`
      CREATE TABLE mc_schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE mc_ops_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
    `);
    await db.exec(sql("schema.sql"));
    await db.exec(sql("monitoring.sql"));
    pool = poolOf(db);
  });
  after(async () => {
    await db.close();
  });

  it("before 064: writes the coarse columns, skips route rows, and reads empty diagnostics without failing", async () => {
    const store = createPostgresReliabilityStore(pool);
    const { rows, routes } = await counters([100, 4_500]);
    await store.addBuckets(rows);
    await store.addRouteBuckets(routes);
    const [bucket] = await store.listBuckets(since);
    assert.equal(bucket.total, 2);
    assert.deepEqual(bucket.lat, rows[0].lat);
    assert.equal(bucket.fine, undefined);
    assert.deepEqual(await store.summarizeRoutes(since, 10), []);
    assert.equal((await store.latencyTrend(since, "api"))[0].total, 2);
    // Pruning still works with the route table missing (and deletes nothing this recent).
    const removed = await store.prune(new Date(T0 + 3_600_000).toISOString(), DEFAULT_THRESHOLDS.retention);
    assert.equal(removed.buckets, 0);
  });

  it("064 applies on top of 063, twice, and keeps the older rows readable as coarse", async () => {
    await db.exec(sql("performance.sql"));
    await db.exec(sql("performance.sql"));
    await db.exec(sql("monitoring.sql"));
    const store = createPostgresReliabilityStore(pool);
    const { rows } = await counters([100, 4_500]);
    await store.addBuckets(rows);
    // The older row (coarse only) shares the minute with the new one: read coarsely.
    const [bucket] = await store.listBuckets(new Date(T0 - 100 * 3_600_000).toISOString());
    assert.equal(bucket.total, 4, "2 requests written before 064, 2 after, same minute");
    assert.equal(bucket.fine?.reduce((x, y) => x + y, 0), 2, "only the new writer filled the fine columns");
    assert.equal(histogramOf([bucket]).basis, "coarse", "a shared minute is read with the coarse histogram only");
  });

  it("merges fine counts and duration totals like the memory store (sum, max)", async () => {
    await db.exec("DELETE FROM tc_monitor_buckets; DELETE FROM tc_monitor_route_buckets");
    const store = createPostgresReliabilityStore(pool);
    const a = await counters([100, 4_500]);
    const b = await counters([200, 6_000, 50]);
    await store.addBuckets(a.rows);
    await store.addBuckets(b.rows);
    const [bucket] = await store.listBuckets(since);
    assert.equal(bucket.total, 5);
    assert.equal(bucket.durSumMs, 100 + 4_500 + 200 + 6_000 + 50);
    assert.equal(bucket.durMaxMs, 6_000);
    assert.equal(bucket.fine?.reduce((x, y) => x + y, 0), 5);
    assert.equal(histogramOf([bucket]).basis, "fine");
    const [hour] = await store.latencyTrend(since, "api");
    assert.equal(hour.durMaxMs, 6_000);
    assert.equal(hour.fine?.reduce((x, y) => x + y, 0), 5);
  });

  it("upserts and summarizes route rows, busiest first, and prunes them with the buckets", async () => {
    const store = createPostgresReliabilityStore(pool);
    const calls = await counters([100, 4_500, 300], "/api/businesses/org_7f3c9a2e-1111-4bcd-8eee-123456789abc/calls");
    calls.routes[0].dbConnects = 3;
    const health = await counters([20], "/api/health");
    await store.addRouteBuckets([...calls.routes, ...health.routes]);
    await store.addRouteBuckets(calls.routes);
    const summary = await store.summarizeRoutes(since, 10);
    assert.deepEqual(summary.map((r) => r.route), ["/api/businesses/:id/calls", "/api/health"]);
    assert.equal(summary[0].total, 6);
    assert.equal(summary[0].dbConnects, 6);
    assert.equal(summary[0].durMaxMs, 4_500);
    assert.equal(summary[0].fine.reduce((x, y) => x + y, 0), 6);
    const removed = await store.prune(new Date(T0 + 100 * 3_600_000).toISOString(), DEFAULT_THRESHOLDS.retention);
    assert.ok(removed.buckets >= 3);
    assert.deepEqual(await store.summarizeRoutes(since, 10), []);
  });

  it("refuses an over-long route at the database too", async () => {
    await assert.rejects(() =>
      db.query(`INSERT INTO tc_monitor_route_buckets (bucket_at, route) VALUES (now(), $1)`, ["/" + "a".repeat(200)]),
    );
  });
});
