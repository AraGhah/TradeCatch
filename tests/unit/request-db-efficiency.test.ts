/**
 * Database round trips on the authenticated API path (performance work,
 * 2026-12-22). Production evidence: slow API requests were 2xx dashboard calls
 * right after a sign-in, each opening several fresh connections to the
 * us-west-2 database (590-1,140 ms each, against 82-155 ms per query).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  independentReads,
  prefersSequentialReads,
  SHARED_REQUEST_POOL_MAX,
  withPostgresRequestScope,
} from "../../src/lib/postgres-pool";

const globals = globalThis as Record<string, unknown>;
afterEach(() => {
  delete globals.WebSocketPair;
});

async function overlap(): Promise<{ maxConcurrent: number; results: number[] }> {
  let running = 0;
  let maxConcurrent = 0;
  const read = (value: number) => async () => {
    running += 1;
    maxConcurrent = Math.max(maxConcurrent, running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running -= 1;
    return value;
  };
  const results = await independentReads([read(1), read(2), read(3)] as const);
  return { maxConcurrent, results: [...results] };
}

describe("independent reads", () => {
  it("run together on a warm pool (Node), in order of the results", async () => {
    assert.equal(prefersSequentialReads(), false);
    const { maxConcurrent, results } = await overlap();
    assert.equal(maxConcurrent, 3);
    assert.deepEqual(results, [1, 2, 3]);
  });

  it("run one after another inside a Worker request, where each parallel read would open a new connection", async () => {
    globals.WebSocketPair = class {};
    await withPostgresRequestScope(async () => {
      assert.equal(prefersSequentialReads(), true);
      const { maxConcurrent, results } = await overlap();
      assert.equal(maxConcurrent, 1);
      assert.deepEqual(results, [1, 2, 3]);
    });
    assert.equal(prefersSequentialReads(), false, "outside a request scope there is nothing to share");
  });

  it("propagate the first failure either way", async () => {
    const failing = async () => {
      throw new Error("boom");
    };
    await assert.rejects(() => independentReads([async () => 1, failing] as const), /boom/);
    globals.WebSocketPair = class {};
    await withPostgresRequestScope(() =>
      assert.rejects(() => independentReads([async () => 1, failing] as const), /boom/),
    );
  });

  it("leave room for a transaction plus other stores' reads on the one shared set of connections", () => {
    assert.ok(SHARED_REQUEST_POOL_MAX >= 10);
  });
});

describe("authenticated API path", () => {
  const read = (...parts: string[]) => readFileSync(join(process.cwd(), ...parts), "utf8");

  it("business routes look the session up once for both the administrator and the member check", () => {
    const shared = read("src", "app", "api", "businesses", "[id]", "_shared.ts");
    const body = shared.slice(shared.indexOf("export async function authorizeBusinessMemberOrAdmin"));
    const fn = body.slice(0, body.indexOf("\nexport "));
    assert.equal(fn.match(/requireTenantContext\(\)/g)?.length, 1, "one lookup, memoized");
    assert.match(fn, /authorizeAdminRequest\(\s*request,\s*undefined,\s*\{\s*resolveTenant,?\s*\}\s*\)/);
    assert.match(fn, /const tenant = await resolveTenant\(\)/);
  });

  it("the administrator check uses the resolver it is given and still runs every check on its result", () => {
    const auth = read("src", "lib", "admin-auth.ts");
    assert.match(auth, /requirePlatformAdmin\(options\.resolveTenant\)/);
    const platform = auth.slice(auth.indexOf("export async function requirePlatformAdmin"));
    assert.match(platform.slice(0, 900), /isPlatformAdminIdentity[\s\S]*isPlatformAdmin/);
  });

  it("the session's user, organization and membership reads use independentReads", () => {
    const tenant = read("src", "product", "saas", "tenant.ts");
    assert.match(tenant, /await independentReads\(\[\s*\(\) => store\.getUser/);
  });
});
