"""Which language the call is in, decided from what the caller says (pure, no LiveKit imports).

There is no keypad menu. The call is answered in the line's start language (Canadian
French on a bilingual line), and a speech-to-text stream that listens to the caller
reports, per utterance, which language it heard. This module turns those reports
into one decision:

  * Until the caller has said one clear sentence, the call is in the start language
    only provisionally (`decided` is False): the voice model is told to answer the
    caller in whichever language they speak. A clear sentence in the start language
    confirms it. A substantial one in the other language moves the call there.
  * Each utterance carries two independent opinions: the recogniser's language tag,
    and the language of the words it wrote down (`text_language`, from frequent
    function words: "je", "vous", "the", "you"...). On a phone line the tag alone is
    unreliable on short speech; when the words disagree with the tag, the words win.
  * The first clear sentence may mislead ("Bonjour, ça va bien?" from an English
    caller), so it can be corrected, once: by ONE strong utterance in the other
    language (tag and words agree, 3+ words, confident) or two substantial ones in a row.
  * The language is then SETTLED: by a second clear sentence in it, by that correction,
    or by a request. A settled language lasts for the rest of the call. Nothing the
    caller merely says changes it, only their asking for the other one does.
  * If detection stops working, the call keeps the language it has and the voice model
    is told to follow the caller itself.

An explicit request ("in English, please", the set_language tool) always wins at once.

History: until 2026-12-17 one sentence in the other language moved the call at any
time. On a real French call the caller spelled their name; the letters were tagged
English, the call went to English and the caller had to ask for French back. Before
that, until 2026-12-16 the opening was bilingual and ended in English, the first
"clear" utterance (3 words) decided the call from the tag alone, and a decided call
needed two 4-word sentences in a row to switch. On a real call, the agent's own
"How can I help you?" came back from the caller's phone (echo, 5 words, tagged
English 0.83) and decided the call in English; the caller's French (3 words, 0.99)
was too short to count, and the voice model, told to speak English only, said it
could only help in English.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Mapping, Sequence

# An utterance is "clear" with at least this many words and, when the recogniser
# reports one, this much confidence. Shorter speech is too easy to mislabel.
MIN_WORDS = 3
MIN_CONFIDENCE = 0.6
# An utterance that counts towards moving the call to the other language.
SWITCH_MIN_WORDS = 4
SWITCH_MIN_CONFIDENCE = 0.75
# A strong utterance (tag and words agree) needs only this many words.
STRONG_MIN_WORDS = 3
# Weight needed to correct a first decision, before the language is settled: a strong
# utterance weighs 2, a substantial one 1.
SWITCH_WEIGHT = 2
# Utterances after the question ("Français ou anglais?") that may still fail to settle it.
ASK_PATIENCE = 2


def detection_enabled(env: Mapping[str, str]) -> bool:
    """AGENT_LANGUAGE_DETECTION=off is the kill switch: no listener, the model follows the caller alone."""
    return (env.get("AGENT_LANGUAGE_DETECTION") or "").strip().lower() not in (
        "0",
        "false",
        "no",
        "off",
    )


def base_language(code: str | None) -> str | None:
    """"fr-CA" -> "fr", "EN_us" -> "en"; None for nothing."""
    if not code:
        return None
    primary = code.replace("_", "-").split("-", 1)[0].strip().lower()
    return primary or None


@dataclass(frozen=True)
class Heard:
    """One finished utterance, as far as the language logic cares: no words are kept.

    `language` is the recogniser's tag; `text_language` the language of the words it
    wrote ("fr", "en" or None when they do not say); `started_at` when its first words
    came back (time.monotonic()), None when unknown.
    """

    language: str | None
    words: int
    confidence: float | None = None
    text_language: str | None = None
    started_at: float | None = None

    @property
    def clear(self) -> bool:
        return self.words >= MIN_WORDS and (
            self.confidence is None or self.confidence >= MIN_CONFIDENCE
        )

    @property
    def counts_for_switch(self) -> bool:
        """Substantial enough to count towards moving the call to its language."""
        return self.words >= SWITCH_MIN_WORDS and (
            self.confidence is None or self.confidence >= SWITCH_MIN_CONFIDENCE
        )


Action = Literal["set", "switch", "fallback"]


@dataclass(frozen=True)
class Verdict:
    """What the agent must do about the language, and why (the reason is logged)."""

    action: Action
    language: str | None
    reason: str
    # Utterances heard before this verdict, for measuring how quickly calls settle.
    heard: int


@dataclass(frozen=True)
class Evidence:
    """What one utterance says about the language: which one, and how strongly."""

    language: str | None
    clear: bool
    # 2: tag and words agree; 1: substantial; 0: too thin to move the call.
    weight: int


class CallLanguage:
    """The call's language: the start language until the caller's speech decides."""

    def __init__(
        self,
        languages: Sequence[str],
        start: str,
        *,
        detect: bool = True,
    ) -> None:
        self._languages = tuple(languages)
        self.start = start if start in self._languages or not self._languages else self._languages[0]
        self.language = self.start
        # A single-language line has nothing to decide.
        self.decided = len(self._languages) <= 1
        self._detect = detect and len(self._languages) > 1
        self.detection_failed = False
        self.asked = False
        # Settled: only an explicit request changes the language from here on.
        self.settled = self.decided
        self._heard = 0
        self._after_ask = 0
        self._streak_language: str | None = None
        self._streak = 0

    @property
    def languages(self) -> tuple[str, ...]:
        return self._languages

    @property
    def detecting(self) -> bool:
        return self._detect and not self.detection_failed

    @property
    def leaning(self) -> str | None:
        """The other language, while the caller is part-way to switching to it."""
        return self._streak_language

    def evidence(self, heard: Heard) -> Evidence:
        """The language this utterance is in, by the recogniser's tag and its words."""
        tag = base_language(heard.language)
        tag = tag if tag in self._languages else None
        text = heard.text_language if heard.text_language in self._languages else None
        if text is not None and tag == text:
            confident = heard.confidence is None or heard.confidence >= SWITCH_MIN_CONFIDENCE
            strong = heard.words >= STRONG_MIN_WORDS and confident
            return Evidence(text, heard.clear or strong, 2 if strong else int(heard.counts_for_switch))
        if text is not None:
            # The words disagree with the tag (or there is none): the words were heard,
            # the tag was guessed. The tag's confidence says nothing about the words.
            substantial = heard.words >= SWITCH_MIN_WORDS
            return Evidence(text, heard.words >= MIN_WORDS, int(substantial))
        return Evidence(tag, tag is not None and heard.clear, int(tag is not None and heard.counts_for_switch))

    def observe(self, heard: Heard) -> Verdict | None:
        """One utterance. A Verdict when the agent has something to do, else None."""
        if not self.detecting:
            return None
        self._heard += 1
        evidence = self.evidence(heard)
        if not self.decided:
            return self._undecided(evidence)
        return self._decided(evidence)

    # -- before the first decision --------------------------------------

    def _undecided(self, evidence: Evidence) -> Verdict | None:
        if self.asked:
            return self._after_question(evidence.language)
        language = evidence.language
        if language is None or not evidence.clear:
            # Unclear speech leaves the call in its start language, still provisional:
            # nobody is asked "French or English?", the voice model follows the caller.
            return None
        if language == self.start:
            return self._decide(language, "clear_speech")
        if evidence.weight >= 1:
            return self._decide(language, "clear_speech")
        return None  # a short sentence in the other language: not enough to leave French

    def _after_question(self, language: str | None) -> Verdict | None:
        # The caller was asked "French or English?": whichever language the answer
        # is spoken in, however short, settles it.
        if language is not None:
            self.settled = True
            return self._decide(language, "answered_question")
        self._after_ask += 1
        if self._after_ask >= ASK_PATIENCE:
            self.decided = True
            return Verdict("fallback", self.start, "no_answer", self._heard)
        return None

    def _decide(self, language: str, reason: str) -> Verdict:
        self.decided = True
        self.language = language
        return Verdict("set", language, reason, self._heard)

    # -- after a decision -----------------------------------------------

    def _decided(self, evidence: Evidence) -> Verdict | None:
        language = evidence.language
        if language is None or not evidence.clear:
            return None  # too little to count for or against the current language
        if language == self.language:
            self._streak_language, self._streak = None, 0
            self.settled = True  # a second clear sentence in the call's language
            return None
        if self.settled:
            return None
        if evidence.weight == 0:
            return None  # too thin to move a decided call, too clear to dismiss the streak
        if self._streak_language == language:
            self._streak += evidence.weight
        else:
            self._streak_language, self._streak = language, evidence.weight
        if self._streak >= SWITCH_WEIGHT:
            self.language = language
            self.settled = True
            self._streak_language, self._streak = None, 0
            return Verdict("switch", language, "sustained_speech", self._heard)
        return None

    # -- explicit requests and failure ----------------------------------

    def switch(self, language: str) -> bool:
        """The caller asked, out loud, for a language. True if the language changed."""
        if language not in self._languages:
            return False
        changed = language != self.language
        self.language = language
        self.decided = True
        self.settled = True
        self._streak_language, self._streak = None, 0
        return changed

    def follow(self, language: str) -> bool:
        """The caller is plainly speaking `language` (their words and the voice model's
        reply agree): make it the call's language, unless one is settled already."""
        if language not in self._languages or (self.settled and language != self.language):
            return False
        changed = language != self.language
        self.language = language
        self.decided = True
        self._streak_language, self._streak = None, 0
        return changed

    def note_asked(self) -> None:
        """"French or English?" was said aloud (by the model): the next words answer it."""
        if self._detect and not self.decided:
            self.asked = True

    def fail(self) -> Verdict | None:
        """Detection stopped working: keep the language, stop deciding. Once."""
        if self.detection_failed or not self._detect:
            return None
        self.detection_failed = True
        was_decided = self.decided
        self.decided = True
        return Verdict(
            "fallback",
            self.language,
            "detector_unavailable" if was_decided else "detector_unavailable_undecided",
            self._heard,
        )
