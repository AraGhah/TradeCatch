import type messages from "@/messages/en.json";
import type { ScenarioId } from "./scenarios";
import type { AudioTiming } from "./timeline";

/** The demo's interface strings (`callDemo.ui`), already translated. */
export type CallUi = (typeof messages)["callDemo"]["ui"];

/** One trade's call, for the recording chosen by the launch flags. */
export type ScenarioCopy = {
  id: ScenarioId;
  variant: string;
  label: string;
  business: string;
  caller: string;
  phone: string;
  service: string;
  address: string;
  urgency: string;
  /** Who takes a transferred call (plumbing, electrical). */
  owner?: string;
  ownerRole?: string;
  lines: string[];
  actionTitles: string[];
  actionItems: string[];
  busy: string;
  outcome: string;
  next: string;
  notifyTitle: string;
  notifyBody: string;
  result: string;
  srSummary: string;
};

/** Everything the client needs to play one call. */
export type CallDemoData = {
  scenario: ScenarioCopy;
  timing: AudioTiming;
  envMs: number;
  audioSrc: string;
};

type RawScenario = Omit<ScenarioCopy, "id" | "variant" | "lines" | "actionTitles" | "actionItems" | "busy" | "outcome" | "next" | "notifyTitle" | "notifyBody" | "result" | "srSummary"> & {
  variants: Record<string, Pick<ScenarioCopy, "lines" | "actionTitles" | "actionItems" | "busy" | "outcome" | "next" | "notifyTitle" | "notifyBody" | "result" | "srSummary">>;
};

/** Pure: `raw` reads keys inside `callDemo` (next-intl's t.raw). */
export function scenarioCopy(
  raw: (key: string) => unknown,
  id: ScenarioId,
  variant: string,
): ScenarioCopy {
  const { variants, ...scenario } = raw(`scenarios.${id}`) as RawScenario;
  const chosen = variants[variant];
  if (!chosen) throw new Error(`callDemo.scenarios.${id} has no variant ${variant}`);
  return { ...scenario, id, variant, ...chosen };
}

/** Formats "{current} of {total}". */
export function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}
