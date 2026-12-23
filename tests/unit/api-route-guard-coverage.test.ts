import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { it } from "node:test";

/**
 * Every API route either checks who is calling or is listed here as public.
 * A new route that does neither fails this test. admin/ and businesses/ have
 * stricter tests of their own (admin- and business-route-authz-coverage).
 */
const ROOT = path.join(process.cwd(), "src", "app", "api");

const GUARDS = [
  // signed-in customer
  "requireTenantContext",
  "requireTenantFeature",
  "requireBillingContext",
  "requireSchedulingAccess",
  "requireVoiceActor",
  // operator or scheduler secret
  "authorizeOpsRequest",
  "guardOpsRequest",
  "authorizeNotificationJob",
  "authorized",
  "handleAgentRequest",
  // signed webhook
  "assertTwilioWebhook",
  "readVerifiedTwilioForm",
  "receptionistPost",
  "verifyRelayTurn",
  "verifyStripeSignature",
  "authorizeGmailPush",
  // credential carried by the request itself
  "findOrgIdByApiKeyHash",
  "verifyUnsubscribeToken",
];

/** Open to anyone on purpose, and why that is safe. */
const PUBLIC: Record<string, string> = {
  "auth/account-recovery": "sign-in flow, rate limited",
  "auth/callback": "single-use sign-in token, rate limited",
  "auth/forgot-password":
    "sign-in flow, same answer for unknown emails, rate limited",
  "auth/logout": "only ends the caller's own session",
  "auth/magic-link":
    "sign-in flow, same answer for unknown emails, rate limited",
  "auth/password-login": "sign-in flow, rate limited",
  "auth/refresh": "requires the refresh cookie, rate limited",
  "auth/session": "only describes the caller's own session",
  "auth/set-password": "single-use token, rate limited",
  "auth/set-password/check": "single-use token, rate limited",
  "book-audit": "public form, Turnstile and rate limited",
  "client-error": "public error report, rate limited",
  "help/articles": "published help text",
  "help/articles/[id]": "published help text",
  "installations/verify":
    "checks the installation credential in the body, rate limited",
  "receptionist/demo": "website demo with no side effects, rate limited",
  "receptionist/demo/voice": "website demo with no side effects, rate limited",
  "referrals/submit": "public form, Turnstile and rate limited",
  "webhooks/google-calendar":
    "per-business channel token checked in the sync service",
};

function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routes(full);
    return name === "route.ts"
      ? [path.relative(ROOT, dir).replaceAll("\\", "/")]
      : [];
  });
}
const all = routes(ROOT).filter(
  (route) => !/^(admin|businesses)\//.test(route),
);
const handlers = (route: string) => {
  const source = readFileSync(
    path.join(ROOT, ...route.split("/"), "route.ts"),
    "utf8",
  );
  return {
    source,
    guarded: new RegExp(`\\b(${GUARDS.join("|")})\\s*\\(`).test(source),
  };
};

it("every API route is guarded or deliberately public", () => {
  assert.ok(all.length > 80, "the route scan found the API");
  assert.deepEqual(
    all.filter((route) => !PUBLIC[route] && !handlers(route).guarded),
    [],
  );
});

it("the public list names only existing routes without a guard", () => {
  assert.deepEqual(
    Object.keys(PUBLIC).filter(
      (route) => !all.includes(route) || handlers(route).guarded,
    ),
    [],
  );
});

it("every public route that accepts a write is rate limited, except signing out", () => {
  const open = Object.keys(PUBLIC).filter((route) => {
    const { source } = handlers(route);
    return (
      /function POST/.test(source) &&
      !/\b(consume|enforce)Policy\s*\(/.test(source)
    );
  });
  assert.deepEqual(open, ["auth/logout"]);
});
