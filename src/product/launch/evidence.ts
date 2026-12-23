import { readDatabaseEnvironment } from "@/lib/database-environment";
import {
  classifyDatabaseFailure,
  databaseFailureCode,
} from "@/lib/postgres-pool";
import { REQUIRED_SCHEMA_MIGRATIONS } from "@/lib/required-migrations";
import type { LaunchEvidence, ServiceReading } from "./readiness";

type Queryable = {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
};

export type EvidenceDeps = {
  /** Undefined when no database is configured. */
  db?: Queryable;
  now: () => Date;
  listServices: () => Promise<ServiceReading[]>;
  checkSessionSigning: () => Promise<boolean>;
  /** Longest one read may take, so a stalled database cannot hang the page. */
  timeoutMs?: number;
};

async function within<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        // This exact message is what databaseFailureCode names QUERY_TIMEOUT.
        timer = setTimeout(
          () => reject(new Error("database check timed out")),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const iso = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const date = new Date(value as string | Date);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

/**
 * Reads what production has already proven. Read-only: it places no call,
 * sends no message and writes no row. Each reading that fails is left out, so
 * the evaluation reports it as unproven instead of the page failing.
 */
export async function collectLaunchEvidence(
  deps: EvidenceDeps,
): Promise<LaunchEvidence> {
  const timeoutMs = deps.timeoutMs ?? 5_000;
  const sessionSigning = await deps.checkSessionSigning().catch(() => false);
  const evidence: LaunchEvidence = {
    now: deps.now(),
    database: { ok: false, code: "NOT_CONFIGURED" },
    services: [],
    sessionSigning,
  };
  const db = deps.db;
  if (!db) return evidence;

  const ping = () => within(db.query("SELECT 1"), timeoutMs);
  try {
    // One retry, and only for a network failure: a refused login or an
    // overloaded server does not improve by asking again.
    await ping().catch((error: unknown) => {
      if (
        classifyDatabaseFailure(databaseFailureCode(error)) !== "connectivity"
      )
        throw error;
      return ping();
    });
  } catch (error) {
    evidence.database = { ok: false, code: databaseFailureCode(error) };
    return evidence;
  }
  evidence.database = { ok: true };

  const read = async (name: string, run: () => Promise<void>) => {
    try {
      await within(run(), timeoutMs);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "tradecatch.launch.evidence_unavailable",
          evidence: name,
          code: databaseFailureCode(error),
        }),
      );
    }
  };

  // In a row, not together: in a Worker each parallel read opens a new connection.
  await read("label", async () => {
    evidence.database.label = await readDatabaseEnvironment(db);
  });
  await read("migrations", async () => {
    const { rows } = await db.query(
      "SELECT id FROM mc_schema_migrations WHERE id = ANY($1::text[])",
      [[...REQUIRED_SCHEMA_MIGRATIONS]],
    );
    const present = new Set((rows as { id: string }[]).map((row) => row.id));
    evidence.database.missingMigrations = REQUIRED_SCHEMA_MIGRATIONS.filter(
      (id) => !present.has(id),
    );
  });
  await read("monitor", async () => {
    const { rows } = await db.query(
      "SELECT key, updated_at FROM mc_ops_meta WHERE key IN ('monitor_write_probe', 'monitor_last_run')",
    );
    for (const row of rows as { key: string; updated_at: unknown }[]) {
      if (row.key === "monitor_write_probe")
        evidence.database.lastWriteAt = iso(row.updated_at);
      else evidence.monitorRanAt = iso(row.updated_at);
    }
  });
  await read("website", async () => {
    const { rows } = await db.query(
      "SELECT max(at) AS at FROM tc_monitor_probes WHERE target = 'page' AND ok",
    );
    evidence.websiteOkAt = iso((rows[0] as { at?: unknown } | undefined)?.at);
  });
  await read("live_call", async () => {
    // Only the voice agent's own report of a finished call counts. The sandbox
    // and the website demo never write one.
    const { rows } = await db.query(
      `SELECT max(ended_at) AS at FROM rc_call_sessions
       WHERE status = 'completed'
         AND data->'activity'->>'provider' = 'livekit'
         AND data->'activity'->>'origin' = 'agent_report'`,
    );
    evidence.liveCallAt = iso((rows[0] as { at?: unknown } | undefined)?.at);
  });
  await read("services", async () => {
    evidence.services = await deps.listServices();
  });
  return evidence;
}
