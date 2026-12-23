/**
 * Keeps a signed-in browser signed in while the short-lived access token
 * (15 minutes, HttpOnly cookie) comes and goes.
 *
 * - Renews about a minute before the access token expires, and again as soon
 *   as the tab is shown or the network comes back after the laptop slept.
 * - Wraps `fetch` for our own `/api/` routes: an answer of 401 triggers one
 *   renewal and one retry of the same request. A request is only ever retried
 *   after the server refused it at the sign-in check, before doing anything.
 * - The admin console also needs a separate two-hour administrator token. When
 *   an `/api/admin/` call is still refused after the renewal, that token is
 *   asked for again and the call retried once more. The server only issues it
 *   to an administrator whose session passed the second factor.
 * - Every renewal has a time limit. Without one, a renewal that never answered
 *   held every waiting API call, and pages stayed on "Loading…" for good.
 * - When renewal is refused (signed out elsewhere, password reset, session
 *   revoked), sends the person to the login page instead of leaving a broken
 *   page.
 *
 * The browser never sees a token: renewal is a POST whose answer only says
 * when the new access token expires. No token is stored in localStorage.
 * No React imports, so it can be unit-tested with a fake window.
 */

import { timedRequest } from "./timed-fetch";

export const RENEW_BEFORE_EXPIRY_MS = 60_000;
/** A renewal that has not answered by then counts as "unavailable". */
export const RENEW_TIMEOUT_MS = 15_000;
const MIN_DELAY_MS = 5_000;
const REFRESH_URL = "/api/auth/refresh";
const ADMIN_TOKEN_URL = "/api/auth/admin-token";

export type RenewOutcome = "renewed" | "signed_out" | "unavailable";

export type KeeperEnv = {
  fetch: typeof fetch;
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  /** Same-origin base, e.g. window.location.origin. */
  origin: string;
  onSignedOut: () => void;
};

export function createSessionKeeper(env: KeeperEnv, initialExpiresAt?: number) {
  let expiresAtMs = initialExpiresAt ? initialExpiresAt * 1000 : 0;
  let timer: unknown = null;
  let inflight: Promise<RenewOutcome> | null = null;
  let adminInflight: Promise<boolean> | null = null;
  let stopped = false;
  let signedOut = false;
  // The real fetch, captured before the wrapper is installed, so renewal never loops.
  const baseFetch = env.fetch;

  function schedule() {
    if (stopped) return;
    if (timer !== null) env.clearTimeout(timer);
    timer = null;
    if (!expiresAtMs) return;
    const delay = Math.max(
      MIN_DELAY_MS,
      expiresAtMs - RENEW_BEFORE_EXPIRY_MS - env.now(),
    );
    timer = env.setTimeout(() => {
      timer = null;
      void renew();
    }, delay);
  }

  async function doRenew(): Promise<RenewOutcome> {
    try {
      const res = await timedRequest(
        REFRESH_URL,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
          timeoutMs: RENEW_TIMEOUT_MS,
        },
        async (response) => ({
          ok: response.ok,
          status: response.status,
          body: (response.ok
            ? await response.json().catch(() => ({}))
            : {}) as { accessExpiresAt?: unknown },
        }),
        baseFetch,
      );
      if (res.ok) {
        const { body } = res;
        if (typeof body.accessExpiresAt === "number") {
          expiresAtMs = body.accessExpiresAt * 1000;
        }
        schedule();
        return "renewed";
      }
      if (res.status === 401) {
        if (!signedOut) {
          signedOut = true;
          env.onSignedOut();
        }
        return "signed_out";
      }
      // Rate limited or the service is down: try again shortly, keep the page.
      expiresAtMs = env.now() + RENEW_BEFORE_EXPIRY_MS + 30_000;
      schedule();
      return "unavailable";
    } catch {
      expiresAtMs = env.now() + RENEW_BEFORE_EXPIRY_MS + 30_000;
      schedule();
      return "unavailable";
    }
  }

  /** One renewal at a time; callers arriving meanwhile share its result. */
  function renew(): Promise<RenewOutcome> {
    inflight ??= doRenew().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  /** Asks for a new administrator token; one request at a time, shared. */
  function renewAdminToken(): Promise<boolean> {
    adminInflight ??= timedRequest(
      ADMIN_TOKEN_URL,
      {
        method: "POST",
        credentials: "same-origin",
        timeoutMs: RENEW_TIMEOUT_MS,
      },
      async (response) => response.ok,
      baseFetch,
    )
      .catch(() => false)
      .finally(() => {
        adminInflight = null;
      });
    return adminInflight;
  }

  /** Renews now if the token is due (tab shown again, network back). */
  function renewIfDue() {
    if (!expiresAtMs || env.now() >= expiresAtMs - RENEW_BEFORE_EXPIRY_MS) {
      void renew();
    }
  }

  /** The path of a call to our own API that needs a sign-in, else null. */
  function ownApiPath(input: RequestInfo | URL): string | null {
    try {
      const raw =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const url = new URL(raw, env.origin);
      return url.origin === env.origin &&
        url.pathname.startsWith("/api/") &&
        !url.pathname.startsWith("/api/auth/")
        ? url.pathname
        : null;
    } catch {
      return null;
    }
  }

  /** A fetch that renews the sign-in once and retries when an own API call answers 401. */
  const wrappedFetch: typeof fetch = async (input, init) => {
    const path = ownApiPath(input);
    if (stopped || !path) return baseFetch(input, init);
    // A Request body can be read only once: send a copy, keep the original.
    const send = () =>
      baseFetch(input instanceof Request ? input.clone() : input, init);
    const bodyIsStream =
      typeof ReadableStream !== "undefined" &&
      init?.body instanceof ReadableStream;
    const first = await send();
    if (first.status !== 401 || bodyIsStream) return first;
    const outcome = await renew();
    if (outcome !== "renewed") return first;
    const second = await send();
    if (second.status !== 401 || !path.startsWith("/api/admin/")) return second;
    return (await renewAdminToken()) ? send() : second;
  };

  schedule();

  return {
    renew,
    renewIfDue,
    fetch: wrappedFetch,
    get expiresAtMs() {
      return expiresAtMs;
    },
    stop() {
      stopped = true;
      if (timer !== null) env.clearTimeout(timer);
      timer = null;
    },
  };
}
