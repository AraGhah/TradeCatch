"""Turn-taking and voice settings read from the environment (pure, no LiveKit imports).

Nothing here changes LiveKit's own defaults unless the operator sets a variable,
except the phone-line interruption defaults of the ElevenLabs pipeline
(`cascade_turn_handling`), which keep line echo and noise from cutting the voice off.
Values are clamped to sane ranges: a typo must not make the line cut callers off
or wait half a minute before answering.

  AGENT_VOICE                       realtime voice name (default "marin")
  AGENT_REALTIME_MODEL              realtime model (default "openai/gpt-live-1.1")
  AGENT_ENDPOINTING_MODE            "fixed" or "dynamic"
  AGENT_MIN_ENDPOINTING_DELAY       seconds of quiet before the agent answers (0.1-3)
  AGENT_MAX_ENDPOINTING_DELAY       longest it waits for a caller still thinking (0.5-8)
  AGENT_INTERRUPTIONS               "true"/"false": may the caller cut the agent off
  AGENT_INTERRUPTION_MIN_DURATION   seconds of speech that count as an interruption (0.1-2)
  AGENT_INTERRUPTION_MIN_WORDS      words that count as an interruption (0-5)
  AGENT_PREEMPTIVE_GENERATION       "true"/"false": start replying before the turn ends
  AGENT_TURN_PATIENCE               "off": always wait the longest delay when in doubt (see
                                    turn_patience.py)
  AGENT_LLM_REASONING               the same model's reasoning effort: "none" (default where
                                    the model accepts it), "low"... or "default" for the
                                    provider's own
  AGENT_LLM_PRIORITY                "true": LiveKit Inference's priority class for the
                                    ElevenLabs pipeline's model. Measured 2026-12-28 on the
                                    production prompt: first token 0.63 s against 0.77 s
                                    (median of 30). LiveKit does not publish what it costs,
                                    so it is off by default.
  AGENT_HANG_UP_TAIL_SECONDS        line kept open after the goodbye has played (0-3,
                                    default 0.9) so its last words reach the phone
  AGENT_DELEGATION_REASONING        gpt-live backend reasoning effort before a tool call
                                    ("minimal", "low", "medium", "high"; default "low";
                                    "default" leaves it to the service)
  AGENT_DELEGATION_VERBOSITY        gpt-live backend text verbosity ("low", "medium", "high";
                                    default "low"; "default" leaves it to the service)
  AGENT_DELEGATION_INSTRUCTIONS     "off": give the gpt-live backend model no instructions
                                    of its own (see delivery.BACKEND_INSTRUCTIONS)

gpt-live (the standard voice) takes its own turns, so the endpointing, interruption
and preemptive settings above only shape the ElevenLabs pipeline (cloned or standard
ElevenLabs voice). Its replies are spoken by the voice model; every tool call (saving
details, checking the calendar, booking, transferring) first runs on a backend model,
which is what the two AGENT_DELEGATION_* settings speed up.
"""

from __future__ import annotations

from typing import Any, Mapping

from delivery import BACKEND_INSTRUCTIONS
from persona import name_gender

DEFAULT_VOICE = "marin"
# 1.1 keeps "a more consistent accent and voice across languages" than 1 (OpenAI), which is
# what a bilingual line needs, and costs the same through LiveKit Inference. To go back:
# AGENT_REALTIME_MODEL=openai/gpt-live-1.
DEFAULT_MODEL = "openai/gpt-live-1.1"


def _number(env: Mapping[str, str], name: str, low: float, high: float) -> float | None:
    raw = (env.get(name) or "").strip()
    if not raw:
        return None
    try:
        value = float(raw)
    except ValueError:
        return None
    return min(max(value, low), high)


def _flag(env: Mapping[str, str], name: str) -> bool | None:
    raw = (env.get(name) or "").strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return True
    if raw in ("0", "false", "no", "off"):
        return False
    return None


def voice_settings(env: Mapping[str, str]) -> tuple[str, str]:
    """(model, voice)."""
    return (
        (env.get("AGENT_REALTIME_MODEL") or "").strip() or DEFAULT_MODEL,
        (env.get("AGENT_VOICE") or "").strip() or DEFAULT_VOICE,
    )


# One realtime voice per sex, so a receptionist called Sophie never speaks with a man's
# voice (and a Marc never with a woman's). Which built-in voice sounds right is a matter of
# listening to a call; these are only the defaults, and AGENT_VOICE_FEMALE / AGENT_VOICE_MALE
# replace them without a code change.
DEFAULT_VOICE_FEMALE = "marin"
DEFAULT_VOICE_MALE = "cedar"


def persona_voice_settings(env: Mapping[str, str], name: str | None) -> tuple[str, str]:
    """(model, voice) for a receptionist with this name.

    A name with a clear sex gets the matching voice (AGENT_VOICE_FEMALE / AGENT_VOICE_MALE).
    Any other name keeps voice_settings(), i.e. AGENT_VOICE or the default.
    AGENT_VOICE_MATCH_NAME=off turns the matching off: AGENT_VOICE answers every call again.
    """
    model, voice = voice_settings(env)
    if _flag(env, "AGENT_VOICE_MATCH_NAME") is False:
        return model, voice
    gender = name_gender(name)
    if gender == "female":
        return model, (env.get("AGENT_VOICE_FEMALE") or "").strip() or DEFAULT_VOICE_FEMALE
    if gender == "male":
        return model, (env.get("AGENT_VOICE_MALE") or "").strip() or DEFAULT_VOICE_MALE
    return model, voice


REASONING_EFFORTS = ("minimal", "low", "medium", "high")
VERBOSITY_LEVELS = ("low", "medium", "high")
# The backend model behind every tool call only fills in a short form (save these details,
# look up these times, book this one); its thinking happens while the caller waits. "low"
# is accepted by every reasoning model, and answers as little as it can.
DEFAULT_DELEGATION_REASONING = "low"
DEFAULT_DELEGATION_VERBOSITY = "low"
# AGENT_DELEGATION_* set to this word sends nothing: the service's own default applies.
SERVICE_DEFAULT = "default"


def delegation_options(env: Mapping[str, str]) -> dict[str, Any]:
    """extra_kwargs for the gpt-live DuplexModel.

    Tool calls run on a backend model first, and its default reasoning effort is the
    longest pause in a call. So the quick settings are the default; a valid value in the
    environment replaces one, and "default" gives that one back to the service.
    """
    responses: dict[str, Any] = {}
    effort = (env.get("AGENT_DELEGATION_REASONING") or "").strip().lower()
    if effort not in REASONING_EFFORTS and effort != SERVICE_DEFAULT:
        effort = DEFAULT_DELEGATION_REASONING
    if effort != SERVICE_DEFAULT:
        responses["reasoning"] = {"effort": effort}
    verbosity = (env.get("AGENT_DELEGATION_VERBOSITY") or "").strip().lower()
    if verbosity not in VERBOSITY_LEVELS and verbosity != SERVICE_DEFAULT:
        verbosity = DEFAULT_DELEGATION_VERBOSITY
    if verbosity != SERVICE_DEFAULT:
        responses["text"] = {"verbosity": verbosity}
    # The backend model sees the tools but none of the voice instructions.
    # AGENT_DELEGATION_INSTRUCTIONS=off sends none, as before.
    if _flag(env, "AGENT_DELEGATION_INSTRUCTIONS") is not False:
        responses["instructions"] = BACKEND_INSTRUCTIONS
    return {"responses_options": responses} if responses else {}


# Models that accept reasoning effort "none" (the SDK's own table, _MIN_REASONING_EFFORT).
_CAN_SKIP_REASONING = ("openai/gpt-5.4", "openai/gpt-5.5", "openai/gpt-5.6-", "openai/gpt-6-")


def llm_reasoning(env: Mapping[str, str], model: str) -> str | None:
    """Reasoning effort for the ElevenLabs pipeline's model, or None to send nothing.

    Nothing was sent until 2026-12-28, so the provider's default applied. Live calls logged 0
    reasoning tokens, but the same request from a test bench came back with up to 313 of
    them and 2 to 3 s of silence before the first word. "none" makes the fast case certain;
    agent._ReceptionistLLM raises it by itself once the caller describes an emergency.
    """
    raw = (env.get("AGENT_LLM_REASONING") or "").strip().lower()
    if raw == SERVICE_DEFAULT:
        return None
    if raw in REASONING_EFFORTS or raw == "none":
        return raw
    return "none" if model.startswith(_CAN_SKIP_REASONING) else None


def llm_priority(env: Mapping[str, str]) -> bool:
    return _flag(env, "AGENT_LLM_PRIORITY") is True


def turn_handling_from_env(env: Mapping[str, str]) -> dict[str, Any]:
    """Options for AgentSession(turn_handling=...). Empty when nothing is set."""
    endpointing: dict[str, Any] = {}
    mode = (env.get("AGENT_ENDPOINTING_MODE") or "").strip().lower()
    if mode in ("fixed", "dynamic"):
        endpointing["mode"] = mode
    low = _number(env, "AGENT_MIN_ENDPOINTING_DELAY", 0.1, 3.0)
    high = _number(env, "AGENT_MAX_ENDPOINTING_DELAY", 0.5, 8.0)
    if low is not None:
        endpointing["min_delay"] = low
    if high is not None:
        endpointing["max_delay"] = high
    if low is not None and high is not None and high < low:
        endpointing["max_delay"] = low

    interruption: dict[str, Any] = {}
    allowed = _flag(env, "AGENT_INTERRUPTIONS")
    if allowed is not None:
        interruption["enabled"] = allowed
    duration = _number(env, "AGENT_INTERRUPTION_MIN_DURATION", 0.1, 2.0)
    if duration is not None:
        interruption["min_duration"] = duration
    words = _number(env, "AGENT_INTERRUPTION_MIN_WORDS", 0, 5)
    if words is not None:
        interruption["min_words"] = int(words)

    options: dict[str, Any] = {}
    if endpointing:
        options["endpointing"] = endpointing
    if interruption:
        options["interruption"] = interruption
    preemptive = _flag(env, "AGENT_PREEMPTIVE_GENERATION")
    if preemptive is not None:
        options["preemptive_generation"] = {"enabled": preemptive}
    return options


# On a phone line the receptionist hears a lot that is not the caller talking to her:
# her own voice coming back through the handset, a cough, a truck, a "mm-hm". With
# LiveKit's defaults half a second of any of that stops her mid-sentence, and when
# speech recognition turns the noise into a word the sentence is dropped for good.
# These defaults ask for two real words before she yields, and resume her sentence
# quickly when the "interruption" turns out to be nothing. A caller who actually
# speaks over her still stops her. Any AGENT_INTERRUPTION_* variable overrides them.
PHONE_LINE_INTERRUPTION: dict[str, Any] = {
    "min_duration": 0.6,
    "min_words": 2,
    "resume_false_interruption": True,
    "false_interruption_timeout": 1.5,
}


DEFAULT_HANG_UP_TAIL = 0.9


def hang_up_tail_seconds(env: Mapping[str, str]) -> float:
    """How long the line stays open after the last word has left the agent
    (AGENT_HANG_UP_TAIL_SECONDS, 0-3). The audio still has LiveKit, the SIP trunk and
    the carrier's buffers to cross; hanging up at once clips the end of the goodbye."""
    value = _number(env, "AGENT_HANG_UP_TAIL_SECONDS", 0.0, 3.0)
    return DEFAULT_HANG_UP_TAIL if value is None else value


def cascade_turn_handling(turn_handling: Mapping[str, Any] | None) -> dict[str, Any]:
    """Turn handling for the ElevenLabs pipeline: the operator's settings on top of the
    phone-line interruption defaults. Word counting needs speech-to-text, which only
    this pipeline has, so the realtime voice never gets these."""
    options = dict(turn_handling or {})
    interruption = dict(PHONE_LINE_INTERRUPTION)
    interruption.update(options.get("interruption") or {})
    if interruption.get("enabled") is False:
        # Interruptions switched off: nothing to gate.
        interruption = {"enabled": False}
    options["interruption"] = interruption
    return options
