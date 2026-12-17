"""How urgent the caller says their request is (pure, no LiveKit imports).

Three levels, kept apart on purpose:

  emergency   someone or the home is in danger now: gas smell, fire or smoke, a CO
              alarm, water pouring in, sparks. (The receptionist gives the 911 advice.)
  urgent      the caller needs someone soon but nobody is in danger, said directly or
              not: "it's sort of urgent", "I need someone as soon as possible",
              "c'est quand même urgent", "j'aurais besoin de quelqu'un rapidement".
  not_urgent  the caller said it can wait: "no rush", "pas pressé".

Until the caller says something about it the level is unknown (None): it is never
guessed. Once set, the level is kept for the whole call and only an explicit later
statement changes it ("finalement, ce n'est pas urgent"); an emergency is never
lowered. The caller's own words that set it are kept as the reason, so the owner's
recap can say WHY it is urgent.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

EMERGENCY = "emergency"
URGENT = "urgent"
NOT_URGENT = "not_urgent"
_RANK = {None: 0, NOT_URGENT: 1, URGENT: 2, EMERGENCY: 3}


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = text.replace("’", "'").replace("-", " ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' ]", " ", text)).strip()


def _any(patterns: list[str]) -> re.Pattern[str]:
    return re.compile(r"\b(?:" + "|".join(patterns) + r")\b")


# Danger right now. Kept narrow: "my fireplace needs cleaning" is not a fire.
_EMERGENCY = _any(
    [
        r"(?:smell|smells|smelling|odou?r) (?:of |like )?gas",
        r"gas (?:smell|leak|leaking|odou?r)",
        r"(?:odeur|fuite|sent le) (?:de )?gaz",
        r"ca sent le gaz",
        r"carbon monoxide|co (?:alarm|detector)|monoxyde",
        # Not equipment named after the danger: "a fire pit", "a fire extinguisher".
        r"(?:there'?s|there is|a|on) fire(?! (?:pits?|extinguishers?|inspections?|wood)\b)"
        r"|on feu|(?:il y a|y a) (?:le |du )?feu|en feu",
        r"(?:there'?s|there is|full of|lots of) smoke|(?:de la|plein de) fumee",
        r"sparks?(?! plugs?\b)|sparking|etincelles?",
        r"(?:water|eau) (?:is )?(?:pouring|everywhere|partout)",
        r"(?:eau )?(?:qui )?(?:coule|sort|rentre|entre|gicle) partout",
        # Not "flood lights" (outdoor lighting).
        r"flood(?:ing|ed)?(?! lights?\b)|inond(?:e|ee|ation)|degat d'eau majeur",
        r"(?:someone|somebody|quelqu'un) (?:is )?(?:hurt|injured|blesse)",
    ]
)

# "It can wait." Checked before URGENT: "pas urgent" contains "urgent".
_NOT_URGENT = _any(
    [
        r"(?:not|isn'?t|is not|nothing|no) (?:that |too |really |very |super )?urgent",
        r"no (?:rush|hurry)|not in a (?:rush|hurry)|whenever (?:you can|is convenient)",
        r"(?:it )?can wait",
        r"(?:pas|rien de|rien d'|aucunement) (?:tres |vraiment |si |trop |super )?(?:urgent|pressee?|presse)",
        r"(?:il n'y a |y a )?pas (?:d'urgence|de presse|le feu)",
        r"(?:ca|cela) (?:peut|pourrait) attendre",
        r"quand vous (?:pouvez|aurez le temps)",
    ]
)

# "Not an emergency" / "pas une urgence": no danger, and on its own it means it can wait.
# Taken out before the other checks so the word "emergency"/"urgence" in it counts for
# nothing; another cue in the same sentence ("...but I need someone today") still does.
_DENIAL = _any(
    [
        r"(?:not|isn'?t|is not|no) (?:an |a real )?emergency",
        r"(?:pas|rien de|aucune?) (?:une |d'|de )?(?:vraie )?urgence",
        r"(?:il n'y a |y a )?pas d'urgence",
    ]
)

# Needs someone soon, said directly or with a hedge.
_URGENT = _any(
    [
        # "urgent", with any hedge: sort of, kind of, somewhat, a bit, quite, quand meme...
        r"urgent|urgente|urgently|urgence|urgency",
        r"asap|a s a p|as soon as (?:possible|you can)|right away|immediately|straight away",
        r"(?:need|needs|want) (?:someone|somebody|a (?:plumber|technician|tech|electrician)|it fixed|this fixed|help) "
        r"(?:quickly|fast|soon|today|now|right now|this week|tonight|asap)",
        r"(?:today|tonight) if (?:possible|you can)|same day|can'?t wait|cannot wait|it'?s (?:pretty )?pressing",
        r"le plus (?:vite|tot|rapidement) possible|au plus vite|des que possible|aussitot que possible",
        # "rapidement" only about the visit or the work, never "parlez moins rapidement".
        r"(?:besoin|venir|passer|quelqu'un|intervenir|reparer|regler|faire|envoyer|technicien)"
        r"(?: [a-z']+){0,6} (?:rapidement|vite)",
        r"au plus sacrant|(?:je suis|on est|c'est|ca) (?:un peu |assez |quand meme )?press(?:e|ee|ant)|ca presse",
        r"aujourd'hui meme|des aujourd'hui|(?:quelqu'un|technicien) (?:aujourd'hui|ce soir)",
    ]
)


@dataclass(frozen=True)
class Heard:
    level: str
    reason: str


def classify(text: str | None) -> Heard | None:
    """The level one caller sentence states, with the words that state it, or None."""
    if not text or not text.strip():
        return None
    normalized = _normalize(text)
    reason = re.sub(r"\s+", " ", text.strip())[:200]
    denied = bool(_DENIAL.search(normalized))
    rest = _DENIAL.sub(" ", normalized)
    if _EMERGENCY.search(rest):
        return Heard(EMERGENCY, reason)
    if _NOT_URGENT.search(rest):
        return Heard(NOT_URGENT, reason)
    if _URGENT.search(rest):
        return Heard(URGENT, reason)
    if denied:
        return Heard(NOT_URGENT, reason)
    return None


class CallUrgency:
    """The call's urgency, kept for the whole conversation."""

    def __init__(self) -> None:
        self.level: str | None = None
        self.reason: str | None = None

    def hear(self, text: str | None) -> bool:
        """One finished caller turn. True if the level or its reason changed."""
        heard = classify(text)
        return heard is not None and self.set(heard.level, heard.reason)

    def set(self, level: str | None, reason: str | None = None) -> bool:
        """A level stated by the caller (or recorded by the model from their words)."""
        if level not in _RANK or level is None:
            return False
        reason = (reason or "").strip()[:200] or None
        if level == self.level:
            # Same level again: keep the first words that justified it.
            if reason and not self.reason:
                self.reason = reason
                return True
            return False
        if self.level == EMERGENCY:
            return False  # danger is never talked down
        if level == NOT_URGENT or _RANK[level] > _RANK[self.level]:
            # A later explicit statement wins ("finalement ce n'est pas urgent"),
            # except that it never replaces an emergency (above).
            self.level, self.reason = level, reason
            return True
        return False

    def describe(self) -> str | None:
        """For the model's memo of what is on file."""
        if self.level is None:
            return None
        label = {EMERGENCY: "EMERGENCY", URGENT: "urgent", NOT_URGENT: "not urgent"}[self.level]
        return f'urgency: {label} (caller said: "{self.reason}")' if self.reason else f"urgency: {label}"
