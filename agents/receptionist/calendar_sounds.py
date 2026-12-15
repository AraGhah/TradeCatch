"""Quiet mouse clicks while the receptionist looks in the calendar.

A human receptionist checking a calendar makes a few soft clicks; silence on a phone
line sounds like a dropped call. These clicks play only while a real calendar request
is running (check_availability, book_appointment) and stop the moment it finishes,
fails or is cancelled (the caller interrupted).

How it is heard: LiveKit's BackgroundAudioPlayer publishes them on their OWN audio
track, mixed into the phone line next to the voice. The agent only ever listens to the
caller's track, so the clicks never reach speech-to-text or the voice model, and
nothing waits on them: starting and stopping are instant, no tool is delayed.

The clicks are synthesised here (a short filtered transient for the press, a softer one
for the release), so there is no audio file to ship or decode. The pure part (no
LiveKit imports) is unit-tested; `CalendarSounds` wraps the player.

  AGENT_CALENDAR_SOUNDS   "off" turns the clicks off (default: on)
  AGENT_CALENDAR_VOLUME   0.05-1.0, default 0.35 (subtle on a phone line)
"""

from __future__ import annotations

import array
import contextlib
import logging
import math
import random
from typing import Any, AsyncIterator, Iterator, Mapping

logger = logging.getLogger("calendar-sounds")

SAMPLE_RATE = 48_000  # BackgroundAudioPlayer mixes at 48 kHz mono
FRAME_MS = 20
DEFAULT_VOLUME = 0.35
# Peak of one click before the player's volume, out of 1.0: a click, not a bang.
CLICK_PEAK = 0.5
# Pause before the first click, and between clicks (seconds): someone browsing a calendar.
FIRST_CLICK_AFTER = (0.12, 0.3)
CLICK_GAP = (0.35, 1.3)
DOUBLE_CLICK_CHANCE = 0.15
DOUBLE_CLICK_GAP = (0.09, 0.14)
# Press then release of the same button.
RELEASE_AFTER = (0.06, 0.11)

# The kinds of tool wait (agent._working) that are a calendar lookup.
CALENDAR_KINDS = frozenset({"availability", "booking"})


def enabled(env: Mapping[str, str]) -> bool:
    return (env.get("AGENT_CALENDAR_SOUNDS") or "").strip().lower() not in ("0", "false", "no", "off")


def volume(env: Mapping[str, str]) -> float:
    try:
        value = float(env.get("AGENT_CALENDAR_VOLUME", ""))
    except ValueError:
        return DEFAULT_VOLUME
    return value if 0.05 <= value <= 1.0 else DEFAULT_VOLUME


def click(rng: random.Random, sample_rate: int = SAMPLE_RATE, *, release: bool = False) -> list[float]:
    """One mouse-button transient, floats in [-1, 1]: a few milliseconds of bright noise
    with a fast decay over a small plastic resonance. The release is shorter and softer."""
    length = int(sample_rate * (0.006 if release else 0.009))
    tau = sample_rate * (0.0006 if release else 0.0009)
    freq = rng.uniform(2600, 3400) if release else rng.uniform(1900, 2500)
    gain = CLICK_PEAK * (0.55 if release else 1.0) * rng.uniform(0.85, 1.0)
    out: list[float] = []
    previous = 0.0
    for n in range(length):
        envelope = math.exp(-n / tau)
        noise = rng.uniform(-1.0, 1.0)
        bright = noise - previous  # first difference: a crisp, high click, no low thud
        previous = noise
        tone = math.sin(2 * math.pi * freq * n / sample_rate)
        out.append(gain * envelope * (0.6 * bright / 2 + 0.4 * tone))
    return out


def click_events(rng: random.Random) -> Iterator[tuple[float, bool]]:
    """(seconds after the previous event, is_release) forever: press, release, pause..."""
    wait = rng.uniform(*FIRST_CLICK_AFTER)
    while True:
        presses = 2 if rng.random() < DOUBLE_CLICK_CHANCE else 1
        for i in range(presses):
            yield wait, False
            yield rng.uniform(*RELEASE_AFTER), True
            wait = rng.uniform(*DOUBLE_CLICK_GAP) if i + 1 < presses else rng.uniform(*CLICK_GAP)


def click_chunks(
    rng: random.Random | None = None,
    sample_rate: int = SAMPLE_RATE,
    frame_ms: int = FRAME_MS,
) -> Iterator[bytes]:
    """Endless 16-bit mono PCM, `frame_ms` per chunk: silence with clicks in it."""
    rng = rng or random.Random()
    frame = sample_rate * frame_ms // 1000
    pending: list[float] = []  # samples already due, starting at the next frame
    events = click_events(rng)
    gap, release = next(events)
    until_next = int(gap * sample_rate)  # samples before the next event starts
    while True:
        buffer = [0.0] * frame
        for i in range(min(len(pending), frame)):
            buffer[i] += pending[i]
        pending = pending[frame:]
        position = until_next
        while position < frame:
            sound = click(rng, sample_rate, release=release)
            head = sound[: frame - position]
            for i, value in enumerate(head):
                buffer[position + i] += value
            tail = sound[len(head):]
            for i, value in enumerate(tail):
                if i < len(pending):
                    pending[i] += value
                else:
                    pending.append(value)
            gap, release = next(events)
            position += int(gap * sample_rate)
        until_next = position - frame
        yield array.array(
            "h", (max(-32767, min(32767, int(v * 32767))) for v in buffer)
        ).tobytes()


async def click_frames(rng: random.Random | None = None) -> AsyncIterator[Any]:
    """The same clicks as LiveKit audio frames, for BackgroundAudioPlayer.play()."""
    from livekit import rtc

    samples = SAMPLE_RATE * FRAME_MS // 1000
    for chunk in click_chunks(rng):
        yield rtc.AudioFrame(
            data=chunk, sample_rate=SAMPLE_RATE, num_channels=1, samples_per_channel=samples
        )


class CalendarSounds:
    """Starts and stops the clicks. Every failure is logged and swallowed: a sound must
    never break or slow down a calendar lookup."""

    def __init__(self, player: Any, *, volume: float = DEFAULT_VOLUME) -> None:
        self._player = player
        self._volume = volume
        self._handle: Any = None
        self._users = 0
        # Set once the player's track is published; before that a lookup stays silent.
        self._started = False

    @classmethod
    def create(cls, env: Mapping[str, str]) -> "CalendarSounds | None":
        if not enabled(env):
            return None
        try:
            from livekit.agents import BackgroundAudioPlayer

            return cls(BackgroundAudioPlayer(), volume=volume(env))
        except Exception:
            logger.warning("calendar sounds unavailable", exc_info=True)
            return None

    async def start(self, room: Any) -> bool:
        if self._player is None:
            return False
        try:
            await self._player.start(room=room)
            self._started = True
            return True
        except Exception:
            logger.warning("calendar sounds could not start; lookups stay silent", exc_info=True)
            self._player = None
            return False

    def begin(self) -> None:
        """A calendar request started. Nested or overlapping requests share one sound."""
        self._users += 1
        if self._users > 1 or self._player is None or not self._started:
            return
        try:
            from livekit.agents import AudioConfig

            self._handle = self._player.play(AudioConfig(click_frames(), volume=self._volume))
        except Exception:
            logger.warning("calendar sounds could not play", exc_info=True)
            self._handle = None

    def end(self) -> None:
        """The request finished, failed or was cancelled: silence at once."""
        self._users = max(0, self._users - 1)
        if self._users > 0:
            return
        handle, self._handle = self._handle, None
        if handle is not None:
            with contextlib.suppress(Exception):
                handle.stop()

    @property
    def playing(self) -> bool:
        return self._handle is not None

    async def aclose(self) -> None:
        self._users = 0
        self.end()
        self._started = False
        if self._player is not None:
            with contextlib.suppress(Exception):
                await self._player.aclose()
