/**
 * `fetch` that cannot hang forever.
 *
 * A bare `fetch` has no timeout: a connection that stalls (a phone going into a
 * tunnel, a Worker that never answers) leaves the promise pending for minutes
 * or for good, and with it a "Saving…" button that never comes back. This is a
 * drop-in with the same arguments and the same `Response`, plus one option,
 * `timeoutMs`. When the time is up the request is aborted and the promise
 * rejects with a `RequestTimeoutError`, so every caller's existing `catch`
 * clears its loading state.
 *
 * It does not retry, and it does not read the body. For retries, Retry-After and
 * rate-limit cooldowns use `requestJson` in `./request`.
 *
 * `timedFetch` times only the wait for the response (headers). To bound the body
 * as well use `timedRequest` below, or `useAction` in `./use-action`.
 */

/** How long a normal request may take before the person is told. */
export const DEFAULT_TIMEOUT_MS = 30_000;

export class RequestTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`The request did not finish within ${timeoutMs} ms.`);
    this.name = "TimeoutError";
  }
}

export type TimedRequestInit = RequestInit & {
  /** Give up after this long. Default 30 s. */
  timeoutMs?: number;
};

/**
 * Sends a request and reads its answer under one time limit. `read` turns the
 * response into the value the caller wants, so a body that stalls after the
 * headers arrived is cut off too.
 *
 * The limit does not depend on `fetchImpl` obeying the abort signal: the
 * session keeper wraps `window.fetch` and may be waiting on a sign-in renewal
 * that knows nothing about this request. On a time-out or an abort by the
 * caller, the returned promise rejects at once whatever the fetch is doing.
 */
export function timedRequest<T>(
  input: RequestInfo | URL,
  init: TimedRequestInit,
  read: (response: Response) => Promise<T>,
  fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = init;
  const controller = new AbortController();
  let done = () => {};

  // Rejects first, aborts second: the caller sees the named reason, not the
  // generic AbortError the cancelled fetch raises.
  const cutOff = new Promise<never>((_, reject) => {
    const timer = setTimeout(() => {
      reject(new RequestTimeoutError(timeoutMs));
      controller.abort();
    }, timeoutMs);
    const onAbort = () => {
      reject(new DOMException("The request was aborted.", "AbortError"));
      controller.abort();
    };
    done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
  });

  const answer = fetchImpl(input, { ...rest, signal: controller.signal }).then(
    read,
  );
  return Promise.race([answer, cutOff]).finally(done);
}

export function timedFetch(
  input: RequestInfo | URL,
  init: TimedRequestInit = {},
  fetchImpl?: typeof fetch,
): Promise<Response> {
  return timedRequest(input, init, async (response) => response, fetchImpl);
}
