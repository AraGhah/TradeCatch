import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import { REQUIRED_SCHEMA_MIGRATIONS } from "../../src/lib/required-migrations";
import { collectLaunchEvidence } from "../../src/product/launch/evidence";
import {
  evaluateLaunchReadiness,
  type LaunchEvidence,
} from "../../src/product/launch/readiness";

const { markDatabaseEnvironment, parseArgs } = createRequire(import.meta.url)(
  "../../scripts/mark-database-environment.js",
);

const NOW = new Date("2026-12-23T12:00:00.000Z");
const ago = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();
const CONNECTED =
  "Authenticated read succeeded; real operation/delivery not verified";

const env: Record<string, string | undefined> = {
  NODE_ENV: "production",
  TRADECATCH_ENV: "production",
  AUTH_SECRET: "auth-secret-value-".padEnd(40, "x"),
  DATABASE_URL: "postgres://db.example/hidden-database",
  MISSED_CALL_DURABLE_STORE: "1",
  NEXT_PUBLIC_SITE_URL: "https://tradecatch.ca",
  CF_TRUSTED: "1",
  ANTHROPIC_API_KEY: "hidden-ai-key",
  TWILIO_ACCOUNT_SID: "AC",
  TWILIO_AUTH_TOKEN: "hidden-twilio-token",
  STRIPE_SECRET_KEY: "sk_live_hidden",
  ADMIN_ALERT_EMAIL: "ops@example.test",
};
const evidence: LaunchEvidence = {
  now: NOW,
  database: {
    ok: true,
    label: "production",
    missingMigrations: [],
    lastWriteAt: ago(1),
  },
  services: ["twilio_voice", "stripe", "ai_receptionist"].map((service) => ({
    service,
    status: "unknown",
    detail: CONNECTED,
    checkedAt: ago(10),
  })),
  websiteOkAt: ago(1),
  monitorRanAt: ago(1),
  liveCallAt: ago(60 * 24),
  sessionSigning: true,
};
const evaluate = (
  e: Record<string, string | undefined> = {},
  v: Partial<LaunchEvidence> = {},
) => {
  const out = evaluateLaunchReadiness({ ...env, ...e }, { ...evidence, ...v });
  return {
    ...out,
    at: (name: string) => out.checks.find((check) => check.component === name)!,
  };
};
const database = (patch: Partial<LaunchEvidence["database"]>) => ({
  database: { ...evidence.database, ...patch },
});

describe("launch readiness", () => {
  it("verifies database, authentication, security and phone from evidence", () => {
    const out = evaluate();
    for (const name of [
      "website",
      "database",
      "authentication",
      "security",
      "phone",
      "monitoring",
    ]) {
      assert.equal(
        out.at(name).stage,
        "production_verified",
        `${name}: ${out.at(name).detail}`,
      );
      assert.equal(out.at(name).status, "ready");
      assert.ok(out.at(name).lastVerifiedAt, name);
    }
  });

  it("shows Stripe and the language model as deferred: never a failure, never ready", () => {
    const out = evaluate({
      STRIPE_SECRET_KEY: "sk_test_x",
      LAUNCH_STRIPE_VERIFIED: "1",
      LAUNCH_AI_VERIFIED: "1",
    });
    for (const name of ["stripe", "ai"]) {
      assert.equal(out.at(name).stage, "pending_verification");
      assert.equal(out.at(name).status, "needs_attention");
      assert.equal(out.at(name).deferred, true);
    }
    assert.equal(out.overall, "needs_attention");
    assert.equal(
      evaluate({ STRIPE_SECRET_KEY: "" }).at("stripe").stage,
      "not_configured",
    );
  });

  it("is ready only when nothing is deferred and everything is verified", () => {
    const done = {
      LAUNCH_DEFERRED_COMPONENTS: "",
      LAUNCH_AI_VERIFIED: "1",
      LAUNCH_STRIPE_VERIFIED: "1",
    };
    assert.equal(evaluate(done).overall, "ready");
    assert.equal(
      evaluate({ ...done, LAUNCH_STRIPE_VERIFIED: undefined }).overall,
      "needs_attention",
    );
    assert.equal(
      evaluate({ ...done, STRIPE_SECRET_KEY: "sk_test_x" }).at("stripe").status,
      "failed",
    );
    assert.equal(evaluate({ ...done, STRIPE_SECRET_KEY: "rk_live_x" }).at("stripe").status, "ready");
    for (const bad of ["rk_test_x", "pk_live_x"])
      assert.equal(evaluate({ ...done, STRIPE_SECRET_KEY: bad }).at("stripe").status, "failed", bad);
    // An operator's flag alone proves nothing without a working connection.
    assert.equal(evaluate(done, { services: [] }).at("ai").stage, "configured");
    // A deferral list can only name the two deferrable components.
    assert.equal(
      evaluate({ LAUNCH_DEFERRED_COMPONENTS: "database,security" }).at(
        "database",
      ).deferred,
      false,
    );
  });

  it("explains a development server with production settings instead of blaming the database", () => {
    const out = evaluate({ NODE_ENV: "development" });
    assert.equal(out.environment.production, false);
    assert.match(out.environment.detail, /NODE_ENV=development/);
    assert.equal(out.at("database").stage, "connected");
    assert.match(out.at("database").detail, /The database answered/);
    assert.equal(
      out.checks.some(
        (check) =>
          check.status === "ready" &&
          ["database", "authentication", "security", "phone"].includes(
            check.component,
          ),
      ),
      false,
    );
  });

  it("does not treat staging evidence as production readiness", () => {
    const out = evaluate(
      { TRADECATCH_ENV: "staging" },
      database({ label: "staging" }),
    );
    assert.equal(out.pilot, "needs_attention");
    assert.equal(out.at("phone").status, "needs_attention");
  });

  it("fails when a deployment is connected to another environment's database", () => {
    assert.equal(
      evaluate({}, database({ label: "staging" })).at("database").stage,
      "failed",
    );
    assert.equal(
      evaluate({ TRADECATCH_ENV: "staging" }).at("database").stage,
      "failed",
    );
    assert.equal(
      evaluate({ NODE_ENV: "development", TRADECATCH_ENV: undefined }).at(
        "database",
      ).stage,
      "failed",
    );
  });

  it("gives the real reason a database is not verified", () => {
    assert.match(
      evaluate({}, { database: { ok: false, code: "28P01" } }).at("database")
        .detail,
      /28P01/,
    );
    assert.equal(evaluate({ DATABASE_URL: "" }).at("database").stage, "failed");
    assert.equal(
      evaluate({ MISSED_CALL_DURABLE_STORE: "0" }).at("database").stage,
      "failed",
    );
    assert.match(
      evaluate({}, database({ missingMigrations: ["002_saas_foundation"] })).at(
        "database",
      ).detail,
      /002_saas/,
    );
    assert.equal(
      evaluate({}, database({ missingMigrations: undefined })).at("database")
        .stage,
      "connected",
    );
    assert.equal(
      evaluate({}, database({ lastWriteAt: ago(30) })).at("database").stage,
      "connected",
    );
    const unlabelled = evaluate({}, database({ label: null })).at("database");
    assert.equal(unlabelled.stage, "operational");
    assert.equal(unlabelled.status, "needs_attention");
    assert.match(unlabelled.actions[0], /mark-database-environment/);
  });

  it("security fails on any unsafe production setting", () => {
    for (const key of [
      "SAAS_DEV_LOGIN",
      "MISSED_CALL_SANDBOX",
      "MISSED_CALL_ALLOW_DEMO",
      "MISSED_CALL_SKIP_TWILIO_VALIDATE",
      "NEXT_PUBLIC_DEMO_MODE",
    ]) {
      const check = evaluate({ [key]: "1" }).at("security");
      assert.equal(check.stage, "failed", key);
      assert.match(check.detail, new RegExp(key));
    }
  });

  it("weak, borrowed or missing signing secrets are not ready", () => {
    assert.equal(
      evaluate({ AUTH_SECRET: "short" }).at("authentication").stage,
      "needs_attention",
    );
    assert.equal(
      evaluate({ AUTH_SECRET: "", MISSED_CALL_OPS_SECRET: "x".repeat(40) }).at(
        "authentication",
      ).stage,
      "needs_attention",
    );
    assert.equal(
      evaluate({ AUTH_SECRET: "" }).at("authentication").stage,
      "failed",
    );
    assert.equal(
      evaluate({}, { sessionSigning: false }).at("authentication").stage,
      "failed",
    );
  });

  it("phone needs a working Twilio connection and a recent real call", () => {
    assert.equal(
      evaluate({}, { liveCallAt: ago(60 * 24 * 15) }).at("phone").stage,
      "connected",
    );
    assert.equal(
      evaluate({}, { liveCallAt: null }).at("phone").lastVerifiedAt,
      null,
    );
    assert.equal(
      evaluate({ LAUNCH_PHONE_VERIFIED: "1" }, { liveCallAt: null }).at("phone")
        .stage,
      "connected",
    );
    const down = [
      {
        service: "twilio_voice",
        status: "unavailable",
        detail: "Provider check returned HTTP 401",
        checkedAt: ago(5),
      },
    ];
    assert.equal(evaluate({}, { services: down }).at("phone").stage, "failed");
    const stale = [
      {
        service: "twilio_voice",
        status: "unknown",
        detail: CONNECTED,
        checkedAt: ago(300),
      },
    ];
    assert.equal(
      evaluate({}, { services: stale }).at("phone").stage,
      "configured",
    );
  });

  it("never returns a configured value", () => {
    for (const patch of [
      {},
      { SAAS_DEV_LOGIN: "1" },
      { NODE_ENV: "development" },
    ])
      assert.doesNotMatch(
        JSON.stringify(evaluate(patch)),
        /hidden|auth-secret-value|ops@example/,
      );
  });
});

type Answer = unknown[] | Error;
function fakeDb(answers: Record<string, Answer | Answer[]>) {
  const seen: string[] = [];
  return {
    seen,
    async query(text: string) {
      seen.push(text);
      const key = Object.keys(answers).find((part) => text.includes(part));
      let answer = key ? answers[key] : [];
      if (
        Array.isArray(answer) &&
        (answer[0] instanceof Error || Array.isArray(answer[0]))
      )
        answer = (answer as Answer[]).shift() ?? [];
      if (answer instanceof Error) throw answer;
      return { rows: answer as unknown[] };
    },
  };
}
const deps = {
  now: () => NOW,
  listServices: async () => [],
  checkSessionSigning: async () => true,
};
const failure = (code: string) =>
  Object.assign(new Error("driver text with postgres://secret"), { code });

describe("launch evidence", () => {
  it("reads the label, migrations and timestamps without writing", async () => {
    const db = fakeDb({
      "SELECT value FROM mc_ops_meta": [{ value: "production" }],
      mc_schema_migrations: REQUIRED_SCHEMA_MIGRATIONS.slice(1).map((id) => ({
        id,
      })),
      monitor_write_probe: [
        { key: "monitor_write_probe", updated_at: new Date(ago(1)) },
        { key: "monitor_last_run", updated_at: ago(2) },
      ],
      tc_monitor_probes: [{ at: ago(3) }],
      rc_call_sessions: [{ at: null }],
    });
    const out = await collectLaunchEvidence({ ...deps, db });
    assert.deepEqual(out.database, {
      ok: true,
      label: "production",
      missingMigrations: [REQUIRED_SCHEMA_MIGRATIONS[0]],
      lastWriteAt: ago(1),
    });
    assert.equal(out.monitorRanAt, ago(2));
    assert.equal(out.websiteOkAt, ago(3));
    assert.equal(out.liveCallAt, null);
    for (const sql of db.seen) assert.match(sql.trim(), /^SELECT /);
  });

  it("retries a dropped connection once, and a refused login not at all", async () => {
    const dropped = fakeDb({ "SELECT 1": [failure("ECONNRESET"), [{}]] });
    assert.equal(
      (await collectLaunchEvidence({ ...deps, db: dropped })).database.ok,
      true,
    );
    const refused = fakeDb({ "SELECT 1": failure("28P01") });
    assert.deepEqual(
      (await collectLaunchEvidence({ ...deps, db: refused })).database,
      { ok: false, code: "28P01" },
    );
    assert.equal(refused.seen.length, 1);
  });

  it("gives up on a stalled database and keeps going past one unreadable table", async () => {
    const stalled = { query: () => new Promise<never>(() => undefined) };
    const out = await collectLaunchEvidence({
      ...deps,
      db: stalled,
      timeoutMs: 10,
    });
    assert.deepEqual(out.database, { ok: false, code: "QUERY_TIMEOUT" });
    const partial = fakeDb({
      tc_monitor_probes: failure("42P01"),
      rc_call_sessions: [{ at: ago(4) }],
    });
    assert.equal(
      (await collectLaunchEvidence({ ...deps, db: partial })).liveCallAt,
      ago(4),
    );
  });
});

describe("mark-database-environment", () => {
  const client = (value: string | null) => ({
    value,
    async query(sql: string, params: string[]) {
      if (sql.startsWith("INSERT")) this.value ??= params[1];
      return { rows: this.value ? [{ value: this.value }] : [] };
    },
  });
  it("labels once, repeats safely, and never overwrites a different label", async () => {
    const db = client(null);
    assert.equal(await markDatabaseEnvironment(db, null), null);
    assert.equal(await markDatabaseEnvironment(db, "production"), "production");
    assert.equal(await markDatabaseEnvironment(db, "production"), "production");
    await assert.rejects(
      markDatabaseEnvironment(db, "staging"),
      /already labelled "production"/,
    );
    assert.equal(db.value, "production");
  });
  it("writes nothing without --yes", () => {
    assert.throws(() => parseArgs(["production"]), /--yes/);
    assert.throws(() => parseArgs(["prod", "--yes"]), /Usage/);
    assert.deepEqual(parseArgs([]), { environment: null });
  });
});
