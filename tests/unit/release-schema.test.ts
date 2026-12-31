import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

const { planFrom, releaseSchema } = createRequire(import.meta.url)("../../scripts/release-schema.js");

// applyWith reads the files itself, so every step names a real one.
const file = "src/product/phone-setup/forwarding-checks.sql";
const steps = ["001_a", "002_b", "003_c"].map((id) => ({ id, file }));
const SQL: Record<string, string> = {
  "001_a": "CREATE TABLE IF NOT EXISTS a (id TEXT);",
  "002_b": "CREATE TABLE IF NOT EXISTS b (id TEXT);",
  "003_c": "CREATE TABLE IF NOT EXISTS c (id TEXT);\nUPDATE a SET id = 'x';",
};
const read = (step: { id: string }) => SQL[step.id];
const A = ["table a", "column a.id", "record 001_a"];
const C = ["table c", "column c.id", "record 003_c"];

describe("release database step", () => {
  it("applies new additive migrations only, and leaves the rest to a person", () => {
    const plan = (...keys: string[]) => planFrom(new Set(keys), steps, read);
    assert.deepEqual(plan(...A, ...C), { apply: ["002_b"], manual: [] });
    assert.deepEqual(plan(...A, ...C, "table b", "column b.id", "record 002_b").apply, []);
    assert.match(plan(...A).manual[0], /003_c \(UPDATE rows\)/);
    assert.match(plan(...A, ...C, "record 002_b").manual[0], /002_b \(recorded but incomplete\)/);
  });

  /** A database that has everything but `b`, and records what is run on it. */
  function database(label: string | null, failOn?: RegExp) {
    const ran: string[] = [];
    return {
      ran,
      async connect() {},
      async end() {},
      async query(sql: string) {
        ran.push(sql);
        if (failOn?.test(sql)) throw Object.assign(new Error("postgres://user:pass@host"), { code: "42P01" });
        if (sql.includes("FROM mc_ops_meta")) return { rows: label ? [{ value: label }] : [] };
        const rows = (...r: object[]) => ({ rows: r, rowCount: r.length });
        if (sql.includes("relkind AS kind"))
          return rows({ name: "a", kind: "r" }, { name: "c", kind: "r" }, { name: "mc_schema_migrations", kind: "r" });
        if (sql.includes("pg_attribute")) return rows({ t: "a", c: "id" }, { t: "c", c: "id" });
        if (sql === "SELECT id FROM mc_schema_migrations") return rows({ id: "001_a" }, { id: "003_c" });
        return rows();
      },
    };
  }
  const env = { RELEASE_DATABASE_URL: "postgres://db.example/x" };
  const run = (db: ReturnType<typeof database>, over: object = {}) =>
    releaseSchema({ env, steps, read, clientFor: () => db, log: () => undefined, ...over });
  const wrote = (db: ReturnType<typeof database>) => db.ran.some((s) => /^(CREATE|INSERT|UPDATE)/.test(s));

  it("stops without a database, on the wrong one, or on an unlabelled one", async () => {
    await assert.rejects(releaseSchema({ env: { DATABASE_URL: "postgres://prod" } }), /set RELEASE_DATABASE_URL/);
    for (const label of ["staging", null]) {
      const db = database(label);
      await assert.rejects(run(db, { apply: true }), /Release blocked: this database is labelled/);
      assert.equal(wrote(db), false);
    }
  });

  it("only reads before the build", async () => {
    const db = database("production");
    assert.deepEqual(await run(db), { applied: [] });
    assert.equal(wrote(db), false);
  });

  it("can be skipped on purpose", async () => {
    assert.deepEqual(await run(database(null), { env: { RELEASE_SKIP_SCHEMA: "1" } }), { applied: [] });
  });

  it("stops the release when a migration fails, without echoing the connection", async () => {
    const db = database("production", /pg_advisory_lock/);
    await assert.rejects(run(db, { apply: true }), (error: Error) => {
      assert.match(error.message, /a migration failed \(42P01\). Nothing was deployed/);
      assert.doesNotMatch(error.message, /pass/);
      return true;
    });
  });
});
