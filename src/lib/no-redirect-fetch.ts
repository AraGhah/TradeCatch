/**
 * A fetch that never follows a redirect, and works on Cloudflare Workers.
 *
 * Requests that carry a credential (a Twilio or Stripe key, a Cal.com token,
 * an installation secret) must not be replayed to whatever address a redirect
 * names. The browser-standard way to say that is `redirect: "error"`, but the
 * Workers runtime refuses it outright:
 *
 *   TypeError: Invalid redirect value, must be one of "follow" or "manual"
 *   ("error" won't be implemented since it does not make sense at the edge;
 *   use "manual" and check the response status code).
 *
 * Node accepts "error", so every unit test passed while, in production, every
 * call that used it threw before reaching the network. From 2026-10-21 to
 * 2026-12-01 that made the Twilio voice, Twilio SMS and Stripe health checks
 * fail on every run ("Provider check failed (TypeError)", 836 times each),
 * and would have failed every Cal.com request the same way.
 *
 * This asks for "manual" (which both runtimes accept) and turns any redirect
 * answer into an error, which is what "error" was meant to do.
 */
export class RedirectRefusedError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Refused to follow a redirect (HTTP ${status || "opaque"})`);
    this.name = "RedirectRefusedError";
    this.status = status;
  }
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

/** Looked up at call time, so a test that replaces globalThis.fetch is honoured. */
const globalFetch: FetchLike = (input, init) => fetch(input, init);

export async function fetchWithoutRedirect(
  input: string | URL,
  init: Omit<RequestInit, "redirect"> = {},
  fetchImpl: FetchLike = globalFetch,
): Promise<Response> {
  const response = await fetchImpl(input, { ...init, redirect: "manual" });
  // Browsers and undici hand back an "opaqueredirect" response (status 0);
  // workerd hands back the 3xx itself.
  if (
    response.type === "opaqueredirect" ||
    (response.status >= 300 && response.status < 400)
  ) {
    await response.body?.cancel().catch(() => undefined);
    throw new RedirectRefusedError(response.status);
  }
  return response;
}
