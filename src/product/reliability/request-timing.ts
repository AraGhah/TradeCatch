import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Where one request's time went (performance monitoring).
 *
 * The Worker opens a timing context around each request it observes; the
 * database pool and the outbound fetch wrapper add to it when one is open. The
 * request recorder (observations.ts) then files the totals under the request's
 * normalized route. Only durations and counts are kept: never a query, a URL,
 * a header or a body.
 *
 * Everything here is bookkeeping on the side of real work, so none of it may
 * throw into the caller, and with no context open (Node dev server, tests,
 * scheduled runs) every call is a no-op.
 *
 * Imported by the Worker entry point and by the database pool: keep it tiny and
 * free of other application imports.
 */

export type RequestTiming = {
  /** Database time summed over queries; concurrent queries add up. */
  dbMs: number;
  dbQueries: number;
  /** New physical database connections opened. */
  dbConnects: number;
  dbTimeouts: number;
  /** Outbound fetch time to response headers, summed. */
  extMs: number;
  extCalls: number;
  extTimeouts: number;
};

// The Worker entry point and the generated Next server are separate bundles
// (see postgres-pool.ts): share one carrier through globalThis so both see the
// same context.
const globalForTiming = globalThis as unknown as {
  __tradecatchRequestTiming?: AsyncLocalStorage<RequestTiming>;
  __tradecatchFetchTimingInstalled?: boolean;
};
const storage = (globalForTiming.__tradecatchRequestTiming ??=
  new AsyncLocalStorage<RequestTiming>());

export function newRequestTiming(): RequestTiming {
  return {
    dbMs: 0,
    dbQueries: 0,
    dbConnects: 0,
    dbTimeouts: 0,
    extMs: 0,
    extCalls: 0,
    extTimeouts: 0,
  };
}

export function runWithRequestTiming<T>(timing: RequestTiming, run: () => Promise<T>): Promise<T> {
  return storage.run(timing, run);
}

export function currentRequestTiming(): RequestTiming | undefined {
  try {
    return storage.getStore();
  } catch {
    return undefined;
  }
}

const finiteMs = (ms: number) => (Number.isFinite(ms) && ms > 0 ? ms : 0);

export function noteDatabaseQuery(ms: number, timedOut = false): void {
  const timing = currentRequestTiming();
  if (!timing) return;
  timing.dbMs += finiteMs(ms);
  timing.dbQueries += 1;
  if (timedOut) timing.dbTimeouts += 1;
}

export function noteDatabaseConnect(): void {
  const timing = currentRequestTiming();
  if (timing) timing.dbConnects += 1;
}

export function noteExternalCall(ms: number, timedOut = false): void {
  const timing = currentRequestTiming();
  if (!timing) return;
  timing.extMs += finiteMs(ms);
  timing.extCalls += 1;
  if (timedOut) timing.extTimeouts += 1;
}

export function isTimeoutError(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "TimeoutError" || name === "AbortError";
}

/**
 * Times outbound fetches made while a request is being observed. Installed
 * once per isolate by the Worker entry point. The wrapper changes nothing about
 * the call: same arguments, same result, same error; only the elapsed time to
 * the response headers is noted. Properties of the original (such as the
 * framework's own patch markers) are copied so nothing that inspects
 * `globalThis.fetch` sees a different function.
 */
export function installFetchTiming(
  target: { fetch: typeof fetch } = globalThis,
  clock: () => number = Date.now,
): void {
  if (target === globalThis && globalForTiming.__tradecatchFetchTimingInstalled) return;
  const original = target.fetch;
  if (typeof original !== "function") return;
  if ((original as { __tradecatchTimed?: boolean }).__tradecatchTimed) return;
  const timed = async function timedFetch(
    this: unknown,
    ...args: Parameters<typeof fetch>
  ): Promise<Response> {
    if (!currentRequestTiming()) return original.apply(this, args);
    const started = clock();
    try {
      const response = await original.apply(this, args);
      noteExternalCall(clock() - started);
      return response;
    } catch (error) {
      noteExternalCall(clock() - started, isTimeoutError(error));
      throw error;
    }
  };
  try {
    Object.assign(timed, original);
  } catch {
    // Copying markers is best effort.
  }
  (timed as { __tradecatchTimed?: boolean }).__tradecatchTimed = true;
  target.fetch = timed as typeof fetch;
  if (target === globalThis) globalForTiming.__tradecatchFetchTimingInstalled = true;
}
