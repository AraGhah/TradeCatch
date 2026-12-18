import { launchFlagEnabled, type LaunchFlag } from "@/lib/launch-flags";
import callTransferEn from "@/messages/launch/call-transfer.en.json";
import callTransferFr from "@/messages/launch/call-transfer.fr.json";

/**
 * Copy that changes when a launch capability is switched on. The base catalogs
 * (en.json, fr.json) say what is true while the capability is off; each file in
 * src/messages/launch replaces individual messages, by their dotted path, with
 * what is true once it is on. The flag is read on the server, where the catalog
 * is loaded, so a page never mixes the two.
 */
type Overrides = Record<string, unknown>;

export const LAUNCH_COPY: Partial<Record<LaunchFlag, Record<"en" | "fr", Overrides>>> = {
  callTransfer: { en: callTransferEn, fr: callTransferFr },
};

/** A copy of `messages` with one value replaced. The path must already exist. */
function replaced(messages: unknown, path: string[], value: unknown): unknown {
  const [head, ...rest] = path;
  if (messages === null || typeof messages !== "object" || !(head in messages)) {
    throw new Error(`launch copy targets a missing message: ${path.join(".")}`);
  }
  const current = (messages as Record<string, unknown>)[head];
  const next = rest.length === 0 ? value : replaced(current, rest, value);
  if (Array.isArray(messages)) {
    const copy = [...messages];
    copy[Number(head)] = next;
    return copy;
  }
  return { ...(messages as Record<string, unknown>), [head]: next };
}

export function applyOverrides<T>(messages: T, overrides: Overrides): T {
  let out: unknown = messages;
  for (const [path, value] of Object.entries(overrides)) {
    out = replaced(out, path.split("."), value);
  }
  return out as T;
}

/** The catalog for `locale`, with the copy of every launch capability that is on. */
export function withLaunchCopy<T extends object>(
  messages: T,
  locale: string,
  env: Record<string, string | undefined> = process.env,
): T {
  const lang = locale === "fr" ? "fr" : "en";
  let out = messages;
  for (const [flag, copy] of Object.entries(LAUNCH_COPY)) {
    if (copy && launchFlagEnabled(flag as LaunchFlag, env)) {
      out = applyOverrides(out, copy[lang]);
    }
  }
  return out;
}
