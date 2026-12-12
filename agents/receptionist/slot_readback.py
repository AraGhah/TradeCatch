"""Did the receptionist really read the appointment's day and time back to the caller?

Pure: no LiveKit imports, so it is unit-tested anywhere.

book_appointment asks the model for a summary and a yes before it books. The model says
it did so with `details_confirmed`, and that flag alone once let a booking go through on
"tomorrow at one" or with no time said at all. This module checks the receptionist's own
words instead: the read-back has to name the day (its weekday, or its date with the
month) and the hour (with the minutes, when there are any). "Tomorrow" alone is not a
date check: it is the word callers and receptionists misunderstand most.

The labels come from the server (src/product/receptionist/booking.ts spokenSlotLabel):
  en: "Wednesday, December 2 at 1 PM", "Friday, January 9 at 10:30 AM"
  fr: "mercredi 2 décembre à 13 h", "vendredi 9 janvier à 10 h 30"
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from address import fold

_WEEKDAYS = {
    "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3, "friday": 4, "saturday": 5,
    "sunday": 6,
    "lundi": 0, "mardi": 1, "mercredi": 2, "jeudi": 3, "vendredi": 4, "samedi": 5,
    "dimanche": 6,
}
_MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6, "july": 7,
    "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    "janvier": 1, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5, "juin": 6, "juillet": 7,
    "aout": 8, "septembre": 9, "octobre": 10, "novembre": 11, "decembre": 12,
}
_WEEKDAY_NAMES = {n: [w for w, i in _WEEKDAYS.items() if i == n] for n in range(7)}
_MONTH_NAMES = {n: [m for m, i in _MONTHS.items() if i == n] for n in range(1, 13)}

_EN_NUMBERS = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve",
]
_FR_NUMBERS = [
    "zero", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
    "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix sept", "dix huit",
    "dix neuf", "vingt", "vingt et une", "vingt deux", "vingt trois",
]
_MINUTE_WORDS = {
    15: ["15", "fifteen", "quinze", "quart", "quarter"],
    30: ["30", "thirty", "trente", "demie", "half"],
    45: ["45", "forty five", "quarante cinq"],
}


@dataclass(frozen=True)
class SlotTime:
    weekday: int  # Monday = 0
    day: int | None  # None when the label gives only the weekday
    month: int | None
    hour: int  # 0 - 23
    minute: int


def parse_label(label: str) -> SlotTime | None:
    """The day and time a spoken slot label names, or None if it is not one."""
    words = fold(label).split()
    weekday = next((_WEEKDAYS[w] for w in words if w in _WEEKDAYS), None)
    month = next((_MONTHS[w] for w in words if w in _MONTHS), None)
    if weekday is None:
        return None
    folded = " ".join(words)
    months = "(?:" + "|".join(_MONTHS) + ")"
    fr = re.search(r"\b(\d{1,2}) h(?: (\d{2}))?\b", folded)
    en = re.search(r"\b(\d{1,2})(?: (\d{2}))? (am|pm)\b", folded)
    if fr:
        hour, minute = int(fr.group(1)), int(fr.group(2) or 0)
        day = re.search(rf"\b(\d{{1,2}})(?:er)? {months}\b", folded)
    elif en:
        hour12, minute = int(en.group(1)), int(en.group(2) or 0)
        hour = hour12 % 12 + (12 if en.group(3) == "pm" else 0)
        day = re.search(rf"\b{months} (\d{{1,2}})\b", folded)
    else:
        return None
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        return None
    return SlotTime(weekday, int(day.group(1)) if day and month else None, month, hour, minute)


def _said_day(slot: SlotTime, said: str) -> bool:
    if any(re.search(rf"\b{w}\b", said) for w in _WEEKDAY_NAMES[slot.weekday]):
        return True
    if slot.day is None or slot.month is None:
        return False
    day = rf"(?:{slot.day}|{slot.day}er|{slot.day}st|{slot.day}nd|{slot.day}rd|{slot.day}th)"
    for month in _MONTH_NAMES[slot.month]:
        if re.search(rf"\b{day} (?:de )?{month}\b|\b{month} (?:the )?{day}\b", said):
            return True
    return False


def _hour_forms(slot: SlotTime) -> tuple[list[str], list[str]]:
    """(digit forms, word forms) of the hour, 24-hour and 12-hour."""
    hour12 = slot.hour % 12 or 12
    digits = sorted({str(slot.hour), str(hour12), f"{slot.hour:02d}"})
    words = {_EN_NUMBERS[hour12], _FR_NUMBERS[slot.hour], _FR_NUMBERS[hour12]}
    if hour12 == 1:
        words.add("un")
    return digits, sorted(words)


def _said_hour(slot: SlotTime, said: str) -> bool:
    if slot.minute == 0:
        if slot.hour == 12 and re.search(r"\b(noon|midday|midi)\b", said):
            return True
        if slot.hour == 0 and re.search(r"\b(midnight|minuit)\b", said):
            return True
    digits, words = _hour_forms(slot)
    hour = "(?:" + "|".join(digits + words) + ")"
    # The hour must be said as a time, not as any number: "13 h", "1 PM", "at one",
    # "treize heures", "1:30". A bare "2" may be the date.
    marked = (
        rf"\b{hour} ?(?:h|hr|heures?|o ?clock|am|pm|a m|p m)\b",
        rf"\b(?:at|a|vers) {hour}\b",
        rf"\b{hour}h\d{{0,2}}\b",
    )
    if slot.minute == 0:
        return any(re.search(p, said) for p in marked)
    # With minutes, the minutes mark the time: "one thirty", "10 h 30", "half past ten".
    minute_forms = _MINUTE_WORDS.get(slot.minute, []) + [f"{slot.minute:02d}"]
    minute = "(?:" + "|".join(sorted(set(minute_forms))) + ")"
    after = rf"\b{hour} ?(?:h|heures?|hr)? ?(?:et |and )?(?:a )?{minute}\b|\b{hour}h{minute}\b"
    before = rf"\b(?:half|quarter) (?:past|after) {hour}\b"
    return bool(re.search(after, said) or re.search(before, said))


def slot_read_back(label: str, agent_lines: list[str]) -> bool | None:
    """True if one of the receptionist's lines names the slot's day and hour, False if
    none does, None if the label cannot be understood (nothing to check against)."""
    slot = parse_label(label)
    if slot is None:
        return None
    for line in agent_lines:
        said = fold(line)
        if _said_day(slot, said) and _said_hour(slot, said):
            return True
    return False
