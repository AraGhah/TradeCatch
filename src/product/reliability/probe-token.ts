/**
 * Marks the monitor's own availability checks so the Worker's request recorder
 * can leave them out of real-traffic statistics (they are measured on their
 * own, in tc_monitor_probes).
 *
 * The mark is an HMAC of a fixed label under the monitoring secret, not the
 * user agent: anyone can send a user agent, and a forged one must not be able
 * to hide real requests (a flood of server errors, say) from the error-rate and
 * latency rules. The token proves nothing else and grants nothing: a request
 * carrying it is served exactly like any other.
 *
 * Imported by the Worker entry point: tiny, WebCrypto only, no other imports.
 */

export const PROBE_HEADER = "x-tradecatch-probe";
const LABEL = "tradecatch-monitor-probe-v1";

export async function probeToken(secret: string | undefined): Promise<string | undefined> {
  const key = secret?.trim();
  if (!key) return undefined;
  try {
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(key),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = new Uint8Array(
      await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(LABEL)),
    );
    let hex = "";
    for (const byte of signature.slice(0, 16)) hex += byte.toString(16).padStart(2, "0");
    return hex;
  } catch {
    return undefined;
  }
}

/** Constant-time comparison of two short ASCII strings. */
export function sameToken(a: string | null | undefined, b: string | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}
