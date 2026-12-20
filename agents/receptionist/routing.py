"""Pure decisions for the receptionist agent (no LiveKit imports, so they can be tested).

The model never supplies a phone number. It names a *reason* (and optionally a
department); the number always comes from the TradeCatch profile, whose transfer
lines are validated server-side. A prompt-injected caller therefore cannot make
the line dial an arbitrary or premium-rate number.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Mapping

_E164 = re.compile(r"^\+[1-9]\d{9,14}$")
# North American service codes (211-911) and premium-rate area codes.
_NANP_SERVICE = re.compile(r"^[2-9]11$")
_NANP_PREMIUM = {"900", "976"}
# Emergency numbers around the world, in case one is written with a "+".
_EMERGENCY_SHORT = {"911", "112", "999", "000", "110", "119"}


def destination_problem(
    number: object,
    *,
    business_number: str | None = None,
    caller: str | None = None,
) -> str | None:
    """Why a configured transfer number must not be dialed, as a log-safe code.

    None means it is safe. The numbers come from the TradeCatch profile, which
    validates them too; this is the last check before the phone line rings, so a
    bad saved value, a stale config or a mistake can never ring 911, a premium
    line, the business's own number (a loop back into this agent) or the caller.
    """
    value = str(number or "").strip()
    if not value:
        return "missing"
    if value.lstrip("+") in _EMERGENCY_SHORT:
        return "emergency_service"
    if not _E164.match(value):
        return "invalid_format"
    digits = value[1:]
    if digits.startswith("1") and len(digits) == 11:
        area, exchange = digits[1:4], digits[4:7]
        if _NANP_SERVICE.match(area) or _NANP_SERVICE.match(exchange):
            return "emergency_service" if "911" in (area, exchange) else "service_code"
        if area[0] in "01" or exchange[0] in "01":
            return "invalid_format"
        if area in _NANP_PREMIUM:
            return "premium_rate"
    if business_number and value == business_number.strip():
        return "business_line"
    if caller and value == caller.strip():
        return "caller_number"
    return None


@dataclass(frozen=True)
class TransferDecision:
    number: str | None
    # Shown to the model when number is None: why nothing happened.
    refusal: str | None = None


def transfer_permitted(cfg: Mapping[str, Any] | None) -> bool:
    """Whether TradeCatch lets this business's calls be handed to a person.

    TradeCatch decides it from the subscription plan and the operator's launch flag
    (`transferAllowed` in the business config). Only an explicit False forbids: a
    config without the field comes from a backend that predates it, or from an
    operator-owned line, and keeps the behaviour it always had. Nothing the caller,
    the model or the agent's environment says can turn a False into a True.
    """
    return cfg is None or cfg.get("transferAllowed") is not False


# What the model is told when the plan has no live transfer: a callback, never a
# promise. The emergency wording keeps the 911 instruction the other refusals give.
NOT_IN_PLAN = (
    "This business does not offer live transfers to a person. Never say you are "
    "transferring. Offer to take the caller's name, number and reason so the team "
    "calls them back."
)
NOT_IN_PLAN_EMERGENCY = (
    "This business does not offer live transfers, even for emergencies. Tell the "
    "caller to hang up and call 911 if anyone is in danger, and take their details "
    "for an urgent callback."
)


def pick_transfer(
    cfg: Mapping[str, Any],
    reason: str,
    department: str | None = None,
) -> TransferDecision:
    """Choose the number to transfer to, or explain why a transfer is not possible."""
    if not transfer_permitted(cfg):
        return TransferDecision(
            None, NOT_IN_PLAN_EMERGENCY if reason == "emergency" else NOT_IN_PLAN
        )
    if reason == "emergency":
        number = cfg.get("emergencyTransferE164") or cfg.get("transferE164")
        if number:
            return TransferDecision(number)
        return TransferDecision(
            None,
            "No emergency line is configured. Tell the caller to hang up and call 911 "
            "if anyone is in danger, and take their details for an urgent callback.",
        )

    # transferHours=always keeps normal transfers ringing after hours when a
    # line exists; business_hours (default) refuses like before.
    if cfg.get("afterHours") and cfg.get("transferHours") != "always":
        return TransferDecision(
            None,
            "The office is closed, so a normal transfer is not possible. "
            "Take the caller's details for a callback when the office opens.",
        )

    wanted = (department or "").strip().lower()
    if wanted:
        for dept in cfg.get("departments") or []:
            if str(dept.get("name", "")).strip().lower() == wanted:
                return TransferDecision(dept["phoneE164"])

    number = cfg.get("transferE164")
    if number:
        return TransferDecision(number)
    return TransferDecision(
        None,
        "No person is available to transfer to. Take the caller's details for a callback.",
    )


@dataclass(frozen=True)
class TransferTarget:
    number: str
    name: str


@dataclass(frozen=True)
class TransferPlan:
    """The numbers to try, in order, and why there are none."""

    targets: tuple[TransferTarget, ...] = ()
    refusal: str | None = None
    # Codes for configured lines that were skipped as unsafe (for the log; no numbers).
    rejected: tuple[str, ...] = ()


MAX_BACKUP_LINES = 3


def backup_lines(cfg: Mapping[str, Any]) -> list[str]:
    """The owner's backup numbers, in order. An older backend sends only the first."""
    extra = cfg.get("backupTransferE164s")
    listed = [str(n) for n in extra if n] if isinstance(extra, (list, tuple)) else []
    first = cfg.get("backupTransferE164")
    return list(dict.fromkeys([*([str(first)] if first else []), *listed]))[:MAX_BACKUP_LINES]


ENV_TRANSFER_NUMBERS = "AGENT_TRANSFER_NUMBERS"


def env_transfer_lines(env: Mapping[str, str], business_number: str | None) -> list[str]:
    """Transfer numbers the operator set for this business line in the environment.

    AGENT_TRANSFER_NUMBERS="+14382314700=+14389957350|+15145550199,+1438...=+1514..."
    One entry per business line (the number the caller dialed), its numbers in the
    order to ring them. Keyed by the line, never global: one agent answers every
    business, and a caller must never be put through to another business's phone.
    Malformed entries and numbers are ignored; the destination checks in
    plan_transfer still apply to every number returned.
    """
    line = (business_number or "").strip()
    if not line:
        return []
    for entry in re.split(r"[,;\s]+", env.get(ENV_TRANSFER_NUMBERS) or ""):
        key, sep, numbers = entry.partition("=")
        if not sep or key.strip() != line:
            continue
        found = [n.strip() for n in numbers.split("|") if _E164.match(n.strip())]
        return list(dict.fromkeys(found))[: MAX_BACKUP_LINES + 1]
    return []


def with_env_lines(
    cfg: Mapping[str, Any] | None, lines: list[str]
) -> dict[str, Any] | None:
    """The business profile with the environment's transfer numbers added.

    The profile's own lines ring first (each business sets them in its dashboard);
    the environment's fill in when it has none, and otherwise follow as backups.
    Without a profile at all (TradeCatch did not answer), the environment's numbers
    are the plan on their own and ring at any hour, since the business hours are unknown.
    A business whose plan has no live transfer (`transfer_permitted`) gets none of them:
    its profile carries no line on purpose, and the environment must not fill one in.
    """
    if not lines or not transfer_permitted(cfg):
        return dict(cfg) if cfg is not None else None
    merged: dict[str, Any] = dict(cfg) if cfg is not None else {"transferHours": "always"}
    rest = list(lines)
    if not merged.get("transferE164"):
        merged["transferE164"] = rest.pop(0)
    backups = backup_lines(merged)
    for number in rest:
        if number != merged["transferE164"] and number not in backups:
            backups.append(number)
    if backups:
        merged["backupTransferE164s"] = backups[:MAX_BACKUP_LINES]
        if not merged.get("backupTransferE164"):
            merged["backupTransferE164"] = backups[0]
    return merged


def own_transfer_leg(
    caller: str | None, dialed: str | None, caller_id: str | None = None
) -> bool:
    """This "incoming call" is our own transfer coming back.

    A transfer leg shows the business's number (or the configured caller ID). When the
    employee's phone forwards unanswered calls to the business, that leg lands on this
    agent with one of those numbers as its caller. Answering it would have the
    receptionist ask itself to take the caller, round and round.
    """
    if not caller:
        return False
    return caller in {n.strip() for n in (dialed, caller_id) if n}


def _general_line_allowed(cfg: Mapping[str, Any]) -> bool:
    """The owner's rule for ringing the general line outside business hours."""
    return not cfg.get("afterHours") or cfg.get("transferHours") == "always"


def plan_transfer(
    cfg: Mapping[str, Any],
    reason: str,
    department: str | None = None,
    *,
    business_number: str | None = None,
    caller: str | None = None,
) -> TransferPlan:
    """The ordered list of lines to try for a transfer.

    The first line is what `pick_transfer` chooses. Further lines come only from
    numbers the owner already configured, each when it is a different number:
    the general line, then the backup line (the owner's secondary transfer
    number, then any further ones), each only when the owner's hours rule lets it ring. An emergency is
    the emergency line first, then (during hours, or with transferHours=always)
    the general and backup lines; after that the agent takes an urgent callback
    and TradeCatch alerts the owner. Nothing the caller or the model says can add
    a number, and every line passes `destination_problem` before it is offered.
    """
    decision = pick_transfer(cfg, reason, department)
    if decision.number is None:
        return TransferPlan(refusal=decision.refusal)

    departments = {
        str(d.get("phoneE164")): str(d.get("name") or "")
        for d in cfg.get("departments") or []
        if d.get("phoneE164")
    }
    general = cfg.get("transferE164")
    backups = backup_lines(cfg)
    emergency_line = cfg.get("emergencyTransferE164")
    emergency = reason == "emergency"

    def label(number: str) -> str:
        if emergency and number == (emergency_line or general):
            return "Emergency"
        if number in departments:
            return departments[number]
        if number == general:
            return "General line"
        if number in backups:
            place = backups.index(number)
            return "Backup line" if place == 0 else f"Backup line {place + 1}"
        return "Transfer line"

    candidates = [str(decision.number)]
    if _general_line_allowed(cfg):
        for extra in (general, *backups):
            if extra and str(extra) not in candidates:
                candidates.append(str(extra))

    targets: list[TransferTarget] = []
    rejected: list[str] = []
    for number in candidates:
        problem = destination_problem(number, business_number=business_number, caller=caller)
        if problem:
            rejected.append(problem)
        else:
            targets.append(TransferTarget(number, label(number)))
    if not targets:
        if rejected == ["caller_number"]:
            return TransferPlan(
                refusal=(
                    "Explain that a call cannot be transferred back to the same phone. "
                    "No other line is available. Offer a callback without naming any number."
                    + (" Tell them to hang up and call 911 if anyone is in danger." if emergency else "")
                ),
                rejected=tuple(rejected),
            )
        refusal = (
            "No emergency line can be dialed right now. Tell the caller to hang up and call "
            "911 if anyone is in danger, and take their details for an urgent callback."
            if emergency
            else "No person can be reached by transfer right now. Take the caller's details "
            "for a callback."
        )
        return TransferPlan(refusal=refusal, rejected=tuple(rejected))
    return TransferPlan(targets=tuple(targets), rejected=tuple(rejected))


def digits(value: str) -> str:
    return "".join(ch for ch in value if ch.isdigit())


def dialed_number(attributes: Mapping[str, str]) -> str | None:
    """The business number the caller dialed, from LiveKit's SIP participant attributes."""
    return attributes.get("sip.trunkPhoneNumber") or None


def caller_number(attributes: Mapping[str, str]) -> str | None:
    """The caller's number as E.164, or None for withheld/unparseable caller IDs."""
    raw = (attributes.get("sip.phoneNumber") or "").strip()
    value = "+" + digits(raw) if raw.startswith("+") else digits(raw)
    if len(value) == 10:
        value = "+1" + value
    elif len(value) == 11 and value.startswith("1"):
        value = "+" + value
    return value if len(value) >= 11 and value.startswith("+") and len(value) <= 16 else None


def call_id_from_room(room_name: str, fallback: str) -> str:
    """A stable id for TradeCatch, from the room name (LiveKit puts '+' in SIP room names).

    The id must match the server's /^[A-Za-z0-9_.:-]{6,128}$/ and be the same if the
    job is retried, so a repeated report or booking can never be recorded twice.
    """
    cleaned = "".join(ch for ch in room_name if ch.isalnum() or ch in "_.:-")[:128]
    if len(cleaned) >= 6:
        return cleaned
    return "".join(ch for ch in fallback if ch.isalnum() or ch in "_.:-")[:128] or "call-unknown"
