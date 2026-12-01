import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import {
  fetchWithoutRedirect,
  RedirectRefusedError,
} from "../../src/lib/no-redirect-fetch";
import {
  providerFailureDetail,
  providerProbes,
} from "../../src/product/reliability/probes";

const ROOT = join(__dirname, "..", "..");

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

describe("fetchWithoutRedirect (Workers-compatible no-redirect fetch)", () => {
  it("asks the runtime for manual redirects, never the value Workers reject", async () => {
    let seen: RequestInit | undefined;
    await fetchWithoutRedirect("https://api.example.test/a", { method: "GET" }, async (_i, init) => {
      seen = init;
      return new Response("{}", { status: 200 });
    });
    assert.equal(seen?.redirect, "manual");
    assert.equal(seen?.method, "GET");
  });

  it("returns ordinary answers, including errors, unchanged", async () => {
    for (const status of [200, 204, 401, 404, 500]) {
      const response = await fetchWithoutRedirect("https://x.test", {}, async () =>
        new Response(status === 204 ? null : "x", { status }),
      );
      assert.equal(response.status, status);
    }
  });

  it("refuses a 3xx (workerd) and an opaque redirect (browsers, undici)", async () => {
    await assert.rejects(
      fetchWithoutRedirect("https://x.test", {}, async () =>
        new Response(null, { status: 302, headers: { location: "https://elsewhere.test" } }),
      ),
      (error: unknown) => error instanceof RedirectRefusedError && error.status === 302,
    );
    const opaque = { type: "opaqueredirect", status: 0, body: null } as unknown as Response;
    await assert.rejects(
      fetchWithoutRedirect("https://x.test", {}, async () => opaque),
      RedirectRefusedError,
    );
  });

  it("names a refused redirect in the provider check detail", () => {
    assert.equal(
      providerFailureDetail(new RedirectRefusedError(301)),
      "Provider check failed (the provider answered with a redirect)",
    );
  });

  it("a Twilio probe that would be redirected fails closed, without following", async () => {
    const calls: string[] = [];
    const probes = await providerProbes(
      { TWILIO_ACCOUNT_SID: `AC${"a".repeat(32)}`, TWILIO_AUTH_TOKEN: "t" }, // secret-scan: allow
      async (input) => {
        calls.push(String(input));
        return new Response(null, { status: 307, headers: { location: "https://evil.test" } });
      },
    );
    assert.equal(calls.length, 1, "the redirect target is never requested");
    const voice = probes.find((p) => p.service === "twilio_voice");
    assert.equal(voice?.status, "unavailable");
    assert.match(voice?.detail ?? "", /redirect/);
  });
});

describe("no shipped code uses redirect: \"error\"", () => {
  it("src/ and worker.ts never pass the redirect value the Workers runtime rejects", () => {
    const offenders: string[] = [];
    const files = [...sourceFiles(join(ROOT, "src")), join(ROOT, "worker.ts")];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, index) => {
        const code = line.trim();
        if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return;
        if (/redirect\s*:\s*["'`]error["'`]/.test(code))
          offenders.push(`${relative(ROOT, file)}:${index + 1}`);
      });
    }
    assert.deepEqual(
      offenders,
      [],
      "Cloudflare Workers throw TypeError for redirect: \"error\"; use fetchWithoutRedirect from src/lib/no-redirect-fetch.ts",
    );
  });
});
