import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import en from "../../src/messages/en.json";
import fr from "../../src/messages/fr.json";
import {
  comparisonRowsFromCatalog,
  planCardCapabilityIds,
} from "../../src/lib/plan-marketing";
import {
  effectiveReceptionistMode,
  hasReceptionistModeChoice,
  isCapabilityIncluded,
  receptionistModesFor,
  settingsCapabilitiesFor,
} from "../../src/product/saas/plan-catalog";
import { voiceCapabilitiesForOrganization } from "../../src/product/receptionist/plan-limits";
import { businessFeaturesPatchSchema } from "../../src/product/demo/business-service";

const FLAG = "LAUNCH_ENABLE_CALL_TRANSFER";
let saved: string | undefined;
beforeEach(() => {
  saved = process.env[FLAG];
});
afterEach(() => {
  if (saved === undefined) delete process.env[FLAG];
  else process.env[FLAG] = saved;
});

describe("live call transfer on the pricing page", () => {
  it("is a Professional-only line while the launch switch is on", () => {
    process.env[FLAG] = "1";
    assert.equal(isCapabilityIncluded("professional", "liveTransfer"), true);
    assert.equal(isCapabilityIncluded("essential", "liveTransfer"), false);
    assert.ok(planCardCapabilityIds("professional").includes("liveTransfer"));
    assert.ok(!planCardCapabilityIds("essential").includes("liveTransfer"));
    const row = comparisonRowsFromCatalog().find((r) => r.capabilityId === "liveTransfer");
    assert.deepEqual(row?.values, ["n", "y"]);
  });

  it("is not advertised anywhere while the launch switch is off", () => {
    delete process.env[FLAG];
    assert.equal(isCapabilityIncluded("professional", "liveTransfer"), false);
    assert.ok(!planCardCapabilityIds("professional").includes("liveTransfer"));
    assert.equal(
      comparisonRowsFromCatalog().some((r) => r.capabilityId === "liveTransfer"),
      false,
    );
  });

  it("carries the agreed wording in both languages", () => {
    assert.equal(
      en.pricing.planExtras.liveTransfer.description,
      "Instantly transfer calls to a real person when customers request human assistance.",
    );
    assert.equal(fr.pricing.planExtras.liveTransfer.label, "Transfert d'appel vers un humain");
  });
});

describe("receptionist mode", () => {
  it("Essential chooses between voice and SMS; Professional is voice only", () => {
    assert.deepEqual([...receptionistModesFor("essential")], ["voice", "sms"]);
    assert.equal(hasReceptionistModeChoice("essential"), true);
    assert.deepEqual([...receptionistModesFor("professional")], ["voice"]);
    assert.equal(hasReceptionistModeChoice("professional"), false);
  });

  it("ignores a saved mode the plan does not offer", () => {
    assert.equal(effectiveReceptionistMode("essential", "sms"), "sms");
    assert.equal(effectiveReceptionistMode("professional", "sms"), "voice");
    assert.equal(effectiveReceptionistMode("essential", "bogus"), "voice");
    assert.equal(effectiveReceptionistMode("essential", undefined), "voice");
  });

  it("is accepted by the features validator, and nothing else is", () => {
    assert.equal(businessFeaturesPatchSchema.safeParse({ receptionistMode: "sms" }).success, true);
    assert.equal(businessFeaturesPatchSchema.safeParse({ receptionistMode: "fax" }).success, false);
    assert.equal(businessFeaturesPatchSchema.safeParse({ somethingElse: true }).success, false);
  });
});

describe("settings capabilities", () => {
  it("shows the transfer toggle on Professional and a locked row on Essential", () => {
    process.env[FLAG] = "1";
    assert.equal(settingsCapabilitiesFor("professional").liveTransfer, "included");
    const essential = settingsCapabilitiesFor("essential");
    assert.equal(essential.liveTransfer, "upgrade");
    assert.equal(essential.liveTransferPlan, "professional");
  });

  it("hides transfer entirely while the launch switch is off", () => {
    delete process.env[FLAG];
    assert.equal(settingsCapabilitiesFor("professional").liveTransfer, "hidden");
    assert.equal(settingsCapabilitiesFor("essential").liveTransfer, "hidden");
  });
});

describe("owner switches narrow the live receptionist", () => {
  it("live transfer follows the Professional toggle", () => {
    process.env[FLAG] = "1";
    assert.equal(voiceCapabilitiesForOrganization({ plan: "professional" }).transfer, true);
    assert.equal(
      voiceCapabilitiesForOrganization({ plan: "professional", features: { callTransfer: false } })
        .transfer,
      false,
    );
  });

  it("a toggle can never grant transfer to Essential", () => {
    process.env[FLAG] = "1";
    assert.equal(
      voiceCapabilitiesForOrganization({ plan: "essential", features: { callTransfer: true } })
        .transfer,
      false,
    );
  });

  it("SMS mode or receptionist off stops voice answering", () => {
    assert.equal(voiceCapabilitiesForOrganization({ plan: "essential" }).voice, true);
    assert.equal(
      voiceCapabilitiesForOrganization({ plan: "essential", features: { receptionistMode: "sms" } })
        .voice,
      false,
    );
    assert.equal(
      voiceCapabilitiesForOrganization({ plan: "essential", features: { aiReceptionist: false } })
        .voice,
      false,
    );
    // Professional cannot be put in SMS mode.
    assert.equal(
      voiceCapabilitiesForOrganization({ plan: "professional", features: { receptionistMode: "sms" } })
        .voice,
      true,
    );
  });
});
