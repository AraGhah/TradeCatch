import { pathToFileURL } from "node:url";
import path from "node:path";

export async function assertNoCachePopulation(
  configFile = ".open-next/.build/open-next.config.edge.mjs",
) {
  const { default: config } = await import(
    pathToFileURL(path.resolve(configFile)).href
  );
  if (config.cloudflare?.skewProtection?.enabled) {
    throw new Error(
      "Release blocked: skew protection needs OpenNext deployment mapping; update the release workflow.",
    );
  }
  for (const name of ["incrementalCache", "tagCache"]) {
    const value = config.default?.override?.[name];
    const resolved = typeof value === "function" ? (await value()).name : value;
    if (resolved && resolved !== "dummy") {
      throw new Error(
        `Release blocked: ${name} needs OpenNext cache population; update the release workflow.`,
      );
    }
  }
}

/**
 * What the live Worker is, pinned on every production release. Before 2026-12
 * none of these was set on the Worker, so it fell back to the releasing
 * machine's .env.local (OpenNext compiles it into the bundle): that is how
 * SAAS_DEV_LOGIN=1 reached production. Nothing secret belongs here. Kept out
 * of wrangler.jsonc because a name set in both environments there becomes a
 * required key of the generated ProcessEnv type.
 */
export const PRODUCTION_IDENTITY = Object.freeze({
  TRADECATCH_ENV: "production",
  NEXT_PUBLIC_TRADECATCH_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://tradecatch.ca",
  NEXT_PUBLIC_DEMO_MODE: "0",
  MISSED_CALL_DURABLE_STORE: "1",
  SAAS_DURABLE_STORE: "1",
  MISSED_CALL_SANDBOX: "0",
  MISSED_CALL_ALLOW_DEMO: "0",
  MISSED_CALL_SKIP_TWILIO_VALIDATE: "0",
  MISSED_CALL_SMS_MODE: "live",
  SAAS_DEV_LOGIN: "0",
  TRADECATCH_E2E: "0",
});

export function releaseArgs({ mode, staging, sha, runId }) {
  return [
    ...(mode === "upload" ? ["versions", "upload"] : ["deploy"]),
    "--config",
    "wrangler.jsonc",
    "--keep-vars",
    "--message",
    `git:${sha},ci:${runId}`,
    ...(staging
      ? ["--env", "staging"]
      : [
          "--env",
          "",
          ...Object.entries(PRODUCTION_IDENTITY).flatMap(([name, value]) => [
            "--var",
            `${name}:${value}`,
          ]),
        ]),
  ];
}
