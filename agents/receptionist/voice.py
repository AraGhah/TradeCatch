"""Which voice answers the call (pure: no LiveKit imports, so it is unit-tested anywhere).

TradeCatch tells the agent, per call, which voice to use (`cfg["voice"]`):

  {"mode": "standard"}                                   the default realtime voice
  {"mode": "custom", "provider": "elevenlabs",
   "voiceId": "...", "model": "eleven_flash_v2_5"}       the owner's cloned voice

The server only ever sends "custom" to a Receptionist Plus business whose owner
consented, verified and activated it. This module is the agent's own second
check: anything it does not recognise is the standard voice, because a problem
with a cloned voice must never stop a call being answered.

Environment (all optional except the key for custom voices):

  ELEVENLABS_API_KEY        needed to speak with a cloned voice; without it every
                            call uses the standard voice
  AGENT_CUSTOM_VOICE        "false" is a kill switch: standard voice for everyone
  AGENT_CUSTOM_VOICE_STT    speech-to-text for cloned-voice calls (default deepgram/nova-3)
  AGENT_CUSTOM_VOICE_LLM    language model for cloned-voice calls (default openai/gpt-6-luna)
  AGENT_FALLBACK_TTS        voice used mid-call if the cloned voice fails to
                            synthesize (default cartesia/sonic-3; "provider/model"
                            or "provider/model:voice")

Standard ElevenLabs voice (optional): every business without its own cloned voice
answers with one ElevenLabs voice, through the same speech-to-text -> LLM ->
ElevenLabs pipeline, instead of the realtime model's built-in voices. One voice
speaks both French and English, so the receptionist keeps one identity when the
caller presses 1.

  AGENT_STANDARD_VOICE      "elevenlabs" to turn it on (default: the realtime voice)
  AGENT_ELEVENLABS_VOICE_ID the ElevenLabs voice id, used for every receptionist name
  AGENT_ELEVENLABS_VOICE_ID_FEMALE / _MALE
                            optional: used instead when the receptionist's first name is a
                            clearly female / male one ("Sophie", "Marc"), so the voice
                            matches the name. Unset or invalid: AGENT_ELEVENLABS_VOICE_ID
  AGENT_VOICE_MATCH_NAME    "off" ignores the name: one voice for every receptionist
  AGENT_ELEVENLABS_MODEL    one of ALLOWED_MODELS (default STANDARD_MODEL, eleven_v4_turbo;
                            eleven_flash_v2_5 is the previous voice, one secret away)

Delivery, for every ElevenLabs voice (unset: ElevenLabs' own voice settings):

  AGENT_ELEVENLABS_SPEED       0.7 - 1.2
  AGENT_ELEVENLABS_STABILITY   0 - 1 (lower = more expressive, higher = steadier)
  AGENT_ELEVENLABS_SIMILARITY  0 - 1
  AGENT_ELEVENLABS_STYLE       0 - 1 (0 avoids exaggerated delivery)
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import quote
from typing import Any, Mapping

from persona import name_gender, receptionist_name

PROVIDER = "elevenlabs"
VOICE_ID_PATTERN = re.compile(r"^[A-Za-z0-9]{10,40}$")
ALLOWED_MODELS = (
    "eleven_multilingual_v2",
    "eleven_flash_v2_5",
    "eleven_turbo_v2_5",
    "eleven_v3_conversational",
    "eleven_v4_turbo",
)
DEFAULT_MODEL = "eleven_flash_v2_5"
# The standard voice's model when AGENT_ELEVENLABS_MODEL is unset. Measured 2026-12-18
# through the LiveKit plugin with Claudia, a French reply streamed in at LLM speed:
# eleven_v4_turbo gave first audio in ~250 ms (flash_v2_5: 325-433 ms), no playback
# underrun, and one continuous delivery, where flash_v2_5 renders each sentence on its
# own and leaves 300-500 ms of silence at every sentence break inside a reply. v4 goes
# through ElevenLabs' text-to-dialogue socket, which honours only `stability` among the
# delivery settings. A business's cloned voice keeps the model the server sends.
STANDARD_MODEL = "eleven_v4_turbo"
# What ElevenLabs streams back: 24 kHz raw PCM. A phone line carries less than that,
# so nothing audible is lost, and there is no MP3 to decode on the way.
VOICE_ENCODING = "pcm_24000"

DEFAULT_STT = "deepgram/nova-3"
# "multi" lets the speech-to-text follow a caller who switches between French and English.
STT_LANGUAGE = "multi"
DEFAULT_LLM = "openai/gpt-6-luna"
DEFAULT_FALLBACK_TTS = "cartesia/sonic-3"

# A LiveKit Inference descriptor: "provider/model" with an optional ":voice".
_DESCRIPTOR = re.compile(r"^[a-z0-9][a-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*(:[A-Za-z0-9._-]+)?$")


@dataclass(frozen=True)
class CustomVoice:
    voice_id: str
    model: str
    # "cloned" for a business's own voice, "standard" for AGENT_ELEVENLABS_VOICE_ID.
    source: str = "cloned"

    def __repr__(self) -> str:  # never put the voice id in a log line
        return f"CustomVoice(model={self.model!r}, source={self.source!r})"

    def describe(self) -> str:
        """For the per-call log. A cloned voice's id belongs to the owner and stays out."""
        if self.source == "standard":
            return f"ElevenLabs standard voice {self.voice_id} ({self.model})"
        return f"business's cloned ElevenLabs voice ({self.model})"


@dataclass(frozen=True)
class CascadeSettings:
    stt: str
    stt_language: str
    llm: str
    fallback_tts: str


def _flag_off(env: Mapping[str, str], name: str) -> bool:
    return (env.get(name) or "").strip().lower() in ("0", "false", "no", "off")


def _descriptor(env: Mapping[str, str], name: str, default: str) -> str:
    raw = (env.get(name) or "").strip()
    return raw if raw and _DESCRIPTOR.fullmatch(raw) else default


def parse_custom_voice(
    cfg: Mapping[str, Any] | None, env: Mapping[str, str]
) -> CustomVoice | None:
    """The cloned voice to use for this call, or None for the standard voice."""
    if not cfg or _flag_off(env, "AGENT_CUSTOM_VOICE"):
        return None
    if not (env.get("ELEVENLABS_API_KEY") or "").strip():
        return None
    voice = cfg.get("voice")
    if not isinstance(voice, Mapping) or voice.get("mode") != "custom":
        return None
    if voice.get("provider") != PROVIDER:
        return None
    voice_id = voice.get("voiceId")
    if not isinstance(voice_id, str) or not VOICE_ID_PATTERN.fullmatch(voice_id):
        return None
    model = voice.get("model", DEFAULT_MODEL)
    if model not in ALLOWED_MODELS:
        return None
    return CustomVoice(voice_id=voice_id, model=model)


def _standard_voice_id(env: Mapping[str, str], name: str | None) -> str:
    """AGENT_ELEVENLABS_VOICE_ID_FEMALE / _MALE for a name of that sex, else the common id.

    A gendered id that is unset or malformed falls back to AGENT_ELEVENLABS_VOICE_ID, so
    adding the new variables can never turn the standard voice off.
    """
    common = (env.get("AGENT_ELEVENLABS_VOICE_ID") or "").strip()
    if _flag_off(env, "AGENT_VOICE_MATCH_NAME"):
        return common
    gender = name_gender(name)
    if gender is None:
        return common
    own = (env.get(f"AGENT_ELEVENLABS_VOICE_ID_{gender.upper()}") or "").strip()
    return own if VOICE_ID_PATTERN.fullmatch(own) else common


def standard_voice(env: Mapping[str, str], name: str | None = None) -> CustomVoice | None:
    """The ElevenLabs voice every call uses when the operator turned it on, else None.

    `name` is the receptionist's name: it picks the female or male voice when the operator
    configured one for each.
    """
    if (env.get("AGENT_STANDARD_VOICE") or "").strip().lower() != PROVIDER:
        return None
    if _flag_off(env, "AGENT_CUSTOM_VOICE") or not (env.get("ELEVENLABS_API_KEY") or "").strip():
        return None
    voice_id = _standard_voice_id(env, name)
    if not VOICE_ID_PATTERN.fullmatch(voice_id):
        return None
    model = (env.get("AGENT_ELEVENLABS_MODEL") or "").strip() or STANDARD_MODEL
    if model not in ALLOWED_MODELS:
        model = STANDARD_MODEL
    return CustomVoice(voice_id=voice_id, model=model, source="standard")


def call_voice(cfg: Mapping[str, Any] | None, env: Mapping[str, str]) -> CustomVoice | None:
    """The ElevenLabs voice for this call: the business's own, else the standard one."""
    return parse_custom_voice(cfg, env) or standard_voice(env, receptionist_name(cfg))


def _unit(env: Mapping[str, str], name: str, low: float, high: float) -> float | None:
    try:
        value = float((env.get(name) or "").strip())
    except ValueError:
        return None
    return min(max(value, low), high)


def delivery_settings(env: Mapping[str, str]) -> dict[str, float] | None:
    """ElevenLabs VoiceSettings fields, or None to keep the voice's own settings.

    ElevenLabs needs stability and similarity together, so a missing one gets its
    documented default.
    """
    values = {
        "speed": _unit(env, "AGENT_ELEVENLABS_SPEED", 0.7, 1.2),
        "stability": _unit(env, "AGENT_ELEVENLABS_STABILITY", 0.0, 1.0),
        "similarity_boost": _unit(env, "AGENT_ELEVENLABS_SIMILARITY", 0.0, 1.0),
        "style": _unit(env, "AGENT_ELEVENLABS_STYLE", 0.0, 1.0),
    }
    chosen = {k: v for k, v in values.items() if v is not None}
    if not chosen:
        return None
    chosen.setdefault("stability", 0.5)
    chosen.setdefault("similarity_boost", 0.75)
    return chosen


# The backup voice (the realtime voice died, or a cloned voice failed to synthesize)
# had no voice set, so LiveKit Inference spoke with the model's default voice: a
# receptionist called Sophie could come back with another speaker's voice mid-call.
# It now has the persona's sex, like the realtime voice (tuning.persona_voice_settings).
# Both ids are Cartesia voices listed in LiveKit's Cartesia TTS page; sonic-3 speaks
# French and English, and the call's language is pinned once it is known. Which one
# sounds closest to Sophie is for a person to judge on a call: AGENT_FALLBACK_VOICE_FEMALE
# / _MALE override them, and a voice in AGENT_FALLBACK_TTS ("provider/model:voice") wins.
CARTESIA_VOICE_FEMALE = "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc"  # "Jacqueline"
CARTESIA_VOICE_MALE = "a167e0f3-df7e-4d52-a9c3-f949145efdab"  # "Blake"
_VOICE_PART = re.compile(r"^[A-Za-z0-9._-]{4,64}$")


def backup_tts(env: Mapping[str, str], name: str | None) -> str:
    """The backup voice descriptor, always with a voice: the persona's sex, female when
    the name says nothing (the realtime default, "marin", is female too)."""
    descriptor = _descriptor(env, "AGENT_FALLBACK_TTS", DEFAULT_FALLBACK_TTS)
    if ":" in descriptor:
        return descriptor  # the operator chose the voice
    gender = None if _flag_off(env, "AGENT_VOICE_MATCH_NAME") else name_gender(name)
    gender = gender or "female"
    own = (env.get(f"AGENT_FALLBACK_VOICE_{gender.upper()}") or "").strip()
    if _VOICE_PART.fullmatch(own):
        return f"{descriptor}:{own}"
    if descriptor.startswith("cartesia/"):
        default = CARTESIA_VOICE_MALE if gender == "male" else CARTESIA_VOICE_FEMALE
        return f"{descriptor}:{default}"
    return descriptor  # another provider: its voice ids are unknown here


def cascade_settings(env: Mapping[str, str]) -> CascadeSettings:
    return CascadeSettings(
        stt=_descriptor(env, "AGENT_CUSTOM_VOICE_STT", DEFAULT_STT),
        stt_language=STT_LANGUAGE,
        llm=_descriptor(env, "AGENT_CUSTOM_VOICE_LLM", DEFAULT_LLM),
        fallback_tts=_descriptor(env, "AGENT_FALLBACK_TTS", DEFAULT_FALLBACK_TTS),
    )


# Speech-to-text, cloned-voice pipeline. "multi" (code-switching) is needed only until
# the caller's language is known; a monolingual model hears Québec French addresses and
# numbers markedly better, so the language is pinned as soon as the call decides it.
STT_LANGUAGES = {"fr": "fr-CA", "en": "en"}
# Deepgram keyterm prompting, through LiveKit Inference. Measured 2026-12-01: the session
# opens with 55 of these terms (about 1.26 KB once URL-encoded) and is refused with 60
# (about 1.38 KB: "Provider deepgram error (status 400): websocket: bad handshake"), at
# connect time, when nothing can fall back. Stay well inside that.
MAX_KEYTERMS = 40
MAX_KEYTERM_QUERY_BYTES = 900


def stt_language(language: str) -> str:
    return STT_LANGUAGES.get(language, language)


def stt_extra(env: Mapping[str, str], terms: list[str]) -> dict:
    """extra_kwargs for the Deepgram speech-to-text: spoken numbers as digits (civic
    numbers, phone numbers, postal codes) and a bias toward the street and city names
    callers actually say. AGENT_STT_KEYTERMS=off drops the bias."""
    extra: dict = {"numerals": True}
    if _flag_off(env, "AGENT_STT_KEYTERMS"):
        return extra
    chosen: list[str] = []
    used = 0
    for term in terms:
        term = term.strip()
        if not term or term in chosen:
            continue
        # Each term travels as "&keyterm=<url-encoded term>" in the connection URL.
        size = len("&keyterm=") + len(quote(term, safe=""))
        if len(chosen) >= MAX_KEYTERMS or used + size > MAX_KEYTERM_QUERY_BYTES:
            break
        chosen.append(term)
        used += size
    if chosen:
        extra["keyterm"] = chosen
    return extra


def pin_stt_enabled(env: Mapping[str, str]) -> bool:
    """AGENT_STT_PIN_LANGUAGE=off keeps "multi" for the whole call."""
    return not _flag_off(env, "AGENT_STT_PIN_LANGUAGE")
