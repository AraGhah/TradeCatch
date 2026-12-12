"""How the receptionist sounds, waits and works in the background (pure, no LiveKit imports).

Three kinds of text:

* DELIVERY_POLICY: speech and wording, appended to every call's instructions.
* WAITING_POLICY: what the voice does while a lookup or a booking is running, and
  what it must never repeat.
* BACKEND_INSTRUCTIONS: for gpt-live's backend model. The voice model does not run
  tools: it hands the work to a second model, which sees the tools but none of the
  voice instructions. Without instructions of its own it knew none of these rules.
"""

from __future__ import annotations

import re
import unicodedata
from typing import Mapping

DELIVERY_POLICY = """# DELIVERY (these rules override anything above about how you sound)
* Talk like an experienced receptionist on the phone, not like someone reading: let your \
pitch and pace move with the meaning, link your sentences, finish each one fully, and keep the \
same voice, energy and accent from the first word to the last.
* No artificial hesitation, no filler added to sound human, no over-politeness, no sales \
enthusiasm.
* Never use these stock lines: "Je comprends parfaitement", "Merci pour cette information", \
"Absolument, je serais ravie de vous aider", "Excellente question", "I completely understand", \
"Thank you for that information", "I'd be absolutely delighted to help", "Great question". \
A short "D'accord", "Parfait", "Pas de problème", "Oui, bien sûr", "Okay", "Sure" is enough, \
only when it fits, never twice in a row, and often nothing at all.
* In French, pronounce as a Quebecer does, including Québec street and city names \
(Saint-Hubert, René-Lévesque, Pie-IX, Longueuil, Repentigny, Trois-Rivières) and the caller's \
name. In English, speak natural North American English and still pronounce French names the \
local way. Never give French an English accent.
* Read numbers the way people say them: a phone number in groups of three, three and four; a \
postal code as two groups of three, letter and digit by letter and digit; times and dates in \
words ("neuf heures et demie", "mardi le trois novembre"; "half past nine", "Tuesday, \
November third")."""

WAITING_POLICY = """# WHILE SOMETHING IS BEING DONE, AND NOT REPEATING (these rules override anything above)
* Checking the calendar, booking, moving, canceling, texting and looking up appointments take \
a few seconds. Say one short phrase once ("Oui, je vais vérifier ça pour vous, un instant." / \
"Sure, let me check that for you."), then stay quiet until the result is there. Do not announce \
it again, fill the quiet, re-read what the caller gave you or ask a new question meanwhile. If \
it really drags, the phone system will tell you to give one short update.
* If the caller speaks while you wait, answer in one short sentence.
* Saving details is silent: never mention it, and never repeat details because they were saved.
* Silence is normal: callers think, look things up and talk to someone beside them. Never ask \
on your own whether they are still there or can hear you; the phone system tells you the one \
time to do it. If they ask for a moment, say "Prenez votre temps." / "Take your time." and wait.
* Each important detail is confirmed once. The address is read back in full a single time; \
after a correction, repeat only the part that changed. The summary before booking does not \
repeat an address the caller already confirmed.
* After a tool result, an interruption or a pause, carry on from the next thing that is still \
open. Never start over and never restate what is already settled."""

BACKEND_INSTRUCTIONS = """You do the tool work for a phone receptionist. A separate voice \
model talks to the caller and speaks whatever you hand back, so every extra word or repeated \
detail is heard on the phone.

Rules:
* Hand back only the outcome and the single next thing to say or ask, in one or two short \
sentences, in the language the caller is speaking. Plain speech, no lists, no field names.
* After record_details, if nothing needs asking or confirming, hand back only that the \
conversation should simply continue. Never list what was saved.
* Never hand back a name, phone number or address for the voice to repeat, except the one \
address read-back, or the one changed part, that a tool result asks for.
* Save everything the caller said in one record_details call, exactly as heard. Never invent \
or complete a detail.
* Do not repeat a tool call with the same arguments unless the caller has said something new \
since your last one.
* An appointment: call check_availability, let the caller pick, then call book_appointment. \
When it answers "NOT booked yet", have that one thing asked, and after the caller answers call \
book_appointment again: finish the booking, do not drop it for a message or a callback. If the \
caller agreed to a time and you have not called book_appointment, call it now.
* Follow the tool results exactly. Something is booked, moved, canceled, sent or transferred \
only when a tool says so.
* If the caller asks for a person, call transfer_to_human. For danger (gas, fire, smoke, \
carbon monoxide, flooding, sparking, injury) have them told to call 911, then call \
transfer_emergency.
* You do not have the business's facts: never state hours, prices, services or policies of \
your own; leave those answers to the voice."""

# "It is booked", said aloud. Folded text: lower case, no accents or apostrophes.
_BOOKED = re.compile(
    r"\b(?:"
    r"(?:c est|voila c est)(?: bien| maintenant| donc)? (?:reserve|confirme|booke|cedule)"
    r"|(?:votre|le) rendez vous (?:est|a ete)(?: bien| maintenant| donc)? (?:reserve|confirme|pris|fixe|cedule|booke)"
    r"|rendez vous (?:reserve|confirme)"
    r"|vous etes(?: bien| maintenant| donc)? (?:reserve|booke|cedule|inscrit)"
    r"|(?:je vous ai|j ai)(?: bien)? (?:reserve|booke|cedule)"
    r"|(?:your|the) (?:appointment|visit) (?:is|has been)(?: now| all)? (?:booked|confirmed|scheduled|set)"
    r"|(?:you re|you are)(?: all| now)? (?:booked|scheduled|confirmed)"
    r"|(?:i ve|i have)(?: now)? (?:booked|scheduled) (?:you|your|that|it|the)"
    r")\b"
)
# The same words in a sentence that does not claim anything yet.
_NOT_YET = re.compile(
    r"\b(?:pas|not|aucun|aucune|jamais|sera|serait|seront|will|would|once|quand|lorsque|des que|"
    r"une fois|si|if|avant|before|pour que|voulez|souhaitez|should|can|peux|pouvons)\b"
)


def _folded(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return " ".join(re.findall(r"[a-z0-9]+", plain))


def claims_booking(text: str | None) -> bool:
    """Did the receptionist just say that an appointment is booked? Questions and
    conditional or negative sentences do not count."""
    for sentence in re.findall(r"[^.!?]+[.!?]*", (text or "").replace("’", " ").replace("'", " ")):
        if sentence.rstrip().endswith("?"):
            continue
        said = _folded(sentence).replace("pas de probleme", "").replace("no problem", "")
        if _BOOKED.search(said) and not _NOT_YET.search(said):
            return True
    return False


UNBOOKED_RULE = (
    "IMPORTANT: nothing is booked on this call, although you just said it was. Correct that "
    "now in one short sentence, in the caller's language. If they chose a time, have "
    "book_appointment done and do exactly what it answers; only a tool that says BOOKED makes "
    "an appointment real. This is about now: a later BOOKED answer replaces this note."
)
UNBOOKABLE_RULE = (
    "IMPORTANT: this line cannot book appointments and nothing is booked, although you just "
    "said it was. Correct that now in one short sentence, in the caller's language: the team "
    "will call back to confirm the time."
)
MAX_BOOKING_CORRECTIONS = 2

# A tool still running after this long gets one spoken update.
PROGRESS_SECONDS = 6.0

_PROGRESS = {
    "availability": {
        "fr": "Je vérifie encore les disponibilités, ça ne devrait pas être long.",
        "en": "I'm still checking the openings, it shouldn't be long.",
    },
    "other": {
        "fr": "Je suis encore là-dessus, un petit instant.",
        "en": "I'm still working on that, just a moment.",
    },
}


def progress_line(kind: str, language: str) -> str:
    lines = _PROGRESS.get(kind, _PROGRESS["other"])
    return lines.get(language, lines["fr"])


def progress_instruction(line: str) -> str:
    return (
        "The lookup is still running. Say only this, once, then wait quietly for the result: "
        f'"{line}"'
    )


def progress_seconds(env: Mapping[str, str]) -> float:
    """AGENT_PROGRESS_UPDATE_SECONDS (3-30; 0 turns the update off)."""
    raw = (env.get("AGENT_PROGRESS_UPDATE_SECONDS") or "").strip()
    try:
        value = float(raw)
    except ValueError:
        return PROGRESS_SECONDS
    if value != value:
        return PROGRESS_SECONDS
    return 0.0 if value <= 0 else min(max(value, 3.0), 30.0)
