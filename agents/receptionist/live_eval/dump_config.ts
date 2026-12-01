/**
 * Writes the agent config TradeCatch would serve for a sample business with phone
 * booking on, so the live text evaluation runs on the real production prompt.
 * Run from the repo root: npx tsx agents/receptionist/live_eval/dump_config.ts <out.json>
 */
import { writeFileSync } from "node:fs";
import { demoClientAccount } from "../../../src/product/missed-call/fixtures";
import { buildAgentConfig } from "../../../src/product/receptionist/agent-config";
import { buildProfileConfig, profileSettingsSchema } from "../../../src/product/receptionist/profile";

const client = demoClientAccount({ id: "client_eval", contractorDisplayName: "Nord Plomberie" });
const config = buildProfileConfig(
  {
    organizationId: "org_eval",
    phoneNumberE164: "+14385597100",
    activated: true,
    settings: profileSettingsSchema.parse({
      knowledge: { companyName: "Nord Plomberie" },
      notifyEmail: "owner@example.com",
      appointmentSettings: { phoneBooking: true },
    }),
    updatedAt: new Date().toISOString(),
  },
  { client },
);
// A Wednesday at 11:00 in Montréal: open.
const out = buildAgentConfig(config, new Date("2026-10-28T15:00:00Z"));
writeFileSync(process.argv[2]!, JSON.stringify(out, null, 2));
console.log("bookingEnabled", out.bookingEnabled, "instructions chars", out.instructions.length);
