import type { Pool } from "pg";
import type { AiCallMode } from "@/product/telephony/types";

export type CheckStatus = "pending" | "passed" | "not_forwarded" | "answered" | "busy" | "failed";
export type SettledStatus = Exclude<CheckStatus, "pending">;

export type ForwardingCheck = {
  id: string;
  organizationId: string;
  trigger: "manual" | "scheduled";
  status: CheckStatus;
  mode: AiCallMode;
  businessE164: string;
  tradecatchE164: string;
  callSid: string | null;
  startedAt: string;
  finishedAt: string | null;
  startedBy: string | null;
};

export type ForwardingMonitor = {
  organizationId: string;
  enabled: boolean;
  nextDueAt: string | null;
  /** Failed scheduled checks in a row. */
  failures: number;
  alertedAt: string | null;
};

export type ForwardingCheckStore = {
  /** False when this business already has a check in progress. */
  start(check: ForwardingCheck): Promise<boolean>;
  setCallSid(id: string, callSid: string): Promise<void>;
  /** Only the first caller settles a check; everyone else gets false. */
  settle(id: string, status: SettledStatus, at: string): Promise<boolean>;
  latest(organizationId: string): Promise<ForwardingCheck | null>;
  latestPassed(organizationId: string): Promise<ForwardingCheck | null>;
  countSince(organizationId: string, since: string): Promise<number>;
  pending(limit: number): Promise<ForwardingCheck[]>;
  pendingForNumber(tradecatchE164: string): Promise<ForwardingCheck | null>;
  getMonitor(organizationId: string): Promise<ForwardingMonitor | null>;
  saveMonitor(monitor: ForwardingMonitor, actor: string, at: string): Promise<void>;
  /** Takes the due monitors and moves them to `until`, so no other worker takes them too. */
  claimDue(now: string, until: string, limit: number): Promise<ForwardingMonitor[]>;
};

export function createMemoryForwardingCheckStore(): ForwardingCheckStore {
  const checks: ForwardingCheck[] = [];
  const monitors = new Map<string, ForwardingMonitor>();
  const newest = (match: (c: ForwardingCheck) => boolean) =>
    structuredClone(
      checks.filter(match).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null,
    );
  return {
    async start(check) {
      if (checks.some((c) => c.organizationId === check.organizationId && c.status === "pending")) {
        return false;
      }
      checks.push(structuredClone(check));
      return true;
    },
    async setCallSid(id, callSid) {
      const row = checks.find((c) => c.id === id);
      if (row) row.callSid = callSid;
    },
    async settle(id, status, at) {
      const row = checks.find((c) => c.id === id && c.status === "pending");
      if (!row) return false;
      row.status = status;
      row.finishedAt = at;
      return true;
    },
    latest: async (org) => newest((c) => c.organizationId === org),
    latestPassed: async (org) => newest((c) => c.organizationId === org && c.status === "passed"),
    countSince: async (org, since) =>
      checks.filter((c) => c.organizationId === org && c.startedAt >= since).length,
    pending: async (limit) =>
      structuredClone(checks.filter((c) => c.status === "pending").slice(0, limit)),
    pendingForNumber: async (number) =>
      newest((c) => c.status === "pending" && c.tradecatchE164 === number),
    getMonitor: async (org) => structuredClone(monitors.get(org) ?? null),
    async saveMonitor(monitor) {
      monitors.set(monitor.organizationId, structuredClone(monitor));
    },
    async claimDue(now, until, limit) {
      const due = [...monitors.values()]
        .filter((m) => m.enabled && m.nextDueAt !== null && m.nextDueAt <= now)
        .slice(0, limit);
      for (const m of due) m.nextDueAt = until;
      return structuredClone(due);
    },
  };
}

const iso = (value: unknown): string | null =>
  value ? new Date(value as string | Date).toISOString() : null;

function checkFrom(row: Record<string, unknown> | undefined): ForwardingCheck | null {
  if (!row) return null;
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    trigger: row.trigger_kind as ForwardingCheck["trigger"],
    status: row.status as CheckStatus,
    mode: row.mode as AiCallMode,
    businessE164: String(row.business_e164),
    tradecatchE164: String(row.tradecatch_e164),
    callSid: (row.call_sid as string) ?? null,
    startedAt: iso(row.started_at)!,
    finishedAt: iso(row.finished_at),
    startedBy: (row.started_by as string) ?? null,
  };
}

const monitorFrom = (row: Record<string, unknown>): ForwardingMonitor => ({
  organizationId: String(row.organization_id),
  enabled: Boolean(row.enabled),
  nextDueAt: iso(row.next_due_at),
  failures: Number(row.failures),
  alertedAt: iso(row.alerted_at),
});

export function createPostgresForwardingCheckStore(pool: Pick<Pool, "query">): ForwardingCheckStore {
  const one = async (where: string, params: unknown[]) =>
    checkFrom(
      (
        await pool.query(
          `SELECT * FROM tc_forwarding_checks WHERE ${where} ORDER BY started_at DESC LIMIT 1`,
          params,
        )
      ).rows[0],
    );
  return {
    async start(c) {
      const res = await pool.query(
        `INSERT INTO tc_forwarding_checks
           (id, organization_id, trigger_kind, mode, business_e164, tradecatch_e164, started_at, started_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (organization_id) WHERE status = 'pending' DO NOTHING
         RETURNING id`,
        [
          c.id,
          c.organizationId,
          c.trigger,
          c.mode,
          c.businessE164,
          c.tradecatchE164,
          c.startedAt,
          c.startedBy,
        ],
      );
      return res.rows.length === 1;
    },
    async setCallSid(id, callSid) {
      await pool.query(`UPDATE tc_forwarding_checks SET call_sid = $2 WHERE id = $1`, [id, callSid]);
    },
    async settle(id, status, at) {
      const res = await pool.query(
        `UPDATE tc_forwarding_checks SET status = $2, finished_at = $3
          WHERE id = $1 AND status = 'pending' RETURNING id`,
        [id, status, at],
      );
      return res.rows.length === 1;
    },
    latest: (org) => one("organization_id = $1", [org]),
    latestPassed: (org) => one("organization_id = $1 AND status = 'passed'", [org]),
    async countSince(org, since) {
      const res = await pool.query(
        `SELECT count(*)::int AS n FROM tc_forwarding_checks
          WHERE organization_id = $1 AND started_at >= $2`,
        [org, since],
      );
      return Number(res.rows[0].n);
    },
    async pending(limit) {
      const res = await pool.query(
        `SELECT * FROM tc_forwarding_checks WHERE status = 'pending' ORDER BY started_at LIMIT $1`,
        [limit],
      );
      return res.rows.map((row) => checkFrom(row)!);
    },
    pendingForNumber: (number) => one("tradecatch_e164 = $1 AND status = 'pending'", [number]),
    async getMonitor(org) {
      const res = await pool.query(
        `SELECT * FROM tc_forwarding_monitors WHERE organization_id = $1`,
        [org],
      );
      return res.rows[0] ? monitorFrom(res.rows[0]) : null;
    },
    async saveMonitor(m, actor, at) {
      await pool.query(
        `INSERT INTO tc_forwarding_monitors
           (organization_id, enabled, next_due_at, failures, alerted_at, updated_at, updated_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (organization_id) DO UPDATE
           SET enabled = $2, next_due_at = $3, failures = $4, alerted_at = $5,
               updated_at = $6, updated_by = $7`,
        [m.organizationId, m.enabled, m.nextDueAt, m.failures, m.alertedAt, at, actor],
      );
    },
    async claimDue(now, until, limit) {
      const res = await pool.query(
        `UPDATE tc_forwarding_monitors SET next_due_at = $2
          WHERE organization_id IN (
            SELECT organization_id FROM tc_forwarding_monitors
             WHERE enabled AND next_due_at <= $1
             ORDER BY next_due_at LIMIT $3
             FOR UPDATE SKIP LOCKED)
          RETURNING *`,
        [now, until, limit],
      );
      return res.rows.map(monitorFrom);
    },
  };
}
