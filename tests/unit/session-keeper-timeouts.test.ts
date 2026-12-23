import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSessionKeeper } from "../../src/lib/client/session-keeper";
import {
  RequestTimeoutError,
  timedFetch,
  timedRequest,
} from "../../src/lib/client/timed-fetch";

/**
 * "Loading sales leads…" could stay on screen for good: the session keeper
 * wraps window.fetch, and after a 401 it waited on a renewal with no time limit
 * and no link to the caller's own. These tests hold the two rules that fix it:
 * a request's limit applies whatever its fetch is doing, and an expired
 * administrator token is replaced without reloading the page.
 */

const never = () => new Promise<Response>(() => {});
const status = (code: number) => new Response("{}", { status: code });

function keeper(answer: (path: string, call: number) => Response | Promise<Response>) {
  const calls: string[] = [];
  let signedOut = 0;
  const base = (async (input: RequestInfo | URL) => {
    const path = new URL(String(input), "https://app.test").pathname;
    calls.push(path);
    return answer(path, calls.filter((entry) => entry === path).length);
  }) as typeof fetch;
  const made = createSessionKeeper({
    fetch: base,
    now: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    origin: "https://app.test",
    onSignedOut: () => {
      signedOut += 1;
    },
  });
  return { fetch: made.fetch, calls, signedOut: () => signedOut };
}

const ADMIN = "/api/admin/sales-leads";
const REFRESH = "/api/auth/refresh";
const TOKEN = "/api/auth/admin-token";

describe("requests always end", () => {
  it("times out while the keeper waits on a renewal that never answers", async () => {
    const k = keeper((path) => (path === REFRESH ? never() : status(401)));
    await assert.rejects(timedFetch(ADMIN, { timeoutMs: 40 }, k.fetch), RequestTimeoutError);
    assert.deepEqual(k.calls, [ADMIN, REFRESH]);
  });

  it("times out when the headers arrive but the body never does", async () => {
    const stalled = (async () => new Response(new ReadableStream({ start() {} }))) as typeof fetch;
    await assert.rejects(
      timedRequest("/x", { timeoutMs: 40 }, (response) => response.json(), stalled),
      RequestTimeoutError,
    );
  });

  it("lets go at once when the caller aborts, even if the fetch ignores it", async () => {
    const controller = new AbortController();
    const pending = timedFetch("/x", { signal: controller.signal }, never as typeof fetch);
    controller.abort();
    await assert.rejects(pending, { name: "AbortError" });
    await assert.rejects(timedFetch("/x", { signal: controller.signal }, never as typeof fetch), {
      name: "AbortError",
    });
  });

  it("passes answers and network errors through unchanged", async () => {
    assert.equal((await timedFetch("/x", {}, async () => status(503))).status, 503);
    await assert.rejects(
      timedFetch("/x", {}, async () => {
        throw new TypeError("offline");
      }),
      TypeError,
    );
  });
});

describe("the administrator token renews itself", () => {
  it("asks for a new one when an admin call is still refused after the sign-in renewal", async () => {
    const k = keeper((path, call) => status(path === ADMIN && call < 3 ? 401 : 200));
    assert.equal((await k.fetch(ADMIN)).status, 200);
    assert.deepEqual(k.calls, [ADMIN, REFRESH, ADMIN, TOKEN, ADMIN]);
  });

  it("does not loop, and shows the refusal, when the token is not granted", async () => {
    const k = keeper((path) => status(path === REFRESH ? 200 : path === TOKEN ? 403 : 401));
    assert.equal((await k.fetch(ADMIN)).status, 401);
    assert.deepEqual(k.calls, [ADMIN, REFRESH, ADMIN, TOKEN]);
    assert.equal(k.signedOut(), 0);
  });

  it("is never asked for by a customer call, nor after a 403", async () => {
    const customer = keeper((path) => status(path === REFRESH ? 200 : 401));
    await customer.fetch("/api/app/me");
    assert.deepEqual(customer.calls, ["/api/app/me", REFRESH, "/api/app/me"]);
    const forbidden = keeper(() => status(403));
    assert.equal((await forbidden.fetch(ADMIN)).status, 403);
    assert.deepEqual(forbidden.calls, [ADMIN]);
  });

  it("is shared by calls that are refused together", async () => {
    let granted = false;
    const k = keeper(async (path) => {
      if (path === TOKEN) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        granted = true;
      }
      return status(path === ADMIN && !granted ? 401 : 200);
    });
    const answers = await Promise.all([k.fetch(ADMIN), k.fetch(ADMIN)]);
    assert.deepEqual(answers.map((answer) => answer.status), [200, 200]);
    assert.equal(k.calls.filter((path) => path === TOKEN).length, 1);
  });
});
