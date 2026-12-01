"""Speech-to-text bench: how well each recogniser setting hears what Québec callers say.

Caller lines are synthesised (LiveKit Inference TTS), squeezed through a phone line
(8 kHz band), optionally sped up and mixed with background noise, then streamed into
LiveKit Inference speech-to-text with each setting the receptionist can use. Each line
has the facts that matter (names, civic numbers, streets, units, postal codes, phone
numbers): a fact counts as heard only if the transcript has it.

Run from agents/receptionist (a few cents of inference on the LiveKit project):
  python live_eval/stt_bench.py [--quick]
Writes live_eval/stt_bench.json.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from run_live_eval import _credentials  # noqa: E402  (sets the LiveKit credentials)

_credentials()

import aiohttp  # noqa: E402
from livekit import rtc  # noqa: E402
from livekit.agents import inference  # noqa: E402
from livekit.agents import stt as lk_stt  # noqa: E402

from address import fold, keyterms, numbers_in, postal_symbols  # noqa: E402
from voice import stt_extra  # noqa: E402

RATE = 16000

# (language, text, facts). A fact is a word sequence, a number ("#3450"), a postal code
# ("@H3Z2P1") or a phone number ("%5145550142").
LINES = [
    ("fr", "Allô, oui, c'est Josée Lévesque-Bouchard, mon chauffe-eau fuit au sous-sol depuis à matin.",
     ["josee", "levesque", "bouchard", "chauffe eau", "sous sol"]),
    ("fr", "C'est au trois mille quatre cent cinquante, boulevard René-Lévesque Ouest, appartement douze, à Montréal.",
     ["#3450", "rene levesque", "ouest", "#12", "montreal"]),
    ("fr", "Le code postal, c'est H trois Z, deux P un.", ["@H3Z2P1"]),
    ("fr", "Mon nom c'est Marc-André Thibodeau, au quarante-deux cinquante, rue Saint-Hubert, à Longueuil.",
     ["marc andre", "thibodeau", "#4250", "saint hubert", "longueuil"]),
    ("fr", "Mon numéro, c'est le cinq un quatre, cinq cinq cinq, zéro un quatre deux.", ["%5145550142"]),
    ("fr", "Oui, c'est ça. Demain matin si c'est possible, sinon mardi matin.", ["oui", "demain matin", "mardi matin"]),
    ("fr", "Je reste au douze trente, rue de la Gauchetière, à Saint-Jean-sur-Richelieu.",
     ["#1230", "gauchetiere", "saint jean sur richelieu"]),
    ("en", "Hi, this is Karen Smith, I'm at eighty-eight Westminster Avenue North, in Montreal West.",
     ["karen smith", "#88", "westminster", "north", "montreal west"]),
    ("en", "The postal code is H four X, one Z eight.", ["@H4X1Z8"]),
    ("en", "I'm at fifty-five twenty Saint-Laurent Boulevard, unit seven, in Montreal.",
     ["#5520", "saint laurent", "#7", "montreal"]),
]

TERMS = keyterms()
TUNED = stt_extra({}, TERMS)  # what the receptionist sends: numerals and key terms
SETTINGS = {
    "fr": {
        "multi (before the language is known)": ("multi", {}),
        "multi + key terms": ("multi", TUNED),
        "multi + fr/en hint": ("multi", {"language_hint": ["fr", "en"]}),
        "fr-CA": ("fr-CA", {}),
        "fr-CA + key terms": ("fr-CA", TUNED),
    },
    "en": {
        "multi (before the language is known)": ("multi", {}),
        "multi + key terms": ("multi", TUNED),
        "en": ("en", {}),
        "en + key terms": ("en", TUNED),
        "fr-CA + key terms (English caller on a French line)": ("fr-CA", TUNED),
    },
}
CONDITIONS = {
    "phone, normal pace": {"speed": "normal", "snr_db": None},
    "phone, fast + street noise": {"speed": "fast", "snr_db": 12.0},
}


def heard_fact(fact: str, transcript: str) -> bool:
    if fact.startswith("#"):
        return fact[1:] in numbers_in(transcript) or fact[1:] in re.sub(r"\D", "", transcript)
    if fact.startswith("@"):
        return fact[1:] in postal_symbols(transcript)
    if fact.startswith("%"):
        return fact[1:] in re.sub(r"\D", "", transcript)
    return f" {fact} " in f" {fold(transcript)} "


async def synth(http, text: str, language: str, speed: str) -> np.ndarray:
    tts = inference.TTS(
        "cartesia/sonic-3", language=language, sample_rate=RATE, http_session=http,
        extra_kwargs={"speed": speed},
    )
    chunks = []
    async for ev in tts.synthesize(text):
        chunks.append(np.frombuffer(ev.frame.data, dtype=np.int16))
    await tts.aclose()
    return np.concatenate(chunks).astype(np.float32)


def phone_line(audio: np.ndarray, snr_db: float | None, seed: int) -> np.ndarray:
    """An 8 kHz phone band (down and back up), then noise at the given SNR."""
    narrow = audio[::2]  # 16 kHz -> 8 kHz (the TTS is band-limited enough)
    out = np.repeat(narrow, 2)[: len(audio)]
    if snr_db is not None:
        rng = np.random.default_rng(seed)
        power = np.mean(out**2) + 1e-9
        noise = rng.normal(0, 1, len(out)).astype(np.float32)
        # Brown-ish noise (traffic, a fan): low frequencies dominate.
        noise = np.cumsum(noise)
        noise -= np.convolve(noise, np.ones(400) / 400, mode="same")
        noise *= np.sqrt(power / (10 ** (snr_db / 10)) / (np.mean(noise**2) + 1e-9))
        out = out + noise
    return np.clip(out, -32768, 32767).astype(np.int16)


async def transcribe(http, audio: np.ndarray, language: str, extra: dict) -> str:
    stt = inference.STT("deepgram/nova-3", language=language, extra_kwargs=extra, http_session=http)
    stream = stt.stream()
    finals: list[str] = []
    errors: list[str] = []
    stt.on("error", lambda e: errors.append(str(getattr(e, "error", e))[:120]))
    step = RATE // 50  # 20 ms
    silence = np.zeros(RATE * 2, dtype=np.int16)
    pcm = np.concatenate([audio, silence])

    async def feed():
        try:
            for i in range(0, len(pcm), step):
                chunk = pcm[i : i + step]
                stream.push_frame(rtc.AudioFrame(chunk.tobytes(), RATE, 1, len(chunk)))
                await asyncio.sleep(0.01)  # about twice real time
            stream.end_input()
        except RuntimeError:
            pass

    async def read():
        try:
            async for ev in stream:
                if ev.type == lk_stt.SpeechEventType.FINAL_TRANSCRIPT and ev.alternatives:
                    finals.append(ev.alternatives[0].text)
        except Exception as err:
            errors.append(repr(err)[:120])

    try:
        await asyncio.wait_for(asyncio.gather(feed(), read()), timeout=40)
    except asyncio.TimeoutError:
        errors.append("timeout")
    await stream.aclose()
    if errors and not finals:
        return "<ERROR " + errors[0] + ">"
    return " ".join(t for t in finals if t)


async def main(quick: bool) -> None:
    results = []
    async with aiohttp.ClientSession() as http:
        lines = LINES[:3] + LINES[7:8] if quick else LINES
        only = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--lang=")), None)
        if only:
            lines = [line for line in lines if line[0] == only]
        for cond_name, cond in CONDITIONS.items():
            for n, (lang, text, facts) in enumerate(lines):
                audio = phone_line(await synth(http, text, lang, cond["speed"]), cond["snr_db"], n)
                for setting, (stt_lang, extra) in SETTINGS[lang].items():
                    started = time.monotonic()
                    said = await transcribe(http, audio, stt_lang, extra)
                    got = [f for f in facts if heard_fact(f, said)]
                    results.append({
                        "condition": cond_name, "language": lang, "setting": setting, "text": text,
                        "transcript": said, "facts": len(facts), "heard": len(got),
                        "missed": [f for f in facts if f not in got], "seconds": round(time.monotonic() - started, 1),
                    })
                    print(f"[{cond_name}] {setting:38s} {len(got)}/{len(facts)}  {said[:110]}", flush=True)
    (HERE / "stt_bench.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\nSUMMARY (facts heard / facts said)")
    for cond_name in CONDITIONS:
        for lang in ("fr", "en"):
            for setting in SETTINGS[lang]:
                rows = [r for r in results if r["condition"] == cond_name and r["language"] == lang and r["setting"] == setting]
                if rows:
                    h, f = sum(r["heard"] for r in rows), sum(r["facts"] for r in rows)
                    print(f"  {cond_name:28s} {lang}  {setting:38s} {h:3d}/{f:<3d} {100 * h / f:5.1f}%")


if __name__ == "__main__":
    asyncio.run(main("--quick" in sys.argv))
