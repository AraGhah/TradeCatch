"""What the agent knows about one call (pure, no LiveKit imports).

The model supplies caller details through `record_details`; this module is the
only thing that decides what is kept. Values are trimmed and bounded to what the
TradeCatch report endpoint accepts (one oversize field would get the whole report
rejected), phone numbers are validated, and the booking facts (which times were
really offered, whether one was really booked) come from the server's answers,
never from the model.
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Mapping

from urgency import EMERGENCY, CallUrgency

from address import (
    PART_LABELS,
    PARTS,
    Address,
    caller_agreed,
    caller_amended,
    caller_denied,
    caller_objected,
    merge,
    parse_parts,
    province_conflict,
    parts_said,
    readback_complete,
    readback_heard,
    unheard_parts,
)

# How far back a full read-back said just before the address was saved still counts.
RECENT_READBACK_TURNS = 6

# tool argument -> (report slot, max characters). Limits match agent-api.ts.
# The address is not here: it is kept as parts (`CallRecord.address`), see update_address.
SLOT_FIELDS: Mapping[str, tuple[str, int]] = {
    "caller_name": ("callerName", 80),
    "service": ("service", 120),
    "project": ("project", 300),
    "reason": ("issue", 600),
    "preferred_time": ("preferredTime", 200),
    "email": ("email", 120),
    "message": ("message", 600),
}

MAX_TURN_CHARS = 600
MAX_TRANSCRIPT_TURNS = 200

# Slots that make a call a request for work (rather than a question or a wrong number).
REQUEST_SLOTS = ("issue", "service", "project")
# A description shorter than this ("fuite", "plomberie") does not tell a technician anything.
MIN_DESCRIPTION_WORDS = 4

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")


def clip(value: Any, limit: int) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = " ".join(value.split())[:limit].strip()
    return cleaned or None


def normalize_phone(raw: str | None) -> str | None:
    """A callback number as E.164, or None when it cannot be a real number.

    North American numbers only unless the caller gave an explicit "+" country
    code. Area codes and exchanges never start with 0 or 1, which also catches
    most misheard digits.
    """
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    if raw.strip().startswith("+"):
        if digits.startswith("1"):
            return f"+{digits}" if len(digits) == 11 and digits[1] not in "01" and digits[4] not in "01" else None
        return f"+{digits}" if 10 <= len(digits) <= 15 and digits[0] != "0" else None
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) != 10 or digits[0] in "01" or digits[3] in "01":
        return None
    return f"+1{digits}"


def is_e164(value: str | None) -> bool:
    return bool(value and re.fullmatch(r"\+[1-9]\d{9,14}", value))


@dataclass(frozen=True)
class AddressUpdate:
    """What saving an address changed, for the message the model reads."""

    address: Address
    changed: bool
    # Parts still needed before the address is usable, in the order to ask.
    missing: list[str]
    # Parts given but unusable ("postal_code": "not a valid ..."): ask for those again.
    problems: dict[str, str]
    # Parts saved although the caller never seems to have said them (an assumption).
    unheard: list[str]
    confirmed: bool


@dataclass(frozen=True)
class Offer:
    start_at: str
    label: str


@dataclass(frozen=True)
class FoundAppointment:
    """One of the caller's own appointments, as the server returned it (no address or phone)."""

    appointment_id: str
    label: str
    service_name: str
    technician: str | None = None
    status: str = "confirmed"
    started: bool = False


@dataclass
class TransferAttempt:
    """One line that was rung for the caller, and how it ended."""

    target: str
    mechanism: str
    emergency: bool = False
    at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(timespec="seconds")
    )
    # "connected" or a transfer.TransferFailure kind. None: the call ended meanwhile.
    outcome: str | None = None
    sip_status: int | None = None
    seconds: int | None = None
    # The business's own line that was rung (E.164). The server leaves the owner's call
    # alert off this number when the person there accepted the call: they just spoke
    # with the caller. Never a caller's number.
    phone: str = field(default="", repr=False)
    _started: float = field(default_factory=time.monotonic, repr=False)

    def end(self, outcome: str, sip_status: int | None = None) -> None:
        if self.outcome is not None:
            return
        self.outcome = outcome
        self.sip_status = sip_status
        self.seconds = round(time.monotonic() - self._started)

    def payload(self) -> dict[str, Any]:
        body: dict[str, Any] = {
            "targetName": self.target[:80],
            "mechanism": self.mechanism,
            "reason": "emergency" if self.emergency else "caller_request",
            "at": self.at,
            "outcome": self.outcome or "caller_left",
            "seconds": max(
                0,
                self.seconds
                if self.seconds is not None
                else round(time.monotonic() - self._started),
            ),
        }
        if self.sip_status:
            body["sipStatus"] = self.sip_status
        if is_e164(self.phone):
            body["phone"] = self.phone
        return body


# More than two rounds over every configured line can produce.
MAX_TRANSFER_ATTEMPTS = 12


@dataclass
class CallRecord:
    call_id: str
    number: str
    from_e164: str | None = None
    language: str = "fr"
    slots: dict[str, str] = field(default_factory=dict)
    transcript: list[dict[str, str]] = field(default_factory=list)
    # Times the scheduling system really offered, in the order they were read out.
    offers: list[Offer] = field(default_factory=list)
    service_id: str | None = None
    service_name: str | None = None
    timezone: str | None = None
    availability_checked: bool = False
    # Set only from a "confirmed" answer of the booking endpoint.
    booking: dict[str, str] | None = None
    # The caller's own appointments, from find_appointment, in the order read out.
    appointments: list[FoundAppointment] = field(default_factory=list)
    # The appointment the current offers are new times for (None: offers are for a new booking).
    offers_for: str | None = None
    # What was really moved or canceled on this call, as the server confirmed it.
    appointment_changes: list[dict[str, str]] = field(default_factory=list)
    transfer: dict[str, Any] | None = None
    # Every line rung on this call, in order, over every transfer the caller asked for.
    transfer_attempts: list[TransferAttempt] = field(default_factory=list)
    # The caller asked to be called back: when it suits them and why, as they said it.
    callback: dict[str, str] | None = None
    emergency: bool = False
    end_reason: str | None = None
    started_at: float = field(default_factory=time.monotonic)
    # The service address, part by part. It is usable for a booking only when complete
    # AND confirmed: read back aloud by the receptionist, and not denied by the caller.
    address: Address = field(default_factory=Address)
    address_confirmed: bool = False
    # Parts the caller never seems to have said (judged against the transcript).
    address_unheard: list[str] = field(default_factory=list)
    # Parts corrected after the whole address had been read aloud: hearing those again is
    # enough, the caller is not read the whole address a second time.
    address_recheck: tuple[str, ...] = ()
    # Turns ever added (the transcript itself is capped), and the count at the last
    # address change: only what was said after it can confirm the new address.
    turns_total: int = 0
    address_changed_at: int = 0
    # What the caller is saying right now, not yet a finished turn (interim speech-to-text).
    pending_caller_text: str = ""
    # The voice session failed once and the call carried on with a backup voice.
    resumed: bool = False
    # A booking request got no answer (timeout, 5xx): it may still have been made. Only
    # that same time may be retried (the server never books one time twice for a call).
    uncertain_booking_at: str | None = None
    # The caller gave a callback number of their own (even one that could not be used):
    # the caller ID must then never be taken in its place.
    callback_given: bool = False
    # Times (startAt) a booking was held for because the day and time were not read back.
    # Each is held once only: a second attempt books, so a call can never get stuck.
    slot_readback_asked: set[str] = field(default_factory=set)
    # How urgent the caller said it is (emergency / urgent / not urgent), and their words.
    # Kept for the whole call: it is in every memo to the model and in the report.
    urgency: CallUrgency = field(default_factory=CallUrgency)

    # -- caller details -------------------------------------------------

    def update(self, **fields: str | None) -> list[str]:
        """Keep the details the model supplied. Returns the names that were rejected."""
        rejected: list[str] = []
        address_text = fields.pop("address", None)
        city = fields.pop("city", None)
        if (address_text and address_text.strip()) or (city and city.strip()):
            result = self.update_address(full=address_text, city=city)
            rejected.extend(f"address.{p}" for p in result.problems)
        for name, value in fields.items():
            if value is None:
                continue
            if name == "callback_number":
                if value.strip():
                    self.callback_given = True
                phone = normalize_phone(value)
                if phone:
                    self.slots["callbackE164"] = phone
                elif value.strip():
                    rejected.append(name)
                continue
            target = SLOT_FIELDS.get(name)
            if not target:
                continue
            slot, limit = target
            cleaned = clip(value, limit)
            if not cleaned:
                continue
            if slot == "email" and not _EMAIL.match(cleaned):
                rejected.append(name)
                continue
            self.slots[slot] = cleaned
        return rejected

    def use_caller_number(self) -> bool:
        """The caller said to use the number they are calling from."""
        if is_e164(self.from_e164):
            self.slots["callbackE164"] = str(self.from_e164)
            return True
        return False

    def callback_from_caller_id(self) -> bool:
        """At booking time, with no callback number saved: the carrier's caller ID.

        The voice model asks "can we call you back at this number?", but saving the yes
        is up to the backend model, which missed it on a real call (2026-12-05): every
        booking was then held for a missing number. The caller ID comes from the carrier,
        and the summary the caller accepts before booking says the team calls back at the
        number they are calling from. Never used when the caller gave another number."""
        if "callbackE164" in self.slots or self.callback_given:
            return False
        return self.use_caller_number()

    def callback_is_caller_id(self) -> bool:
        return is_e164(self.from_e164) and self.slots.get("callbackE164") == self.from_e164

    # -- the service address --------------------------------------------

    def caller_lines(self, since: int | None = None) -> list[str]:
        """What the caller said (since turn `since`), including the turn in progress."""
        lines = [t["text"] for t in self._turns_since(since) if t.get("speaker") == "caller"]
        if self.pending_caller_text:
            lines.append(self.pending_caller_text)
        return lines

    def agent_lines(self, since: int | None = None) -> list[str]:
        return [t["text"] for t in self._turns_since(since) if t.get("speaker") == "agent"]

    def _turns_since(self, since: int | None) -> list[dict[str, str]]:
        if since is None:
            return list(self.transcript)
        newer = self.turns_total - since
        if newer <= 0:
            return []
        return self.transcript[-newer:]

    def update_address(
        self,
        *,
        street_number: str | None = None,
        street_name: str | None = None,
        unit: str | None = None,
        city: str | None = None,
        province: str | None = None,
        postal_code: str | None = None,
        full: str | None = None,
    ) -> AddressUpdate:
        """Save what was heard of the address. A part given again replaces only that
        part; any change means the address must be read back and confirmed again."""
        parsed = parse_parts(
            street_number=street_number,
            street_name=street_name,
            unit=unit,
            city=city,
            province=province,
            postal_code=postal_code,
            full=full,
        )
        problems = dict(parsed.problems)
        merged = merge(self.address, parsed.address)
        if province_conflict(merged):
            problems["postal_code"] = (
                f"the postal code {merged.postal_code} does not belong to {merged.province}"
            )
            merged = Address(**{**{p: merged.get(p) for p in PARTS}, "postal_code": None})
        changed = merged != self.address
        if changed:
            heard_whole = self.address.complete and (
                self.address_confirmed or self.address_read_back() or bool(self.address_recheck)
            )
            differing = tuple(p for p in PARTS if merged.get(p) != self.address.get(p) and merged.get(p))
            self.address_recheck = (
                tuple(dict.fromkeys((*self.address_recheck, *differing)))
                if heard_whole and merged.complete
                else ()
            )
            self.address = merged
            self.address_confirmed = False
            self.address_changed_at = self.turns_total
        self.address_unheard = unheard_parts(self.address, self.caller_lines())
        self._sync_address_slots()
        return AddressUpdate(
            address=self.address,
            changed=changed,
            missing=[] if self.address.empty and not changed else self.address.missing(),
            problems=problems,
            unheard=list(self.address_unheard),
            confirmed=self.address_confirmed,
        )

    def _sync_address_slots(self) -> None:
        if self.address.complete:
            self.slots["serviceAddress"] = self.address.formatted()[:300]
        else:
            self.slots.pop("serviceAddress", None)
        if self.address.city:
            self.slots["location"] = self.address.city[:120]

    def address_read_back(self) -> bool:
        """The receptionist said the current address (or, after a correction, the
        corrected part) aloud since it last changed."""
        return any(self._reads_back(line) for line in self.agent_lines(since=self.address_changed_at))

    def changed_since_readback(self) -> tuple[str, ...]:
        """The corrected parts that are all that still needs saying; empty when the
        whole address does."""
        return tuple(p for p in self.address_recheck if self.address.get(p))

    def _reads_back(self, line: str) -> bool:
        if readback_heard(self.address, [line]):
            return True
        changed = self.changed_since_readback()
        return bool(changed) and parts_said(self.address, changed, line)

    def confirm_address(self) -> str | None:
        """Mark the address confirmed if the transcript shows it: read back since the
        last change, and the caller did not answer no. Returns why not, else None."""
        if not self.address.complete:
            return "incomplete"
        if self.address_confirmed:
            return None
        turns = self._turns_since(self.address_changed_at)
        readback_at = None
        for i, turn in enumerate(turns):
            if turn.get("speaker") == "agent" and self._reads_back(turn["text"]):
                readback_at = i
        if readback_at is None:
            # Read back in full just before it was saved ("C'est bien le 4250 boulevard
            # Saint-Laurent?" "Oui."), then saved with the confirmation: one read-back is
            # enough, the caller is not asked twice. Every part must have been said.
            turns = self.transcript[-RECENT_READBACK_TURNS:]
            for i, turn in enumerate(turns):
                if turn.get("speaker") == "agent" and readback_complete(self.address, turn["text"]):
                    readback_at = i
            if readback_at is None:
                return "not_read_back"
        answers = [t["text"] for t in turns[readback_at + 1 :] if t.get("speaker") == "caller"]
        if self.pending_caller_text:
            answers.append(self.pending_caller_text)
        if not answers:
            return "no_answer"  # read back, but the caller has not answered yet
        if caller_denied(answers[0]):
            return "denied"
        if caller_objected(answers[0]):
            return "unclear"  # "Oui, mais c'est l'appartement 5", "Pardon?": not a yes
        self.address_confirmed = True
        self.address_unheard = []
        return None

    def _maybe_confirm_from(self, caller_text: str) -> None:
        """A "yes" right after the receptionist read the address back confirms it."""
        if self.address_confirmed or not self.address.complete:
            return
        previous = [t for t in self.transcript[:-1]][-1:] if len(self.transcript) > 1 else []
        if not previous or previous[0].get("speaker") != "agent":
            return
        if not self._reads_back(previous[0]["text"]):
            return
        if self.turns_total - 1 <= self.address_changed_at:
            return  # read back before the latest change
        if caller_agreed(caller_text) and not caller_amended(caller_text):
            self.address_confirmed = True
            self.address_unheard = []

    def address_status(self, language: str) -> str:
        """One line for the model: what is on file for the address and what to do next."""
        a = self.address
        if a.empty:
            return "Address: none yet."
        if not a.complete:
            need = ", ".join(PART_LABELS[p] for p in a.missing())
            have = a.readback(language) or "nothing usable"
            return f"Address so far: {have}. Still missing: {need}."
        state = "confirmed by the caller" if self.address_confirmed else "NOT yet confirmed"
        return f'Address: "{a.readback(language)}" ({state}).'

    # -- booking facts --------------------------------------------------

    def set_offers(
        self,
        offers: list[Offer],
        service_id: str | None,
        service_name: str | None,
        timezone: str | None,
    ) -> None:
        self.offers = list(offers)
        self.service_id = service_id or self.service_id
        self.service_name = service_name or self.service_name
        self.timezone = timezone or self.timezone

    def found(self, number: int) -> FoundAppointment | None:
        """Appointment numbers start at 1, as read to the model."""
        if 1 <= number <= len(self.appointments):
            return self.appointments[number - 1]
        return None

    def offer(self, option: int) -> Offer | None:
        """Option numbers start at 1, as read to the model."""
        if 1 <= option <= len(self.offers):
            return self.offers[option - 1]
        return None

    @property
    def booked(self) -> bool:
        return self.booking is not None

    # -- transcript and report -----------------------------------------

    def add_turn(self, speaker: str, text: str | None) -> None:
        cleaned = clip(text, MAX_TURN_CHARS)
        if not cleaned or speaker not in ("agent", "caller"):
            return
        self.transcript.append({"speaker": speaker, "text": cleaned})
        self.turns_total += 1
        if len(self.transcript) > MAX_TRANSCRIPT_TURNS:
            del self.transcript[: len(self.transcript) - MAX_TRANSCRIPT_TURNS]
        if speaker == "caller":
            self.pending_caller_text = ""
            self._maybe_confirm_from(cleaned)
            self.urgency.hear(cleaned)

    def duration_seconds(self) -> int:
        return max(0, int(time.monotonic() - self.started_at))

    def still_needed(self) -> list[str]:
        """What the owner still lacks to act on this request, in the order to ask it.

        Empty for anything that is not a request for work (a question, a wrong number,
        a completed transfer). Written for the model: each item says what a good answer
        looks like, so a bare city or a one-word problem is asked about again.
        """
        if self.transfer and self.transfer.get("completed"):
            return []
        if not any(k in self.slots for k in REQUEST_SLOTS):
            return []
        needed: list[str] = []
        described = max(
            (len(self.slots.get(k, "").split()) for k in ("issue", "project")), default=0
        )
        if described < MIN_DESCRIPTION_WORDS:
            needed.append(
                "a clear description of the problem or the work (what is wrong or wanted, "
                "where in the home, since when), then save it as reason in a full sentence"
            )
        if not self.emergency and "callerName" not in self.slots:
            needed.append("the caller's name")
        if "callbackE164" not in self.slots:
            if is_e164(self.from_e164):
                # Without this the model told a caller it "cannot see" the number they
                # call from (spoken test, 2026-12-01) instead of saving it.
                needed.append(
                    "a callback number: their caller ID is known (you do not need to read it "
                    "out); ask if the team can call them back at the number they are calling "
                    "from, and on a yes save callback_same_as_caller_id=true"
                )
            else:
                needed.append("a callback number (their caller ID is withheld: ask for one)")
        if self.address.empty:
            needed.append(
                "the street address of the work: number, street and city "
                "(a city or neighbourhood alone is not enough)"
            )
        elif not self.address.complete:
            needed.append(
                "only the missing part of the address: "
                + ", ".join(PART_LABELS[p] for p in self.address.missing())
                + " (do not ask again for the parts you already have)"
            )
        if not self.emergency and not self.booked and "preferredTime" not in self.slots:
            needed.append("the day and time of day they would like the visit")
        return needed

    def _intent(self) -> str | None:
        if self.transfer and self.transfer.get("completed"):
            return "transfer"
        # A preferred time is a request for an appointment, even when nothing could be
        # booked on the call: the owner must see "appointment to confirm", not "message".
        if (
            self.booked
            or self.availability_checked
            or self.appointment_changes
            or "preferredTime" in self.slots
        ):
            return "appointment"
        if any(k in self.slots for k in REQUEST_SLOTS):
            return "service_request"
        if self.callback is not None:
            return "message"
        if "message" in self.slots:
            return "message"
        return None

    def on_file(self, language: str) -> str:
        """Everything already known about the caller, for the model: it must never ask
        for any of it again (only confirm or correct it)."""
        s = self.slots
        items = []
        if s.get("callerName"):
            items.append(f"name: {s['callerName']}")
        if s.get("callbackE164"):
            digits = s["callbackE164"][-10:]
            items.append(f"callback number: {digits[:3]} {digits[3:6]} {digits[6:]}")
        if not self.address.empty:
            items.append(self.address_status(language).rstrip("."))
        for key, label in (
            ("issue", "the problem"),
            ("service", "service"),
            ("project", "project"),
            ("preferredTime", "preferred time"),
            ("email", "email"),
            ("message", "message"),
        ):
            if s.get(key):
                items.append(f"{label}: {s[key]}")
        if self.booking:
            items.append(f"BOOKED for {self.booking.get('label')}")
        urgency = self.urgency.describe()
        if urgency and items:
            items.append(urgency)
        if not items:
            return "Nothing is on file yet."
        return "On file (never ask for these again; only confirm or correct them): " + "; ".join(items) + "."

    def report_slots(self) -> dict[str, str]:
        slots = dict(self.slots)
        if "serviceAddress" not in slots and not self.address.empty:
            # The team still gets what was heard, clearly marked as not usable as is.
            note = "adresse incomplète" if self.language != "en" else "incomplete address"
            slots["serviceAddress"] = f"{self.address.formatted()} ({note})"[:300]
        elif "serviceAddress" in slots and not self.address_confirmed and not self.booked:
            note = "non confirmée" if self.language != "en" else "not confirmed by the caller"
            slots["serviceAddress"] = f"{slots['serviceAddress']} ({note})"[:300]
        if "issue" not in slots:
            summary = " — ".join(
                v for v in (slots.get("service"), slots.get("project")) if v
            )
            if summary:
                slots["issue"] = summary[:600]
        return slots

    def payload(self) -> dict[str, Any]:
        """The body of the call report. Always valid for the TradeCatch endpoint."""
        body: dict[str, Any] = {
            "number": self.number,
            "callId": self.call_id,
            "language": self.language if self.language in ("fr", "en") else "fr",
            "slots": self.report_slots(),
            "transcript": list(self.transcript),
            "durationSeconds": self.duration_seconds(),
            "emergency": self.emergency,
        }
        level = EMERGENCY if self.emergency else self.urgency.level
        if level:
            # The caller's words that make it urgent go with it, for the owner's recap.
            body["urgency"] = {"level": level}
            if self.urgency.reason:
                body["urgency"]["reason"] = self.urgency.reason[:200]
        if is_e164(self.from_e164):
            body["from"] = self.from_e164
        intent = self._intent()
        if intent:
            body["intent"] = intent
        if self.transfer:
            body["transfer"] = {
                "targetName": str(self.transfer.get("targetName") or "")[:80],
                "completed": bool(self.transfer.get("completed")),
            }
            # Older servers drop unknown keys, so these are safe to send to any backend.
            if "answerConfirmed" in self.transfer:
                body["transfer"]["answerConfirmed"] = bool(
                    self.transfer.get("completed") and self.transfer.get("answerConfirmed")
                )
            mechanism = self.transfer.get("mechanism")
            if mechanism in ("warm", "blind", "bridge"):
                body["transfer"]["mechanism"] = mechanism
            if self.transfer_attempts:
                body["transfer"]["attempts"] = [
                    a.payload() for a in self.transfer_attempts[:MAX_TRANSFER_ATTEMPTS]
                ]
        if self.callback is not None:
            body["callback"] = dict(self.callback)
        if self.end_reason:
            body["endReason"] = self.end_reason
        return body
