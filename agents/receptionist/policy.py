"""Silence handling for the voice agent (pure, no LiveKit imports).

A quiet caller is usually thinking, looking for a postal code or talking to someone
in the room. So:

* one "are you still there?" per call, never one per pause;
* the wait before it depends on what the caller was just asked, and on whether they
  asked for a moment;
* after it, a reasonable wait, then a polite goodbye;
* once it has been used, later pauses are simply waited out, for longer, before the
  goodbye.

The first wait is the session's "away" timeout; `wait_seconds` says how long the
silence must last in total, and the agent waits the difference.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from typing import Mapping

# The shortest first wait. TradeCatch used to send 8 s, which asked "are you still
# there?" of callers who were only thinking (production call of 2026-12-05: three
# check-ins in six minutes, each followed by the caller carrying on within seconds).
DEFAULT_CHECK_IN_SECONDS = 15.0
# The caller was asked for something they may have to look up (a postal code, an
# e-mail, a date).
LOOKUP_SECONDS = 25.0
# The caller asked for a moment.
HOLD_SECONDS = 60.0
# Silence after the check-in before the goodbye.
AFTER_CHECK_IN_SECONDS = 25.0
# The check-in is used up and the caller is quiet again: how long before the goodbye.
FINAL_SECONDS = 60.0


def check_in_seconds(configured: float, env: Mapping[str, str]) -> float:
    """The first wait: AGENT_CHECK_IN_SECONDS (8-60) when set, else what TradeCatch
    sends, never shorter than DEFAULT_CHECK_IN_SECONDS."""
    raw = (env.get("AGENT_CHECK_IN_SECONDS") or "").strip()
    if raw:
        try:
            value = float(raw)
        except ValueError:
            value = float("nan")
        if value == value:  # not NaN
            return min(max(value, 8.0), 60.0)
    return max(configured, DEFAULT_CHECK_IN_SECONDS)


def _fold(text: str | None) -> str:
    folded = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return " ".join(re.findall(r"[a-z0-9]+", folded.replace("’", " ")))


# "Give me a moment", in the ways callers say it. Folded: no accents, no punctuation.
_HOLD = re.compile(
    r"\b(?:"
    r"(?:un|1) (?:petit )?(?:instant|moment|seconde|minute)|(?:une|1) (?:petite )?(?:seconde|minute)"
    r"|(?:deux|2) (?:petites )?(?:secondes|minutes)"
    r"|attendez|attends(?! depuis)|bougez pas|quittez pas"
    r"|laissez moi|laisse moi (?:voir|verifier|regarder|chercher|trouver|checker)"
    r"|je (?:vais )?(?:verifier|regarder|chercher|checker|aller voir|va voir|vais voir)"
    r"|je (?:verifie|regarde|cherche|check)\b"
    r"|donnez moi (?:un|une|deux|2|1)"
    r"|(?:one|1|a|just a|two|2) (?:sec|second|seconds|moment|minute|minutes)\b"
    r"|hold on|hang on|bear with me"
    r"|give me (?:a|one|two|2|1) "
    r"|let me (?:check|look|see|find|grab|get|pull)"
    r"|i(?:ll| will| m going to) (?:check|look|find|grab)"
    r"|wait\b"
    r")"
)
# A long sentence that merely contains such words ("I waited a minute then the pipe
# burst and now...") is not a request to wait.
_HOLD_MAX_WORDS = 16

_FILLERS = frozenset("m mm mmm mhm mmhm hm hmm euh heu uh um uhm ah eh".split())

_LOOKUP = re.compile(
    r"\b(?:code postal|postal code|zip|courriel|e ?mail|numero|number|adresse|address"
    r"|quel jour|quelle date|quand|which day|what day|what date|when)\b"
)


def asked_to_wait(text: str | None) -> bool:
    """The caller asked for a moment: nothing is wrong with the line."""
    folded = _fold(text)
    return bool(folded) and len(folded.split()) <= _HOLD_MAX_WORDS and bool(_HOLD.search(folded))


def only_filler(text: str | None) -> bool:
    """"Hmm...", "euh": the caller is thinking, not answering."""
    words = _fold(text).split()
    return bool(words) and all(w in _FILLERS for w in words)


def lookup_question(text: str | None) -> bool:
    """The receptionist asked for something the caller may need a while to find."""
    return "?" in (text or "") and bool(_LOOKUP.search(_fold(text)))


@dataclass
class SilencePolicy:
    max_check_ins: int = 1
    # Asked in the whole call: it never starts over.
    check_ins: int = 0
    # Asked, and the caller has not made a sound since.
    unanswered: bool = False
    # The caller asked for a moment and has not said anything else since.
    holding: bool = False

    def wait_seconds(self, base: float, last_question: str | None = None) -> float:
        """How long this silence must last before anything is said."""
        if self.unanswered:
            return max(base, AFTER_CHECK_IN_SECONDS)
        if self.holding:
            return max(base, HOLD_SECONDS)
        if self.check_ins >= self.max_check_ins:
            return max(base, FINAL_SECONDS)
        if lookup_question(last_question):
            return max(base, LOOKUP_SECONDS)
        return base

    def on_quiet(self) -> str:
        """The silence lasted long enough: "check_in" once per call, then "goodbye"."""
        if not self.unanswered and self.check_ins < self.max_check_ins:
            self.note_check_in()
            return "check_in"
        return "goodbye"

    def note_check_in(self, *, answered: bool = False) -> None:
        """A check-in was said (the system asked for it, or the model did it itself).
        `answered`: the caller had already spoken by the time it was heard."""
        self.check_ins = max(self.check_ins, 1)
        self.unanswered = not answered
        self.holding = False

    def on_activity(self) -> None:
        """The caller made a sound."""
        self.unanswered = False

    def on_caller_turn(self, text: str | None) -> None:
        """What the caller finished saying: did they ask for a moment?"""
        self.unanswered = False
        if only_filler(text):
            return  # "euh..." neither asks for a moment nor ends one
        self.holding = asked_to_wait(text)
