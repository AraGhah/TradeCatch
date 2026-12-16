/**
 * Exponential backoff with full jitter for the monitor's own database retries.
 * Attempt n (0-based) waits a random time in [0, min(max, base * 2^n)), so
 * runs that start in the same second (several Cloudflare locations, the
 * per-minute and 15-minute schedules) do not retry against a struggling
 * database at the same moment.
 */
export function backoffDelayMs(
  attempt: number,
  policy: { retryBaseMs: number; retryMaxMs: number },
  random: () => number = Math.random,
): number {
  const ceiling = Math.min(policy.retryMaxMs, policy.retryBaseMs * 2 ** Math.max(0, attempt));
  const r = Math.min(Math.max(random(), 0), 1);
  return Math.floor(r * ceiling);
}

export const sleep = (ms: number): Promise<void> =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
