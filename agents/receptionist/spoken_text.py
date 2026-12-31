"""What the speech-to-text pipeline is about to say, cleaned on the way to the voice (pure).

Seen on a spoken test call (lk agent debugger --audio, openai/gpt-6-luna, 2026-12-01): one
reply came back from the language model with its whole text twice, glued together
("... Lequel vous conviendrait?Pour mardi 3 novembre, ... Lequel vous conviendrait?"), and
the caller heard the time offer twice. A sentence repeated word for word within one
reply is never wanted on a phone call, so it is dropped before it reaches the voice. The
same goes for a reply in two parts around a tool call: the question asked before the save
is not asked again after it.

The first sentence streams straight through (the caller hears it as soon as it is
generated); later sentences are released whole, which costs nothing audible because the
voice is still speaking the earlier ones.
"""

from __future__ import annotations

import re
import unicodedata
from typing import AsyncIterable, AsyncIterator, Iterable

# A sentence ends at . ! ? or … (with any closing quote), followed by a space, or glued
# straight to the next sentence's capital letter. The end of the stream is checked last.
_END = re.compile(r"[.!?…]+[\"»”’)]*(?:\s+|(?=[A-ZÀ-ÖØ-Þ]))")
# Shorter sentences ("Oui.", "M.") may legitimately come twice; never drop those.
MIN_REPEAT_CHARS = 12


def _key(sentence: str) -> str:
    text = unicodedata.normalize("NFKD", sentence.lower())
    return "".join(c for c in text if c.isalnum())


class RepeatFilter:
    """Feed it the reply's text chunk by chunk; it returns what to send on."""

    def __init__(self, already: Iterable[str] = ()) -> None:
        """`already`: what was said since the caller last spoke."""
        self._before = {
            key
            for text in already
            for sentence in _END.sub(lambda m: m.group() + "\0", text).split("\0")
            if len(key := _key(sentence)) >= MIN_REPEAT_CHARS
        }
        self._buffer = ""
        self._first = True
        self._streamed = 0  # characters of the first sentence already sent on
        self._seen: set[str] = set(self._before)
        self.dropped = 0

    def _keep(self, sentence: str) -> bool:
        key = _key(sentence)
        if len(key) >= MIN_REPEAT_CHARS and key in self._seen:
            self.dropped += 1
            return False
        self._seen.add(key)
        return True

    def _may_repeat(self, start: str) -> bool:
        """The sentence so far could still turn out to be one already said."""
        key = _key(start)
        return any(said.startswith(key) for said in self._before)

    def feed(self, chunk: str) -> str:
        self._buffer += chunk
        out = []
        while True:
            end = _END.search(self._buffer)
            if end is None:
                break
            sentence, self._buffer = self._buffer[: end.end()], self._buffer[end.end():]
            if self._first:
                if self._keep(sentence) or self._streamed:
                    out.append(sentence[self._streamed:])
                self._streamed = 0
                self._first = False
            elif self._keep(sentence):
                out.append(sentence)
        if self._first and len(self._buffer) > self._streamed and not self._may_repeat(self._buffer):
            out.append(self._buffer[self._streamed:])
            self._streamed = len(self._buffer)
        return "".join(out)

    def flush(self) -> str:
        rest, self._buffer = self._buffer, ""
        if self._first and (self._streamed or not self._may_repeat(rest)):
            return rest[self._streamed:]
        if not rest.strip():
            return rest
        return rest if self._keep(rest) else ""


async def without_repeats(
    text: AsyncIterable[str], on_drop=None, already: Iterable[str] = ()
) -> AsyncIterator[str]:
    """The reply's text with word-for-word repeated sentences left out.

    A timed chunk (a str subclass carrying the voice's word timings) means the text was
    already spoken: it is passed through untouched from then on."""
    repeats = RepeatFilter(already)
    timed = False
    async for chunk in text:
        if timed or type(chunk) is not str:
            pending = "" if timed else repeats.flush()
            timed = True
            if pending:
                yield pending
            yield chunk
            continue
        out = repeats.feed(chunk)
        if out:
            yield out
    if not timed:
        rest = repeats.flush()
        if rest:
            yield rest
    if repeats.dropped and on_drop is not None:
        on_drop(repeats.dropped)
