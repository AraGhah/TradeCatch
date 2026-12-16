import type { DatabaseFailureClass } from "@/lib/postgres-pool";

/**
 * Database outages kept OUTSIDE the database (Durable Object storage), so an
 * outage the monitor could only email about is still recorded as an incident
 * once the database answers again.
 *
 * Before 2026-12-07 the only trace of such an outage was the gap it left in the
 * monitor's heartbeat. A gap shorter than `monitor.gapMs` (4 minutes) left no
 * incident and no resolution email: the 17:56 UTC "Database is unavailable"
 * alert (dbdown-1996295) was followed by a healthy run one minute later and was
 * never recorded or resolved.
 *
 * The ledger holds facts only: times, short failure codes and classes, the
 * Cloudflare location the check ran from, and the dbdown window numbers. It
 * never holds an error message, a connection string or customer data.
 */

export type OutageObservation = {
  /** When the failed monitor run started (ISO). */
  at: string;
  /** See databaseFailureCode: a SQLSTATE, a network code or a fixed name. */
  failureCode: string;
  failureClass: DatabaseFailureClass;
  /** Cloudflare location (IATA code) the run's checks went out from, if known. */
  checkedFrom?: string;
  /** The dbdown-<window> reference of the email for this run. */
  window: number;
  emergency: "sent" | "failed" | "not_configured";
};

export type LedgerOutage = {
  /** Stable for the outage: used as the incident's correlation id. */
  id: string;
  /** The first failed run: the incident's start time. */
  startedAt: string;
  /** The latest failed run seen. */
  lastSeenAt: string;
  failures: number;
  firstWindow: number;
  lastWindow: number;
  failureCodes: string[];
  failureClasses: DatabaseFailureClass[];
  checkedFrom: string[];
  emergencySent: number;
};

export type OutageLedger = {
  record(observation: OutageObservation): Promise<void>;
  /** Outages not yet recorded as incidents, oldest first. */
  pending(): Promise<LedgerOutage[]>;
  /**
   * Removes an outage once it is recorded as an incident. Nothing is removed
   * when a failure arrived after `lastSeenAt` was read; the outage is then
   * offered again, and the incident engine's start-time check keeps it from
   * becoming a second incident.
   */
  acknowledge(id: string, lastSeenAt: string): Promise<boolean>;
};

/** Failures closer together than this belong to the same outage. */
export const OUTAGE_MERGE_MS = 30 * 60_000;
/** A safety bound on what the ledger keeps while the database stays down. */
export const MAX_PENDING_OUTAGES = 50;
const MAX_LIST = 8;

const CODE = /^[0-9A-Z_]{2,32}$/;
const COLO = /^[A-Z]{3}$/;
const CLASSES: readonly DatabaseFailureClass[] = [
  "connectivity",
  "authentication",
  "overload",
  "provider",
  "configuration",
  "unknown",
];

function addUnique<T>(list: T[], value: T | undefined): T[] {
  if (value === undefined || list.includes(value)) return list;
  return [...list, value].slice(-MAX_LIST);
}

/** A well-formed observation, or null. Anything else is dropped, never stored. */
export function parseObservation(input: unknown): OutageObservation | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const at = typeof o.at === "string" && Number.isFinite(Date.parse(o.at)) ? new Date(o.at).toISOString() : null;
  const window = typeof o.window === "number" && Number.isSafeInteger(o.window) && o.window >= 0 ? o.window : null;
  if (!at || window === null) return null;
  const failureCode = typeof o.failureCode === "string" && CODE.test(o.failureCode) ? o.failureCode : "UNKNOWN";
  const failureClass = CLASSES.includes(o.failureClass as DatabaseFailureClass)
    ? (o.failureClass as DatabaseFailureClass)
    : "unknown";
  const checkedFrom = typeof o.checkedFrom === "string" && COLO.test(o.checkedFrom) ? o.checkedFrom : undefined;
  const emergency =
    o.emergency === "sent" || o.emergency === "failed" || o.emergency === "not_configured"
      ? o.emergency
      : "failed";
  return { at, failureCode, failureClass, checkedFrom, window, emergency };
}

/**
 * The ledger after one more failed run. A failure within OUTAGE_MERGE_MS of the
 * latest pending outage extends it (its start time never moves); otherwise it
 * opens a new one.
 */
export function applyObservation(
  outages: readonly LedgerOutage[],
  observation: OutageObservation,
): LedgerOutage[] {
  const at = Date.parse(observation.at);
  const latest = [...outages].sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))[0];
  const sent = observation.emergency === "sent" ? 1 : 0;
  if (latest && Math.abs(at - Date.parse(latest.lastSeenAt)) <= OUTAGE_MERGE_MS) {
    const merged: LedgerOutage = {
      ...latest,
      startedAt: at < Date.parse(latest.startedAt) ? observation.at : latest.startedAt,
      lastSeenAt: at > Date.parse(latest.lastSeenAt) ? observation.at : latest.lastSeenAt,
      failures: latest.failures + 1,
      firstWindow: Math.min(latest.firstWindow, observation.window),
      lastWindow: Math.max(latest.lastWindow, observation.window),
      failureCodes: addUnique(latest.failureCodes, observation.failureCode),
      failureClasses: addUnique(latest.failureClasses, observation.failureClass),
      checkedFrom: addUnique(latest.checkedFrom, observation.checkedFrom),
      emergencySent: latest.emergencySent + sent,
    };
    return outages.map((outage) => (outage.id === latest.id ? merged : outage));
  }
  const created: LedgerOutage = {
    id: `dbo_${at.toString(36)}_${observation.window}`,
    startedAt: observation.at,
    lastSeenAt: observation.at,
    failures: 1,
    firstWindow: observation.window,
    lastWindow: observation.window,
    failureCodes: [observation.failureCode],
    failureClasses: [observation.failureClass],
    checkedFrom: observation.checkedFrom ? [observation.checkedFrom] : [],
    emergencySent: sent,
  };
  // Oldest first; past the bound the oldest is dropped (and logged by the caller).
  return [...outages, created]
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .slice(-MAX_PENDING_OUTAGES);
}

export function acknowledgeOutage(
  outages: readonly LedgerOutage[],
  id: string,
  lastSeenAt: string,
): { outages: LedgerOutage[]; removed: boolean } {
  const target = outages.find((outage) => outage.id === id);
  if (!target || target.lastSeenAt !== lastSeenAt) return { outages: [...outages], removed: false };
  return { outages: outages.filter((outage) => outage.id !== id), removed: true };
}

/** For tests and for Node servers without Durable Objects (lost on restart). */
export function createMemoryOutageLedger(): OutageLedger & { snapshot(): LedgerOutage[] } {
  let outages: LedgerOutage[] = [];
  return {
    async record(observation) {
      const parsed = parseObservation(observation);
      if (parsed) outages = applyObservation(outages, parsed);
    },
    async pending() {
      return outages.map((outage) => ({ ...outage }));
    },
    async acknowledge(id, lastSeenAt) {
      const next = acknowledgeOutage(outages, id, lastSeenAt);
      outages = next.outages;
      return next.removed;
    },
    snapshot: () => outages.map((outage) => ({ ...outage })),
  };
}

/** The structural part of a Durable Object namespace binding this needs. */
export type OutageLedgerNamespace = {
  idFromName(name: string): unknown;
  get(id: never): { fetch(input: string, init?: RequestInit): Promise<Response> };
};

const LEDGER_NAME = "database-outages";
const LEDGER_ORIGIN = "https://monitor-outage-ledger.internal";
/** A ledger call never holds the monitor longer than this. */
export const LEDGER_TIMEOUT_MS = 5_000;

function timed<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** The ledger held by the MonitorOutageLedger Durable Object (one instance). */
export function createDurableObjectOutageLedger(namespace: OutageLedgerNamespace): OutageLedger {
  const stub = () => namespace.get(namespace.idFromName(LEDGER_NAME) as never);
  async function call<T>(path: string, body?: unknown): Promise<T> {
    const response = await timed(
      stub().fetch(`${LEDGER_ORIGIN}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      LEDGER_TIMEOUT_MS,
    );
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error("Outage ledger request failed"), { code: "LEDGER_UNAVAILABLE" });
    }
    return (await response.json()) as T;
  }
  return {
    async record(observation) {
      await call("/record", observation);
    },
    async pending() {
      const result = await call<{ outages: LedgerOutage[] }>("/pending");
      return Array.isArray(result.outages) ? result.outages : [];
    },
    async acknowledge(id, lastSeenAt) {
      const result = await call<{ removed?: boolean }>("/acknowledge", { id, lastSeenAt });
      return Boolean(result.removed);
    },
  };
}

/**
 * The Worker entry (worker.ts) registers its binding here on every invocation;
 * the monitor route, which runs inside the same invocation through OpenNext,
 * reads it back. Shared through globalThis because the Worker entry and the
 * generated Next server are separate bundles (as in postgres-pool.ts).
 */
const carrier = globalThis as unknown as { __tradecatchOutageLedger?: OutageLedgerNamespace };

export function registerOutageLedgerNamespace(namespace: OutageLedgerNamespace | undefined): void {
  if (namespace) carrier.__tradecatchOutageLedger = namespace;
}

export function registeredOutageLedger(): OutageLedger | undefined {
  const namespace = carrier.__tradecatchOutageLedger;
  return namespace ? createDurableObjectOutageLedger(namespace) : undefined;
}

export function resetOutageLedgerRegistrationForTests(): void {
  delete carrier.__tradecatchOutageLedger;
}
