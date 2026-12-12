/**
 * The database check measures the database, not the road to it
 * (inc_c2e68848, 2026-12-07 21:50 UTC "Database responses are slow").
 *
 * A Worker opens a new connection on every run. From a distant Cloudflare
 * location that alone took over a second, so five such runs in a row raised the
 * "slow" warning while the database answered the check's SQL in about 0.6 ms.
 * These tests pin the fix: connection time is reported apart (connectMs), the
 * slow rule judges only the answer on an open connection, and a database that
 * really is slow still raises the warning at the unchanged 1,500 ms threshold.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { probeDatabase } from "../../src/product/reliability/collectors";
import { evaluateDatabaseSlow } from "../../src/product/reliability/rules";
import { DEFAULT_THRESHOLDS as T } from "../../src/product/reliability/thresholds";
import type { ProbeRecord } from "../../src/product/reliability/types";

type Target = Parameters<typeof probeDatabase>[0];

/**
 * A pool on a fake clock: lending a connection costs `connectMs`, each query
 * `queryMs`. Records which connection ran each statement and how each was
 * released.
 */
function fakePool(opts: { connectMs: number; queryMs: number; connect?: "hang"; failSql?: RegExp }) {
  let now = 1_000_000;
  const log: { client: number; sql: string }[] = [];
  const released: { client: number; destroy: boolean }[] = [];
  let clients = 0;
  const lateRelease: number[] = [];
  const pool = {
    query: async () => {
      throw new Error("the check must not query the pool directly when it can lend a connection");
    },
    connect: () => {
      if (opts.connect === "hang") {
        // Answers long after the check gave up.
        return new Promise((resolve) =>
          setTimeout(() => {
            const id = ++clients;
            resolve({
              query: async () => ({ rows: [] }),
              release: (destroy?: unknown) => lateRelease.push(destroy ? id : -id),
            });
          }, 40),
        );
      }
      now += opts.connectMs;
      const id = ++clients;
      return Promise.resolve({
        query: async (sql: string) => {
          now += opts.queryMs;
          log.push({ client: id, sql });
          if (opts.failSql?.test(sql)) throw Object.assign(new Error("read-only"), { code: "25006" });
          return { rows: [] };
        },
        release: (destroy?: unknown) => released.push({ client: id, destroy: Boolean(destroy) }),
      });
    },
  } as unknown as Target;
  return { pool, clock: () => now, log, released, lateRelease };
}

const slowRun = (durationMs: number, i: number): ProbeRecord => ({
  at: new Date(Date.parse("2026-12-07T21:46:38Z") + i * 60_000).toISOString(),
  target: "database",
  ok: true,
  durationMs,
});

describe("database check timing (inc_c2e68848)", () => {
  it("reports a slow connection apart from a fast database", async () => {
    // A connection from far away (1,400 ms) to a database that answers at once.
    const { pool, clock } = fakePool({ connectMs: 1_400, queryMs: 90 });
    const probe = await probeDatabase(pool, T, clock);
    assert.equal(probe.ok, true);
    assert.equal(probe.connectMs, 1_400);
    assert.equal(probe.durationMs, 180, "two statements at 90 ms, the connection excluded");
  });

  it("no longer raises 'slow' for five runs that only had slow connections", async () => {
    const runs: ProbeRecord[] = [];
    // The production durations of 21:46-21:50 UTC, which raised the incident.
    for (const [i, total] of [1_510, 1_846, 1_658, 1_736, 1_616].entries()) {
      const { pool, clock } = fakePool({ connectMs: total - 180, queryMs: 90 });
      const probe = await probeDatabase(pool, T, clock);
      runs.push(slowRun(probe.durationMs, i));
    }
    assert.deepEqual(evaluateDatabaseSlow(runs, T), []);
  });

  it("still raises 'slow' at the unchanged threshold when the database itself is slow", async () => {
    assert.equal(T.database.slowMs, 1_500);
    assert.equal(T.database.slowConsecutive, 5);
    const runs: ProbeRecord[] = [];
    for (let i = 0; i < 5; i += 1) {
      const { pool, clock } = fakePool({ connectMs: 50, queryMs: 800 });
      runs.push(slowRun((await probeDatabase(pool, T, clock)).durationMs, i));
    }
    const findings = evaluateDatabaseSlow(runs, T);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].fingerprint, "database:slow");
    assert.match(findings[0].summary, /slowest 1600 ms/);
  });

  it("runs the read and the write on one connection and returns it to the pool", async () => {
    const { pool, clock, log, released } = fakePool({ connectMs: 10, queryMs: 1 });
    await probeDatabase(pool, T, clock);
    assert.deepEqual(log.map((row) => row.client), [1, 1]);
    assert.match(log[0].sql, /SELECT 1/);
    assert.match(log[1].sql, /INSERT INTO mc_ops_meta/);
    assert.deepEqual(released, [{ client: 1, destroy: false }]);
  });

  it("closes a connection whose write failed instead of reusing it, and still tells read-only apart", async () => {
    const { pool, clock, released } = fakePool({ connectMs: 10, queryMs: 1, failSql: /INSERT/ });
    const probe = await probeDatabase(pool, { ...T, database: { ...T.database, probeAttempts: 2 } }, clock);
    assert.deepEqual([probe.ok, probe.readOk, probe.writeOk, probe.failureCode], [false, true, false, "25006"]);
    assert.deepEqual(released, [
      { client: 1, destroy: true },
      { client: 2, destroy: true },
    ]);
  });

  it("gives up on a connection that never comes within probeTimeoutMs, then closes it when it does", async () => {
    const { pool, lateRelease } = fakePool({ connectMs: 0, queryMs: 0, connect: "hang" });
    const fast = { ...T, database: { ...T.database, probeTimeoutMs: 10, probeAttempts: 1 } };
    const probe = await probeDatabase(pool, fast);
    assert.deepEqual([probe.ok, probe.failureCode], [false, "QUERY_TIMEOUT"]);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.deepEqual(lateRelease, [1], "the late connection was closed, not leaked");
  });

  it("works on a target that can only query (no connection to lend), without a connect time", async () => {
    const sql: string[] = [];
    const bare = { query: async (text: string) => (sql.push(text), { rows: [] }) } as unknown as Target;
    const probe = await probeDatabase(bare, T);
    assert.equal(probe.ok, true);
    assert.equal(probe.connectMs, undefined);
    assert.equal(sql.length, 2);
  });
});
