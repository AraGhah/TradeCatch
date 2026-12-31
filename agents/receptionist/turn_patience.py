"""How long to wait before answering, from what the caller just said (pure, no LiveKit imports).

LiveKit's turn detector listens to the caller's voice and says whether they sound finished.
When it says yes, the agent answers about 0.6 s after the last word. When it says no, the
session waits its whole `max_delay`: 2.5 s. On the live call of 2026-12-28 16:40 it said no
to "Yeah. Hello. How are you?", "Allô" and "Non, prends rendez-vous pour un spécialiste.",
all complete, and with a tool to run the caller waited 4.6 s for an answer.

The words settle most of those doubts, so `max_delay` is chosen for each utterance:

  finished    "Non, prends rendez-vous pour un spécialiste."   FINISHED_SECONDS
  dictating   an address, a number, a spelling under way       DICTATING_SECONDS
  unfinished  "My address is", "parce que", "euh"              UNFINISHED_SECONDS

A turn the detector hears as finished is still answered at `min_delay`, except while an
address or a number is being dictated: "C'est au 1230 rue Saint-Denis" sounds finished, and
the city comes a second later, on top of our answer. There the wait is DICTATING_PAUSE.
A caller who carries on during the wait is never cut off (the wait restarts),
and one who carries on just after it interrupts the reply, as before.

  AGENT_TURN_PATIENCE            "off": always wait the session's own max_delay
  AGENT_MAX_ENDPOINTING_DELAY    the longest wait (tuning.py); the shorter ones never exceed it
"""

from __future__ import annotations

import re
import unicodedata
from typing import Mapping

FINISHED_SECONDS = 1.0
DICTATING_SECONDS = 1.6
UNFINISHED_SECONDS = 2.5
DICTATING_PAUSE = 1.2

# A sentence does not end on one of these. Accents are kept: "la" leaves a sentence open,
# "là" closes many of them in Québec ("ça coule, là").
_OPEN_ENDS = frozenset(
    # French
    "et ou mais donc car puis pis de du des d le la les l un une au aux à chez pour avec sans "
    "sur dans par vers que qu qui dont quand si comme parce puisque mon ma mes ton ta tes votre "
    "vos notre nos leur leurs son sa ses ce cet cette je j tu il elle on nous vous ils elles c "
    "est suis sont était très "
    # English
    "and or but so because the an my your our their his her its to of for with from by at as "
    "is are was were am im i he she we they that's it's i'm if when where which who than "
    # Hesitation
    "euh heu hum hmm mmm um uh uhm er".split()
)
_WORDS = re.compile(r"[^\W_]+(?:['’][^\W_]+)*", re.UNICODE)

# The receptionist asked for something people say in pieces.
_ASKED_IN_PIECES = re.compile(
    r"\b(?:adresse|code postal|numero|telephone|cellulaire|courriel|epel\w*|rue|appartement|"
    r"address|postal code|zip|number|phone|email|e mail|spell\w*|street|apartment|unit)\b"
)
_POSTAL_CODE = re.compile(r"\b[a-z] ?\d ?[a-z] ?\d ?[a-z] ?\d$")
_SHORT_ANSWER = re.compile(
    r"^(?:(?:oui|ouais|non|yes|yeah|yep|no|nope|ok|okay|correct|exact|exactement|exactly|"
    r"parfait|perfect|merci|thanks|thank you|c est (?:ca|bon|correct|beau)|that s (?:it|right)|"
    r"d accord|right|please|s il vous plait) ?)+$"
)


def _plain(text: str) -> str:
    folded = unicodedata.normalize("NFKD", text.lower())
    kept = "".join(c for c in folded if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", kept))


def _still_dictating(plain: str, question: str) -> bool:
    if _SHORT_ANSWER.match(plain) or _POSTAL_CODE.search(plain):
        return False
    words = plain.split()
    tail = words[-1]
    if tail.isdigit() or len(tail) == 1:
        # Digits or spelled letters: finished only when a whole phone number was said.
        spoken = ""
        for word in reversed(words):
            if not word.isdigit():
                break
            spoken = word + spoken
        whole_number = len(spoken) == 10 or (len(spoken) == 11 and spoken.startswith("1"))
        return not whole_number
    return "?" in question and bool(_ASKED_IN_PIECES.search(_plain(question)))


def turn_state(text: str | None, question: str | None = None) -> str:
    """"finished", "dictating" or "unfinished", from the caller's last words and the
    receptionist's last line."""
    raw = (text or "").strip()
    words = _WORDS.findall(raw.lower().replace("’", "'"))
    if not words:
        return "unfinished"
    if raw.endswith(("...", "…", ",", "-")):
        return "unfinished"
    last = words[-1]
    # A lone word is an answer ("Vous?"), unless it is only a hesitation or a connector.
    if last in _OPEN_ENDS and not raw.endswith("?"):
        return "unfinished"
    return "dictating" if _still_dictating(_plain(raw), question or "") else "finished"


def wait_for(state: str, longest: float = UNFINISHED_SECONDS) -> float:
    """Seconds of quiet that end a doubtful turn, never more than `longest`."""
    chosen = {"finished": FINISHED_SECONDS, "dictating": DICTATING_SECONDS}.get(state)
    return longest if chosen is None else min(chosen, longest)


def least_wait_for(state: str, shortest: float, longest: float = UNFINISHED_SECONDS) -> float:
    """Seconds to wait even when the detector hears the caller as finished."""
    if state == "dictating":
        return max(shortest, min(DICTATING_PAUSE, longest))
    return shortest


def patience_enabled(env: Mapping[str, str]) -> bool:
    return (env.get("AGENT_TURN_PATIENCE") or "").strip().lower() not in ("0", "false", "no", "off")
