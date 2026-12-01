"""Voice-activity detection (Silero) settings for phone calls, read from the environment.

Pure: no LiveKit import, so it is tested with plain Python. `prewarm` in agent.py
passes `vad_load_options(os.environ)` to `silero.VAD.load(**options)`.

Nothing changes unless the operator sets a variable. The defaults were compared
with Handy (github.com/cjpais/Handy, MIT), a speech-to-text app whose VAD timing
was tuned on real dictation (src-tauri/src/audio_toolkit/vad/mod.rs, smoothed.rs):

  Handy                         LiveKit Silero default (kept)
  onset   60 ms of voice        min_speech_duration      0.05 s
  prefill 450 ms pre-roll       prefix_padding_duration  0.5 s
  hangover 450 ms               min_silence_duration     0.55 s
  threshold 0.3 (desktop mic)   activation_threshold     0.5

The timings already agree. Handy's lower threshold suits a quiet microphone; a
phone line carries hiss, echo and compression artifacts, and 0.3 would let them
start "speech" and interrupt the receptionist, the problem fixed on 2026-11-27.
So the line keeps 0.5. Handy's code is not used, only its measured values.

  AGENT_VAD_ACTIVATION_THRESHOLD    probability that starts speech (0.2-0.9)
  AGENT_VAD_MIN_SPEECH_SECONDS      voice needed before speech starts (0.02-0.5)
  AGENT_VAD_MIN_SILENCE_SECONDS     quiet that ends speech (0.2-2.0)
  AGENT_VAD_PREFIX_PADDING_SECONDS  audio kept from before the start (0.1-1.0)

Values are clamped: a typo must not make the line deaf (threshold 1) or hear
every breath as a caller (threshold 0).
"""

from __future__ import annotations

from typing import Mapping

# (environment variable, silero.VAD.load keyword, low, high)
_SETTINGS = (
    ("AGENT_VAD_ACTIVATION_THRESHOLD", "activation_threshold", 0.2, 0.9),
    ("AGENT_VAD_MIN_SPEECH_SECONDS", "min_speech_duration", 0.02, 0.5),
    ("AGENT_VAD_MIN_SILENCE_SECONDS", "min_silence_duration", 0.2, 2.0),
    ("AGENT_VAD_PREFIX_PADDING_SECONDS", "prefix_padding_duration", 0.1, 1.0),
)


def vad_load_options(env: Mapping[str, str]) -> dict[str, float]:
    """Keyword arguments for `silero.VAD.load`: only what the operator set, clamped."""
    options: dict[str, float] = {}
    for name, keyword, low, high in _SETTINGS:
        raw = (env.get(name) or "").strip()
        if not raw:
            continue
        try:
            value = float(raw)
        except ValueError:
            continue
        if value != value:  # NaN
            continue
        options[keyword] = min(max(value, low), high)
    return options


def describe(options: Mapping[str, float]) -> str:
    """One log line: which VAD values this worker runs with."""
    if not options:
        return "voice-activity detection: LiveKit Silero defaults"
    return "voice-activity detection: " + ", ".join(f"{k}={v:g}" for k, v in sorted(options.items()))
