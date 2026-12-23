#!/usr/bin/env node
"use strict";
/**
 * Records which deployment DATABASE_URL belongs to (one row in mc_ops_meta).
 *
 *   node scripts/mark-database-environment.js                     read only
 *   node scripts/mark-database-environment.js production --yes    label it
 *
 * Launch readiness and the demo-reset guard read this label. Repeating the
 * command is harmless. An existing different label is never overwritten. No
 * other row is touched and the connection string is never printed.
 */
const KEY = "deployment_environment";
const ALLOWED = ["production", "staging", "development"];

function parseArgs(args) {
  const [environment, ...rest] = args;
  if (environment === undefined) return { environment: null };
  if (!ALLOWED.includes(environment) || rest.some((arg) => arg !== "--yes"))
    throw new Error(
      "Usage: node scripts/mark-database-environment.js [production|staging|development --yes]",
    );
  if (!rest.includes("--yes"))
    throw new Error("Nothing written. Add --yes to label this database.");
  return { environment };
}

/** Returns the label after the call; throws when a different one is already recorded. */
async function markDatabaseEnvironment(client, environment) {
  if (environment)
    await client.query(
      `INSERT INTO mc_ops_meta (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO NOTHING`,
      [KEY, environment],
    );
  const { rows } = await client.query(
    "SELECT value FROM mc_ops_meta WHERE key = $1",
    [KEY],
  );
  const current = rows[0]?.value ?? null;
  if (environment && current !== environment)
    throw new Error(
      `This database is already labelled "${current}". Check DATABASE_URL; the label was not changed.`,
    );
  return current;
}

async function main() {
  const { environment } = parseArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is required.");
  const { Client } = require("pg");
  const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(
    new URL(url).hostname,
  );
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
    ...(local ? {} : { ssl: { rejectUnauthorized: false } }),
  });
  await client.connect();
  try {
    const current = await markDatabaseEnvironment(client, environment);
    console.log(`Database environment label: ${current ?? "(none)"}`);
  } finally {
    await client.end();
  }
}

if (require.main === module)
  main().catch((error) => {
    console.error(error.code ? `Database error ${error.code}` : error.message);
    process.exitCode = 1;
  });

module.exports = { KEY, parseArgs, markDatabaseEnvironment };
