import { NextRequest, NextResponse } from "next/server";
import {
  authorizeOpsRequest,
  logOpsAccess,
  missingOpsActorResponse,
  unauthorizedOpsResponse,
} from "@/lib/ops-auth";
import { takeForwardingCheckCall } from "@/product/phone-setup/forwarding-check";
import { forwardingCheckDeps } from "@/product/phone-setup/runtime";
import { buildAgentConfig } from "@/product/receptionist/agent-config";
import { logReceptionistDiagnostic } from "@/product/receptionist/diagnostics";
import { inactiveLineNotice } from "@/product/receptionist/inactive-line";
import { resolveAgentVoice } from "@/product/receptionist/custom-voice/agent-voice";
import { getVoiceService } from "@/product/receptionist/custom-voice/runtime";
import { getReceptionistRuntime } from "@/product/receptionist/runtime";
import { getSaasStore } from "@/product/saas/runtime";
import {
  callerPolicyFor,
  personalCallMessage,
} from "@/product/telephony/caller-policy";

export const dynamic = "force-dynamic";

const digits = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

/**
 * Ops-only: the realtime voice agent asks, per call, how to answer the number
 * that was dialed. Returns the business's rendered instructions and its
 * validated transfer lines, and which voice to speak with (the standard voice,
 * or the business's own cloned voice on Receptionist Plus). Bearer ops auth +
 * X-Ops-Actor in production.
 */
export async function GET(request: NextRequest) {
  if (!authorizeOpsRequest(request)) return unauthorizedOpsResponse();
  const audit = logOpsAccess(request, "receptionist.agent_config");
  if (audit.missingActor) return missingOpsActorResponse();

  const number = request.nextUrl.searchParams.get("number")?.trim() ?? "";
  if (digits(number).length < 10) {
    return NextResponse.json(
      { error: "Query parameter 'number' (E.164) is required." },
      { status: 400 },
    );
  }

  // TradeCatch's own forwarding check on a line that goes straight to the agent.
  // The agent hangs up on "personal_end" without a word, a record or a report.
  if (
    await takeForwardingCheckCall(forwardingCheckDeps, {
      from: request.nextUrl.searchParams.get("from"),
      to: number,
    })
  ) {
    return NextResponse.json({
      ok: true,
      config: { callerPolicy: { kind: "personal_end", messages: [] } },
    });
  }

  const runtime = getReceptionistRuntime();
  await runtime.refresh(false);
  // Exact number match only: an unknown number must never be answered as some
  // other business.
  const findConfig = () =>
    runtime.configs.find(
      (c) => c.enabled && digits(c.phoneNumberE164) === digits(number),
    );
  let config = findConfig();
  // An instance that started while another request was loading the profiles skips
  // that load and holds an empty set (refresh() never awaits another request's
  // load). On 2026-12-18 15:11 a real line was then answered 404 and the call ran
  // on the agent's defaults. A miss is checked against its own fresh load first.
  if (!config) {
    await runtime.refresh(true);
    config = findConfig();
  }

  // The cloned voice (Receptionist Plus), or the standard voice whenever it is
  // not entitled, not activated, revoked, or anything at all goes wrong
  // (resolveAgentVoice never rejects). It depends only on which business owns
  // the number, so it is read while the line state is checked instead of
  // after: one database round trip less before the receptionist can speak.
  const voiceFor = (configId: string) =>
    resolveAgentVoice(configId, {
      getOrganization: (id) => getSaasStore().getOrganization(id),
      voices: getVoiceService(),
    });
  const early = config ? { id: config.id, voice: voiceFor(config.id) } : null;

  // The cached profile set can be ~30 s old on this instance. A business that
  // just switched its receptionist off must not have it answer another call,
  // so a tenant line is confirmed against the database on every call — and a
  // profile saved since the load is reloaded, so the owner's change is what
  // this call gets.
  let line = config
    ? await runtime.lineState(config)
    : { active: false, stale: false };
  if (config && line.active && line.stale) {
    await runtime.refresh(true);
    config = findConfig();
    line = config ? await runtime.lineState(config) : line;
  }
  const stillOn = config ? line.active : false;
  if (!config || !stillOn) {
    const off =
      (await runtime.describeInactiveLine(number)) ??
      // The line was loaded but its profile is gone or off: still not answered.
      (config
        ? {
            reason: "deactivated" as const,
            notice: inactiveLineNotice({
              businessName: config.businessName,
              languages: config.languages,
              defaultLanguage: config.defaultLanguage,
            }),
          }
        : null);
    if (off) {
      logReceptionistDiagnostic({
        event: "inactive_line_answered",
        code: off.reason,
        dialedNumber: number,
      });
      // 200, not 404: the line is known and the answer is "do not converse".
      // `config` is deliberately absent, so an agent that predates this field
      // keeps its old behaviour instead of failing on a half-built config.
      return NextResponse.json({
        ok: true,
        answering: false,
        reason: off.reason,
        callerPolicy: {
          kind: "receptionist_off",
          messages: off.notice.map((line) => ({
            lang: line.lang,
            text: line.text,
          })),
        },
      });
    }
  }
  if (!config) {
    return NextResponse.json(
      { error: "No active receptionist for that number." },
      { status: 404 },
    );
  }
  // A refresh above may have handed the number to another config: only the
  // voice read for this very config may be used.
  const voice =
    early?.id === config.id ? await early.voice : await voiceFor(config.id);
  // With `from` (the agent sends "anonymous" for a withheld caller ID), the
  // owner's personal-contacts policy is decided here. Only this call's
  // decision goes back; the list never leaves the server.
  const from = request.nextUrl.searchParams.get("from");
  const policy =
    from === null ? null : callerPolicyFor(config, from.slice(0, 32));
  const callerPolicy =
    !policy || policy.kind === "ai"
      ? undefined
      : {
          kind: policy.kind,
          messages:
            policy.kind === "personal_end"
              ? []
              : personalCallMessage(
                  config,
                  policy.kind === "unknown_message" ? "unknown" : "personal",
                ),
          ...(policy.kind === "personal_transfer"
            ? { transferE164: policy.transferE164 }
            : {}),
        };
  return NextResponse.json({
    ok: true,
    config: {
      ...buildAgentConfig(config, new Date(), voice),
      ...(callerPolicy ? { callerPolicy } : {}),
    },
  });
}
