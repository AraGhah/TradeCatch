"""How long a caller waits for an answer, measured by ear: real audio in, first sound out.

A synthetic caller speaks phone-band audio, in real time, to the real ReceptionistAgent on
the real speech pipeline: Silero voice detection, LiveKit's turn detector, Deepgram, the
production model and prompt, and a voice. The wait runs from the caller's last voiced sample
to the first sample of the answer, which is what the caller hears less the phone network
(a few tenths of a second more on a real call).

Two things differ from production: the answer is spoken by the Cartesia stand-in voice, so
the ElevenLabs quota is not spent, and TradeCatch is a fake (nothing reaches production).

`PAUSE` lines hold a pause in mid-sentence: the bench reports whether the receptionist cut in.

Run from agents/receptionist (a few cents of inference):
  python live_eval/latency_bench.py config.json [fr|en ...]
  AGENT_TURN_PATIENCE=off python live_eval/latency_bench.py config.json     # the old waits
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import statistics
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
sys.stdout.reconfigure(encoding="utf-8")

import numpy as np  # noqa: E402

import run_live_eval as live  # noqa: E402  (credentials, fakes)

from livekit import rtc  # noqa: E402
from livekit.agents import AgentSession, inference  # noqa: E402
from livekit.agents.utils import http_context  # noqa: E402
from livekit.agents.voice import io  # noqa: E402
from livekit.plugins import silero  # noqa: E402

A = live.A
RATE = 16000
PAUSE = "|"
SCRIPT = {
    "fr": [
        "Bonjour, comment ça va?",
        "Mon robinet de cuisine coule depuis hier.",
        "Est-ce que vous travaillez la fin de semaine?",
        "Je m'appelle Marc Tremblay.",
        "Oui, c'est le bon numéro.",
        "C'est au douze trente, rue Saint-Denis,|à Montréal.",
        "Oui, c'est ça.",
    ],
    "en": [
        "Yeah. Hello. How are you?",
        "My kitchen tap has been leaking since yesterday.",
        "Do you work on weekends?",
        "My name is Mark Johnson.",
        "Yes, that number is fine.",
        "It's twelve thirty Main Street,|in Laval.",
        "Yes, that's right.",
    ],
}
PAUSE_SECONDS = 1.1
# A reply can come in two parts around a tool call: wait this long for the second.
SETTLE_SECONDS = 1.6
# Sound sooner than this after the last word answers something said before it.
OVERLAP_SECONDS = 0.5


class Line(io.AudioInput):
    """The caller's side of the line: silence, unless something is being said."""

    def __init__(self) -> None:
        super().__init__(label="caller")
        self.queue: list[np.ndarray] = []
        self.step = RATE // 50
        self.next_at = time.monotonic()
        self.last_voice_at = 0.0

    async def __anext__(self) -> rtc.AudioFrame:
        self.next_at += 0.02
        await asyncio.sleep(max(0.0, self.next_at - time.monotonic()))
        if self.queue:
            chunk = self.queue.pop(0)
            if np.abs(chunk).max() > 250:
                self.last_voice_at = time.monotonic()
        else:
            chunk = np.zeros(self.step, dtype=np.int16)
        return rtc.AudioFrame(chunk.tobytes(), RATE, 1, len(chunk))

    def say(self, pcm: np.ndarray) -> None:
        whole = len(pcm) // self.step * self.step
        self.queue.extend(np.split(pcm[:whole], whole // self.step))


class Ear(io.AudioOutput):
    """The caller's ear: notes when each answer starts. Playback is shortened."""

    def __init__(self) -> None:
        super().__init__(
            label="ear", capabilities=io.AudioOutputCapabilities(pause=False), sample_rate=24000
        )
        self.first_at: float | None = None
        self.finished_at = 0.0
        self.playing = False
        self.seconds = 0.0

    async def capture_frame(self, frame: rtc.AudioFrame) -> None:
        await super().capture_frame(frame)
        if not self.playing:
            self.playing, self.seconds = True, 0.0
            if self.first_at is None:
                self.first_at = time.monotonic()
            self.on_playback_started(created_at=time.time())
        self.seconds += frame.duration

    def flush(self) -> None:
        super().flush()
        if self.playing:
            asyncio.get_running_loop().call_later(0.3, self._done, False)

    def clear_buffer(self) -> None:
        if self.playing:
            self._done(True)

    def _done(self, interrupted: bool) -> None:
        if self.playing:
            self.playing = False
            self.finished_at = time.monotonic()
            self.on_playback_finished(playback_position=self.seconds, interrupted=interrupted)


async def spoken(text: str, language: str) -> np.ndarray:
    voice = inference.TTS("cartesia/sonic-3", language=language, sample_rate=RATE)
    parts = [np.frombuffer(ev.frame.data, dtype=np.int16) async for ev in voice.synthesize(text)]
    await voice.aclose()
    pcm = np.repeat(np.concatenate(parts)[::2], 2)  # the 8 kHz phone band
    loud = np.flatnonzero(np.abs(pcm) > 250)
    return pcm[max(0, loud[0] - 800) : loud[-1] + 1]


async def call(cfg: dict, language: str) -> list[dict]:
    lines = SCRIPT[language]
    audio = await asyncio.gather(
        *(asyncio.gather(*(spoken(part, language) for part in line.split(PAUSE))) for line in lines)
    )
    receptionist = A.ReceptionistAgent(
        cfg=cfg,
        call=live.CallRecord(call_id=f"bench-{language}", number="+14385597100", from_e164="+15145550142"),
        client=live.FakeTradeCatch(),
        sip_identity="sip_eval",
    )
    options = A.turn_handling_from_env(os.environ)
    session = AgentSession(
        stt=A._speech_to_text(A.cascade_settings(os.environ), None),
        llm=A._language_model(A.cascade_settings(os.environ).llm),
        tts=A._backup_voice("Lucie", language),
        vad=silero.VAD.load(),
        turn_handling={
            **A.cascade_turn_handling(options),
            "turn_detection": inference.TurnDetector(version="v1"),
        },
    )
    line, ear, rows = Line(), Ear(), []
    session.input.audio, session.output.audio = line, ear
    tools: list[str] = []
    session.on("function_tools_executed", lambda ev: tools.extend(c.name for c in ev.function_calls))
    eot: list[str] = []
    session.on("eot_prediction", lambda ev: eot.append(f"{ev.probability:.2f}<{ev.threshold:.2f}"
                                                       if ev.probability < ev.threshold else "done"))
    receptionist.attach(session, live.FakeJob())
    await session.start(receptionist)

    async def quiet(limit: float = 15.0) -> None:
        end = time.monotonic() + limit
        while time.monotonic() < end:
            if ear.first_at and not ear.playing and time.monotonic() - ear.finished_at > SETTLE_SECONDS:
                return
            await asyncio.sleep(0.05)

    await quiet()
    for text, parts in zip(lines, audio):
        ear.first_at = None
        tools.clear()
        eot.clear()
        cut_in = False
        for n, pcm in enumerate(parts):
            if n:
                await asyncio.sleep(PAUSE_SECONDS)
                cut_in = ear.first_at is not None
                ear.first_at = None
            line.say(pcm)
            while line.queue:
                await asyncio.sleep(0.01)
        stopped = line.last_voice_at
        end = time.monotonic() + 9
        while ear.first_at is None and time.monotonic() < end:
            await asyncio.sleep(0.01)
        rows.append({
            "language": language, "text": text, "tools": list(tools), "detector": list(eot),
            "wait": None if ear.first_at is None else round(ear.first_at - stopped, 2),
            "cut_in": cut_in,
        })
        await quiet(8)
    await session.aclose()
    return rows


async def main(argv: list[str]) -> None:
    logging.disable(logging.WARNING)
    cfg = json.loads(Path(argv[1]).read_text(encoding="utf-8"))
    A.get_job_context = lambda: live.FakeJob()
    async with http_context.open():
        done = await asyncio.gather(*(call(cfg, lang) for lang in (argv[2:] or ["fr", "en"])))
    rows = [row for one in done for row in one]
    for r in rows:
        print(
            f"{r['language']}  {'  -- ' if r['wait'] is None else format(r['wait'], '.2f') + 's'}"
            f"  {'CUT IN  ' if r['cut_in'] else ''}{r['text']}  {r['detector']} {r['tools'] or ''}"
        )
    waits = [r["wait"] for r in rows if r["wait"] is not None and r["wait"] >= OVERLAP_SECONDS]
    print(
        f"{len(waits)}/{len(rows)} timed: median {statistics.median(waits):.2f}s, "
        f"max {max(waits):.2f}s, {sum(w > 2 for w in waits)} over 2.0s, "
        f"{sum(r['cut_in'] for r in rows)} cut in"
    )


if __name__ == "__main__":
    asyncio.run(main(sys.argv))
