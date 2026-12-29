"use strict";
/**
 * The database step of a release: apply the new, purely additive migrations
 * before the code that needs them goes live, or stop the release.
 *
 * - The database is named by RELEASE_DATABASE_URL, never by DATABASE_URL: a
 *   developer's .env file must not decide which database a release changes.
 * - Its own label (scripts/mark-database-environment.js) must match the target.
 * - Only migrations that were never recorded and change no existing row run by
 *   themselves. Anything else stops the release for a person to look at.
 *
 * RELEASE_SKIP_SCHEMA=1 skips this step, for an emergency release while the
 * database is known to be ready.
 */
const {
  parseSchemaSteps,
  readStepSql,
  replayHazards,
  expectedStructures,
  introspect,
} = require("./lib/schema-steps");
const { applyWith } = require("./schema-targeted");
const { markDatabaseEnvironment } = require("./mark-database-environment");

/** What a release may apply by itself, and what a person has to look at first. */
function planFrom(present, steps = parseSchemaSteps(), read = readStepSql) {
  const expected = expectedStructures(steps, read);
  const apply = [];
  const manual = [];
  const seen = new Set();
  for (const step of steps) {
    if (seen.has(step.id)) continue;
    seen.add(step.id);
    const missing = (expected.get(step.id) ?? []).filter(
      (key) => !present.has(key),
    );
    if (missing.length === 0) continue;
    const recorded = present.has(`record ${step.id}`);
    const hazards = replayHazards(read(step));
    if (recorded || hazards.length > 0)
      manual.push(
        `${step.id} (${recorded ? "recorded but incomplete" : hazards.join(", ")})`,
      );
    else apply.push(step.id);
  }
  return { apply, manual };
}

function connect(url) {
  const { Client } = require("pg");
  const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(
    new URL(url).hostname,
  );
  return new Client({
    connectionString: url,
    connectionTimeoutMillis: 10_000,
    ...(local ? {} : { ssl: { rejectUnauthorized: false } }),
  });
}

async function releaseSchema({
  staging = false,
  apply = false,
  env = process.env,
  clientFor = connect,
  log = console.info,
  steps,
  read,
} = {}) {
  if (env.RELEASE_SKIP_SCHEMA === "1") {
    log("WARNING: database step skipped (RELEASE_SKIP_SCHEMA=1).");
    return { applied: [] };
  }
  const url = env.RELEASE_DATABASE_URL?.trim();
  const target = staging ? "staging" : "production";
  if (!url)
    throw new Error(
      `Release blocked: set RELEASE_DATABASE_URL to the ${target} database so its new tables are created before the code goes live.`,
    );
  const client = clientFor(url);
  try {
    await client.connect();
  } catch {
    // The driver's own message can contain connection details.
    throw new Error("Release blocked: the release database did not answer.");
  }
  try {
    const label = await markDatabaseEnvironment(client, null).catch(() => null);
    if (label !== target)
      throw new Error(
        `Release blocked: this database is labelled "${label ?? "nothing"}", not "${target}". Check RELEASE_DATABASE_URL, or label it once with scripts/mark-database-environment.js.`,
      );
    const plan = planFrom(await introspect(client), steps, read);
    if (plan.manual.length > 0)
      throw new Error(
        `Release blocked: these migrations need a person: ${plan.manual.join("; ")}. See: node scripts/schema-targeted.js --check`,
      );
    if (plan.apply.length === 0) {
      log(`Database (${target}): up to date.`);
      return { applied: [] };
    }
    if (!apply) {
      log(`Database (${target}): will apply ${plan.apply.join(", ")}.`);
      return { applied: [] };
    }
    try {
      await applyWith(client, plan.apply, { log, ...(steps ? { steps } : {}) });
    } catch (error) {
      throw new Error(
        `Release blocked: a migration failed (${error.code || "error"}). Nothing was deployed.`,
      );
    }
    return { applied: plan.apply };
  } finally {
    await client.end();
  }
}

module.exports = { planFrom, releaseSchema };
