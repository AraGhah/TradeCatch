import {
  acknowledgeOutage,
  applyObservation,
  MAX_PENDING_OUTAGES,
  parseObservation,
  type LedgerOutage,
} from "./outage-ledger";

/** The storage the ledger uses: the Durable Object key-value API. */
export type LedgerStorage = {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
};

const KEY = "outages";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/**
 * The request handling of the ledger, separate from the Durable Object class so
 * it can be tested in Node with a plain storage object. Requests come only from
 * this Worker's own code through the binding (a Durable Object has no public
 * URL); input is still validated, and nothing but parsed facts is stored.
 */
export async function handleLedgerRequest(storage: LedgerStorage, request: Request): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (request.method === "GET" && path === "/pending")
    return json(200, { outages: (await storage.get<LedgerOutage[]>(KEY)) ?? [] });
  if (request.method !== "POST") return json(405, { error: "method" });
  // The body is read before storage: between a storage read and write the
  // Durable Object's input gate holds other requests back, so the read-modify-
  // write below cannot interleave with another record or acknowledgement.
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "body" });
  }
  const outages = (await storage.get<LedgerOutage[]>(KEY)) ?? [];
  if (path === "/record") {
    const observation = parseObservation(body);
    if (!observation) return json(400, { error: "observation" });
    const next = applyObservation(outages, observation);
    if (outages.length >= MAX_PENDING_OUTAGES && next.length === outages.length)
      console.warn(JSON.stringify({ event: "tradecatch.monitoring.outage_ledger_full" }));
    await storage.put(KEY, next);
    return json(200, { ok: true });
  }
  if (path === "/acknowledge") {
    const { id, lastSeenAt } = (body ?? {}) as { id?: unknown; lastSeenAt?: unknown };
    if (typeof id !== "string" || typeof lastSeenAt !== "string") return json(400, { error: "acknowledge" });
    const result = acknowledgeOutage(outages, id, lastSeenAt);
    if (result.removed) await storage.put(KEY, result.outages);
    return json(200, { removed: result.removed });
  }
  return json(404, { error: "path" });
}

/**
 * One instance ("database-outages") holds every database outage the monitor
 * could not store in the database itself. Its storage does not depend on
 * PostgreSQL.
 */
export class MonitorOutageLedger {
  constructor(private readonly ctx: DurableObjectState) {}

  fetch(request: Request): Promise<Response> {
    return handleLedgerRequest(this.ctx.storage, request);
  }
}
