import { CAPABILITY_CATALOGUE, CAPABILITY_IDS, maxStatusFor } from "./capabilities";
import { INDUSTRIES, sectorEntries } from "./registry";
import type {
  CapabilityId,
  CapabilityStatus,
  IndustryEntry,
  PublicationState,
} from "./types";

export type ReadinessCell = {
  /** What the code allows for this industry's intake model. */
  status: CapabilityStatus;
  /** Whether the industry's copy relies on it (and at which status). */
  claimed?: CapabilityStatus;
  evidence: readonly string[];
};

export type ReadinessRow = {
  id: string;
  state: PublicationState;
  stateReason?: string;
  capabilities: Record<CapabilityId, ReadinessCell>;
};

/**
 * Supported / request-only / unavailable per sector per capability, with the
 * files that prove it. Summarized in docs/industries/README.md.
 */
export function readinessMatrix(
  entries: readonly IndustryEntry[] = INDUSTRIES,
): ReadinessRow[] {
  return sectorEntries(entries).map((entry) => ({
    id: entry.id,
    state: entry.state,
    stateReason: entry.stateReason,
    capabilities: Object.fromEntries(
      CAPABILITY_IDS.map((id) => [
        id,
        {
          status: maxStatusFor(id, entry.intakeModel),
          claimed: entry.capabilities[id],
          evidence: CAPABILITY_CATALOGUE[id].evidence,
        },
      ]),
    ) as Record<CapabilityId, ReadinessCell>,
  }));
}
