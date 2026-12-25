import { fetchWithoutRedirect, type FetchLike } from "@/lib/no-redirect-fetch";
import { describeStripeKey } from "@/product/saas/stripe-key";
import { resolveLlmConfig } from "@/product/receptionist/llm";
import type { Probe } from "./service";
import type { ServiceName } from "./types";

/**
 * Which way a provider check broke, by error kind only (never the message: a
 * driver or runtime message can quote a URL or a credential). On 2026-11-22 the
 * Twilio and Stripe alerts said only "failed or timed out", so nobody could tell
 * a 4-second timeout from a refused connection or a non-JSON reply.
 */
export function providerFailureDetail(error: unknown): string {
  const name =
    error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError")
    return "Provider check timed out after 4 s";
  if (name === "SyntaxError")
    return "Provider check failed (response was not JSON)";
  if (name === "RedirectRefusedError")
    return "Provider check failed (the provider answered with a redirect)";
  return `Provider check failed (${/^[A-Za-z]{1,40}$/.test(name) ? name : "error"})`;
}

/** Connectivity is not proof of a call, payment, inference or delivery. */
export async function providerProbes(
  env: Partial<NodeJS.ProcessEnv>,
  fetchImpl?: FetchLike,
): Promise<Probe[]> {
  async function check(
    service: ServiceName,
    url: string,
    headers: Record<string, string>,
    valid: (body: Record<string, unknown>) => boolean,
  ): Promise<Probe> {
    try {
      const response = await fetchWithoutRedirect(
        url,
        { headers, signal: AbortSignal.timeout(4000) },
        fetchImpl,
      );
      if (!response.ok) {
        await response.body?.cancel();
        return {
          service,
          status: "unavailable",
          state: "configured",
          detail: `Provider check returned HTTP ${response.status}`,
        };
      }
      const body = (await response.json()) as Record<string, unknown>;
      if (!valid(body))
        return {
          service,
          status: "degraded",
          state: "configured",
          detail: "Provider response did not establish an active connection",
        };
      return {
        service,
        status: "unknown",
        state: "connected",
        detail:
          "Authenticated read succeeded; real operation/delivery not verified",
      };
    } catch (error) {
      return {
        service,
        status: "unavailable",
        state: "configured",
        detail: providerFailureDetail(error),
      };
    }
  }
  const off = (service: ServiceName): Probe => ({
    service,
    status: "unknown",
    state: "unconfigured",
    detail: "Provider credentials not configured",
  });
  const probes: Probe[] = [];
  const sid = env.TWILIO_ACCOUNT_SID?.trim(),
    token = env.TWILIO_AUTH_TOKEN?.trim();
  if (sid && token && /^AC[a-f0-9]{32}$/i.test(sid)) {
    const voice = await check(
      "twilio_voice",
      `https://api.twilio.com/2010-04-01/Accounts/${sid}.json`,
      {
        authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      },
      (b) => b.sid === sid && b.status === "active",
    );
    probes.push(voice, { ...voice, service: "twilio_sms" });
  } else probes.push(off("twilio_voice"), off("twilio_sms"));
  const stripe = env.STRIPE_SECRET_KEY?.trim();
  const stripeKey = describeStripeKey(stripe);
  if (stripe && !stripeKey)
    // Never sent anywhere: whatever this is, it is not a Stripe server key.
    probes.push({
      service: "stripe",
      status: "unavailable",
      state: "configured",
      detail: "STRIPE_SECRET_KEY is not a Stripe secret or restricted key",
    });
  else if (!stripeKey?.livemode)
    probes.push({
      ...off("stripe"),
      detail:
        "Live Stripe key not configured; test mode does not verify production billing",
    });
  else if (stripeKey.kind === "restricted")
    // Stripe documents no permission for /v1/account, so a least-privilege key
    // reads a price instead: a permission billing needs anyway, no personal data.
    probes.push(
      await check(
        "stripe",
        "https://api.stripe.com/v1/prices?limit=1",
        { authorization: `Bearer ${stripe}` },
        (b) =>
          b.object === "list" &&
          Array.isArray(b.data) &&
          b.data.length > 0 &&
          b.data.every((price) => price?.livemode === true),
      ),
    );
  else
    probes.push(
      await check(
        "stripe",
        "https://api.stripe.com/v1/account",
        { authorization: `Bearer ${stripe}` },
        (b) =>
          b.object === "account" &&
          typeof b.id === "string" &&
          b.charges_enabled === true,
      ),
    );
  const provider = env.RECEPTIONIST_LLM_PROVIDER?.trim();
  if (provider === "rules" || provider === "none")
    probes.push({
      service: "ai_receptionist",
      status: "unknown",
      state: "configured",
      detail: "Rule-based mode; live voice flow not verified",
    });
  else {
    // Same provider/model decision the receptionist itself makes.
    const { config: llm } = resolveLlmConfig(env);
    if (llm?.provider === "anthropic") {
      probes.push(
        await check(
          "ai_receptionist",
          "https://api.anthropic.com/v1/models?limit=1",
          {
            "x-api-key": llm.apiKey,
            "anthropic-version": "2023-06-01",
          },
          (b) => Array.isArray(b.data) && b.data.length > 0,
        ),
      );
    } else if (llm?.provider === "openai" && llm.hosted && llm.apiKey) {
      // Reads the one model the receptionist will call, so a key that cannot
      // use it (or a mistyped RECEPTIONIST_LLM_MODEL) shows up here, not on a call.
      probes.push(
        await check(
          "ai_receptionist",
          `${llm.baseUrl}/models/${encodeURIComponent(llm.model)}`,
          { authorization: `Bearer ${llm.apiKey}` },
          (b) => b.id === llm.model,
        ),
      );
    } else
      probes.push({
        ...off("ai_receptionist"),
        state: env.RECEPTIONIST_LLM_BASE_URL ? "configured" : "unconfigured",
        detail:
          "No supported provider connection check; live voice flow not verified",
      });
  }
  return probes;
}
