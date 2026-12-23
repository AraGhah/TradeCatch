import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, type PoolClient, type PoolConfig } from "pg";
import {
  noteDatabaseConnect,
  noteDatabaseQuery,
} from "@/product/reliability/request-timing";

/**
 * Connections opened for one Worker invocation, keyed by what makes two pools
 * interchangeable (the connection string and settings other than sizing). Every
 * store module used to key them by its own pool, so one request touching the
 * account store, the missed-call store and the rate limiter opened three sets
 * of connections. Each new connection to the database costs several network
 * round trips (TCP, TLS, authentication through the pooler): measured at
 * 590-1,140 ms from Quebec to the us-west-2 pooler on 2026-12-22, against 82-155 ms
 * for a query on an open connection. Sharing them is the largest single saving
 * on an authenticated API request.
 */
type RequestPools = { pools: Map<string, Pool>; closed: boolean };
// The Worker entrypoint and the generated Next server are separate bundles.
// Share the context carrier so both bundles see the same invocation scope.
const globalForPostgres = globalThis as unknown as {
  __tradecatchPostgresRequestPools?: AsyncLocalStorage<RequestPools>;
};
const requestPools = (globalForPostgres.__tradecatchPostgresRequestPools ??=
  new AsyncLocalStorage<RequestPools>());

const SAFE_NETWORK_CODES = [
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EHOSTUNREACH",
];

/**
 * A database error's code, safe to log: a five-character Postgres SQLSTATE
 * (`42P01` = table missing, `42703` = column missing, `28P01` = bad password)
 * or a known network code. Never the driver message, which can quote
 * connection strings or row values.
 */
export function safeDatabaseErrorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== "string") return undefined;
  return /^[0-9A-Z]{5}$/.test(code) || SAFE_NETWORK_CODES.includes(code)
    ? code
    : undefined;
}

/**
 * Fixed messages from `pg`, `pg-pool` and the monitor's own timers that carry
 * no error code. Only these exact texts are recognised; the message itself is
 * never logged or sent anywhere.
 */
const UNCODED_FAILURES: [RegExp, string][] = [
  [/^Connection terminated due to connection timeout$/, "CONNECT_TIMEOUT"],
  [/^timeout exceeded when trying to connect$/, "CONNECT_TIMEOUT"],
  [/^Connection terminated unexpectedly$/, "CONNECTION_CLOSED"],
  [/^Connection terminated$/, "CONNECTION_CLOSED"],
  [
    /^(?:database check timed out|timeout|Query read timeout)$/,
    "QUERY_TIMEOUT",
  ],
];

/**
 * What kind of failure a code from databaseFailureCode is. Each kind needs a
 * different response: a network path or timeout (connectivity), a refused
 * login (authentication), no free connections or resources (overload), the
 * provider pausing, restarting or failing internally (provider), or a missing
 * setting on this Worker (configuration).
 */
export type DatabaseFailureClass =
  | "connectivity"
  | "authentication"
  | "overload"
  | "provider"
  | "configuration"
  | "unknown";

export function classifyDatabaseFailure(
  code: string | undefined,
): DatabaseFailureClass {
  const c = code ?? "UNKNOWN";
  if (c === "28P01" || c === "28000") return "authentication";
  if (c === "NOT_CONFIGURED" || c === "3D000") return "configuration";
  if (["53300", "53400", "53200", "53100", "57014"].includes(c))
    return "overload";
  if (c.startsWith("57P") || c === "XX000" || c === "25006" || c === "08P01")
    return "provider";
  if (
    c.startsWith("08") ||
    [
      "CONNECT_TIMEOUT",
      "QUERY_TIMEOUT",
      "CONNECTION_CLOSED",
      ...SAFE_NETWORK_CODES,
    ].includes(c)
  )
    return "connectivity";
  return "unknown";
}

/**
 * Bounds that every pool gets unless it sets its own. `pg` waits forever by
 * default, for a connection and for a query's answer. On 2026-12-07 the
 * network path from one Cloudflare location to the database stalled: a
 * scheduled run then waited about 260 seconds on sockets that never answered,
 * and in 10 of 11 such runs the monitor hung before it could alert. These
 * limits make a stalled socket fail with CONNECT_TIMEOUT or QUERY_TIMEOUT, so
 * the caller's own error handling and retries run instead. The query limit sits
 * well above any normal application query and below the database's own
 * statement_timeout (120 s), so a slow but healthy query is not cut short.
 */
export const DEFAULT_CONNECT_TIMEOUT_MS = 8_000;
export const DEFAULT_QUERY_TIMEOUT_MS = 30_000;

export function withPoolDefaults(options: PoolConfig): PoolConfig {
  return {
    ...options,
    connectionTimeoutMillis:
      options.connectionTimeoutMillis || DEFAULT_CONNECT_TIMEOUT_MS,
    query_timeout: options.query_timeout || DEFAULT_QUERY_TIMEOUT_MS,
  };
}

/**
 * Why a database operation failed, as a short code that is safe to log and to
 * put in an administrator alert: a SQLSTATE or network code when the error has
 * one, a fixed code for the known uncoded `pg` failures, otherwise "UNKNOWN".
 */
export function databaseFailureCode(error: unknown): string {
  const direct = safeDatabaseErrorCode(error);
  if (direct) return direct;
  const nested = (error as { errors?: unknown } | null)?.errors;
  if (Array.isArray(nested))
    for (const inner of nested) {
      const code = safeDatabaseErrorCode(inner);
      if (code) return code;
    }
  const message = error instanceof Error ? error.message : "";
  for (const [pattern, code] of UNCODED_FAILURES)
    if (pattern.test(message)) return code;
  return "UNKNOWN";
}

/**
 * Connections one invocation may hold at once across all stores. Higher than a
 * single store's `max` because every store now draws from the same set; a
 * request that held one connection in a transaction while another store
 * queried used to get that second connection from its own pool, and still must.
 */
export const SHARED_REQUEST_POOL_MAX = 10;

function shareKey(options: PoolConfig): string {
  const {
    max: _max,
    idleTimeoutMillis: _idle,
    connectionTimeoutMillis: _connect,
    ...rest
  } = options;
  void _max;
  void _idle;
  void _connect;
  try {
    return JSON.stringify(rest, Object.keys(rest).sort());
  } catch {
    return String(options.connectionString ?? "");
  }
}

const QUERY_TIMEOUT_CODES = new Set([
  "QUERY_TIMEOUT",
  "CONNECT_TIMEOUT",
  "57014",
]);

/** Times one database call into the request's timing context (request-timing.ts), if one is open. */
async function timedQuery<T>(run: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const result = await run();
    noteDatabaseQuery(Date.now() - started);
    return result;
  } catch (error) {
    let timedOut = false;
    try {
      timedOut = QUERY_TIMEOUT_CODES.has(databaseFailureCode(error));
    } catch {
      timedOut = false;
    }
    noteDatabaseQuery(Date.now() - started, timedOut);
    throw error;
  }
}

/** Wraps a checked-out client's `query` so transactions are timed too. */
function timeClient(client: PoolClient): PoolClient {
  const marked = client as PoolClient & { __tradecatchTimed?: boolean };
  if (marked.__tradecatchTimed) return client;
  const query = client.query.bind(client) as (...args: unknown[]) => unknown;
  marked.__tradecatchTimed = true;
  (client as unknown as { query: (...args: unknown[]) => unknown }).query = (
    ...args: unknown[]
  ) => {
    // Callback-style calls are passed through untouched.
    if (typeof args[args.length - 1] === "function") return query(...args);
    return timedQuery(() => query(...args) as Promise<unknown>);
  };
  return client;
}

function managedPool(options: PoolConfig): Pool {
  const pool = new Pool(withPoolDefaults(options));
  pool.on("connect", () => noteDatabaseConnect());
  // pg forwards disconnected idle-client errors to the pool, after removing
  // that client. Without a listener EventEmitter throws outside query catches,
  // which can surface as an unhandled CloudflareSocket rejection. Do not retry
  // writes here or persist diagnostics through the failed database itself.
  pool.on("error", (error: Error & { code?: string }) => {
    console.error(
      JSON.stringify({
        event: "tradecatch.postgres.idle_error",
        code: safeDatabaseErrorCode(error) ?? "UNKNOWN",
      }),
    );
  });
  return pool;
}

/** Share connections only inside the current Worker invocation. Reopening a
 * socket for every SQL statement exhausts the platform's subrequest budget. */
export async function withPostgresRequestScope<T>(
  run: () => Promise<T>,
  options: { independent?: boolean } = {},
): Promise<T> {
  const existing = requestPools.getStore();
  if (existing && !existing.closed && !options.independent) return run();
  const state: RequestPools = { pools: new Map(), closed: false };
  return requestPools.run(state, async () => {
    try {
      return await run();
    } finally {
      state.closed = true;
      const poolCount = state.pools.size;
      const cleanupStartedAt = Date.now();
      const closed = await Promise.allSettled(
        [...state.pools.values()].map((pool) => pool.end()),
      );
      const cleanupDurationMs = Date.now() - cleanupStartedAt;
      if (closed.some((result) => result.status === "rejected"))
        console.error(
          JSON.stringify({
            event: "tradecatch.postgres.cleanup_failed",
            poolCount,
            cleanupDurationMs,
          }),
        );
      else if (cleanupDurationMs > 1000)
        // pool.end() should be near-instant once queries drain; a slow
        // cleanup here is itself evidence of a stuck socket, not just noise.
        console.warn(
          JSON.stringify({
            event: "tradecatch.postgres.cleanup_slow",
            poolCount,
            cleanupDurationMs,
          }),
        );
    }
  });
}

/**
 * Workers sockets belong to the invocation that opened them. Cached stores
 * retain this facade, never a live socket across invocations. Streaming work
 * continuing after its scope closes uses an independent one-shot connection.
 * Node servers retain their ordinary connection pooling.
 */
export function createPostgresPool(options: PoolConfig): Pool {
  const target = managedPool(options);
  if (!("WebSocketPair" in globalThis)) return target;

  const key = shareKey(options);

  function currentPool(): Pool | undefined {
    const scope = requestPools.getStore();
    if (!scope || scope.closed) return undefined;
    let scoped = scope.pools.get(key);
    if (!scoped) {
      scoped = managedPool({
        ...options,
        max: Math.max(options.max ?? 0, SHARED_REQUEST_POOL_MAX),
      });
      scope.pools.set(key, scoped);
    }
    return scoped;
  }

  return new Proxy(target, {
    get(pool, property, receiver) {
      if (property === "query") {
        return async (...args: unknown[]) => {
          const current = currentPool();
          if (current)
            return timedQuery(() =>
              Reflect.apply(current.query, current, args),
            );
          const scoped = managedPool(options);
          try {
            return await timedQuery(() =>
              Reflect.apply(scoped.query, scoped, args),
            );
          } finally {
            await scoped.end();
          }
        };
      }
      if (property === "connect") {
        return async () => {
          const current = currentPool();
          if (current) return timeClient(await current.connect());
          const scoped = managedPool(options);
          try {
            const client = timeClient(await scoped.connect());
            const release = client.release.bind(client);
            client.release = () => {
              release(true);
              void scoped.end().catch(() => {
                console.error("[postgres] Request connection cleanup failed");
              });
            };
            return client;
          } catch (error) {
            await scoped.end();
            throw error;
          }
        };
      }
      return Reflect.get(pool, property, receiver);
    },
  });
}

/**
 * Whether independent reads should run one after another instead of together.
 * True inside a Worker request scope: connections there live only as long as
 * the request, so reads started together each open a new connection, and a new
 * connection costs several round trips (TCP, TLS, authentication) where a query
 * on an open one costs one. Measured 2026-12-22 against the production pooler,
 * member dashboard request: 1.35-1.50 s with the account lookups in a row on
 * one connection, 1.79-2.09 s with them in parallel on three. On a warm pool
 * (Node) the parallel form is faster, so this is false there.
 */
export function prefersSequentialReads(): boolean {
  if (!("WebSocketPair" in globalThis)) return false;
  const scope = requestPools.getStore();
  return Boolean(scope && !scope.closed);
}

/** Runs independent reads together, or in a row where that is faster (see prefersSequentialReads). */
export async function independentReads<T extends readonly unknown[]>(reads: {
  [K in keyof T]: () => Promise<T[K]>;
}): Promise<T> {
  if (!prefersSequentialReads())
    return Promise.all(reads.map((read) => read())) as unknown as Promise<T>;
  const results: unknown[] = [];
  for (const read of reads) results.push(await read());
  return results as unknown as T;
}

let sharedPool: Pool | null = null;

/**
 * The application's shared pool. The first connection string wins; every
 * durable store passes the same `DATABASE_URL`.
 */
export function getPgPool(connectionString: string): Pool {
  if (!sharedPool) {
    sharedPool = createPostgresPool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: DEFAULT_CONNECT_TIMEOUT_MS,
    });
  }
  return sharedPool;
}

/**
 * Test seam: lets a suite run the real billing SQL against an in-process
 * PostgreSQL (see tests/support/pglite-pool.ts). Application code never calls
 * it; pass null afterwards to restore the normal lazy pool.
 */
export function setPgPoolForTests(next: Pool | null): void {
  sharedPool = next;
}

export async function closePgPool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end();
    sharedPool = null;
  }
}

/**
 * A lazily filled `connection string -> pool` cache for one store module.
 * Each call returns its own cache, so every store keeps its own pool (and its
 * own `max` connections) exactly as when each module kept a private Map.
 */
export function createPostgresPoolCache(
  options: Omit<PoolConfig, "connectionString"> = {},
): (connectionString: string) => Pool {
  const pools = new Map<string, Pool>();
  return (connectionString) => {
    let pool = pools.get(connectionString);
    if (!pool) {
      pool = createPostgresPool({ ...options, connectionString });
      pools.set(connectionString, pool);
    }
    return pool;
  };
}
