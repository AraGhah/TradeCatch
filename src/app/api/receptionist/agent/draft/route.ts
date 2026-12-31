import { NextRequest } from "next/server";
import {
  handleAgentRequest,
  reportSchema,
} from "@/product/receptionist/agent-api";

export const dynamic = "force-dynamic";

/**
 * Ops-only: what the voice agent knows so far, sent during the call. It is only
 * stored; nobody is notified. If the agent's server dies before the final report,
 * the scheduled tick closes the call from it and the owner still gets the message.
 *
 * Its own path rather than a flag on /report: a web server that predates it
 * answers 404, where an ignored flag would close the call in the middle.
 */
export async function POST(request: NextRequest) {
  return handleAgentRequest(
    request,
    "draft",
    reportSchema,
    async ({ config, body, runtime }) => ({
      saved: await runtime.agentCalls.recordDraft(config, {
        callId: body.callId,
        fromE164: body.from,
        language: body.language,
        intent: body.intent,
        slots: body.slots,
        transcript: body.transcript,
        callback: body.callback,
        emergency: body.emergency,
        urgency: body.urgency,
        durationSeconds: body.durationSeconds,
      }),
    }),
  );
}
