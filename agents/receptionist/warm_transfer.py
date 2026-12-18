"""Call transfers on LiveKit: a screened warm transfer, and a checked SIP REFER fallback.

`ScreenedTransfer` builds on LiveKit's `WarmTransferTask`, which rings the contractor
on a second leg while the caller waits on hold, lets an assistant talk to whoever
picks up, and only then merges the two calls. What it adds for TradeCatch:

  * why a transfer failed (busy, no answer, wrong number...) is recorded from the SIP
    response, so the agent can tell the caller the truth;
  * the contractor must accept, by saying yes (the assistant calls connect_to_caller) or
    by pressing 1. A voicemail greeting counts as "answered" at the SIP layer, so a
    keypress is the one signal a recording cannot give;
  * every stage has a deadline, so a caller is never left on hold indefinitely;
  * the caller hanging up cancels the second leg instead of leaving a phone ringing.

LiveKit documents `WarmTransferTask` as beta and this file reaches into two of its
private methods (`_originate_human_agent`, `_set_result`, `_merge_calls`), so
requirements.txt pins the version it was written and tested against.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import time
from typing import Any

from livekit import api, rtc
from livekit.agents import AgentSession, get_job_context
from livekit.agents.beta.workflows import WarmTransferResult, WarmTransferTask
from livekit.agents.llm import ToolError, ToolFlag, function_tool

from routing import TransferTarget
from transfer import (
    TransferFailure,
    TransferOutcome,
    TransferSettings,
    classify_sip_status,
    sip_failure_hint,
    classify_tool_error,
    consult_instructions,
    recipient_answer,
)

logger = logging.getLogger("tradecatch-transfer")

# Time allowed on top of the ring time for the room, the assistant and the SIP request.
SETUP_GRACE_SECONDS = 12.0
# Extra time the local client waits for LiveKit's own ringing timeout to be reported.
REPORT_GRACE_SECONDS = 8.0
# The person's identity when they are dialed straight into the caller's room.
BRIDGE_IDENTITY = "transfer-target"
# A spoken yes connects only if the person started saying it this long after the
# assistant began its introduction, so "Oui, allô ?" (how many people answer the phone)
# never puts a caller through before the person knows who is waiting.
INTRO_HEARD_SECONDS = 1.5
ASK_AGAIN = (
    "Do not hang up: you did not hear a clear no. Ask once more, in one short sentence, "
    "whether they can take the call now, and tell them to say yes or press 1."
)


class ScreenedTransfer(WarmTransferTask):
    """Ring `target`, confirm a person will take the call, then merge. Never hangs."""

    mechanism = "warm"

    def __init__(
        self,
        *,
        target: TransferTarget,
        settings: TransferSettings,
        language_name: str,
        emergency: bool,
        facts: dict[str, Any],
        caller_id: str | None,
        business_name: str = "",
        consult: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            sip_call_to=target.number,
            sip_trunk_id=settings.trunk_id,
            sip_number=caller_id or "",
            ringing_timeout=settings.ring_seconds,
            instructions=consult_instructions(
                language_name=language_name,
                emergency=emergency,
                facts=facts,
                target_name=target.name,
                business_name=business_name,
            ),
            **(consult or {}),
        )
        self.target = target
        self.failure: TransferFailure | None = None
        self.connected = False
        self._settings = settings
        self._timer: asyncio.TimerHandle | None = None
        self._merge_lock = asyncio.Lock()
        self._merged = False
        self._merging = False
        self._background: set[asyncio.Task[Any]] = set()
        self._caller_session: AgentSession | None = None
        self._finished = asyncio.Event()
        self._ready = asyncio.Event()
        # What the screening conversation has heard, from its own events.
        self._intro_at: float | None = None  # the assistant first started speaking
        self._assistant_speaking = False
        self._speech_at: float | None = None  # the person last started speaking
        self._speech_overlapped = False  # ...while the assistant was speaking
        self._answer: str | None = None  # last clear "yes" / "no" from the person
        self._asked_again = False

    # -- lifecycle -------------------------------------------------------

    @property
    def session(self) -> AgentSession:
        return self._caller_session if self._caller_session is not None else super().session

    async def screen_in_place(self, caller: AgentSession) -> None:
        """Keep a realtime tool open on models that cannot resume a paused function.

        WarmTransferTask.on_enter already mutes the caller and starts a separate
        consultation session. Run that lifecycle without installing an inline
        AgentTask over the caller's active model. _set_result ends the wait.
        """
        self._caller_session = caller
        try:
            await self.on_enter()
            await self._finished.wait()
        except asyncio.CancelledError:
            self.abort("caller_left")
            raise
        except Exception:
            self.abort("provider_error")
            raise
        finally:
            with contextlib.suppress(Exception):
                await self._background_audio.aclose()

    async def on_enter(self) -> None:
        # Until someone answers, the whole attempt is bounded by the ring time.
        self._arm(self._settings.ring_seconds + SETUP_GRACE_SECONDS, "timeout")
        await super().on_enter()
        self._ready.set()
        consult = self._human_agent_sess
        if self.done() or consult is None:
            return
        self._listen(consult)
        # The SDK waits for the recipient to speak first. A silent pickup still
        # needs to hear how to accept. Never greet over a reply already underway.
        if consult.agent_state == "listening" and consult.user_state != "speaking":
            consult.generate_reply(
                instructions="Introduce the waiting call now. Ask the recipient to say yes "
                "or press 1 to accept. Follow the screening instructions and language."
            )

    def _arm(self, seconds: float, kind: str) -> None:
        self._disarm()
        self._timer = asyncio.get_running_loop().call_later(seconds, self._expire, kind)

    def _disarm(self) -> None:
        if self._timer is not None:
            self._timer.cancel()
            self._timer = None

    def _expire(self, kind: str) -> None:
        if self.done() or self._merging:
            return
        logger.warning("transfer attempt timed out (%s)", kind)
        self._fail(TransferFailure(kind))

    def _fail(self, failure: TransferFailure, detail: str = "transfer failed") -> None:
        if self.failure is None:
            self.failure = failure
        # Let on_enter stop waiting for a dial that will never be answered.
        with contextlib.suppress(asyncio.InvalidStateError):
            self._human_agent_failed_fut.set_result(None)
        self._set_result(ToolError(detail))

    def abort(self, kind: str = "caller_left") -> None:
        """The caller is gone (or the session is ending): drop the second leg."""
        if self.done():
            return
        self.failure = TransferFailure(kind)
        with contextlib.suppress(asyncio.InvalidStateError):
            self._human_agent_failed_fut.set_result(None)
        # The session may already be closing; releasing the second leg is what matters
        # and it happens before the call that can fail.
        with contextlib.suppress(Exception):
            self._set_result(ToolError(f"transfer ended: {kind}"))

    # -- dialing ---------------------------------------------------------

    async def _originate_human_agent(self, *, room_name: str, identity: str, room: Any) -> None:
        room.on("sip_dtmf_received", self._on_consult_key)
        started = time.monotonic()
        try:
            await asyncio.wait_for(
                super()._originate_human_agent(room_name=room_name, identity=identity, room=room),
                timeout=self._settings.ring_seconds + REPORT_GRACE_SECONDS,
            )
        except asyncio.TimeoutError:
            self.failure = TransferFailure("no_answer")
            raise
        except api.SipCallError as err:
            self.failure = classify_sip_status(err.sip_status_code)
            logger.warning(
                "transfer leg failed: sip %s %s after %.0fs %s",
                err.sip_status_code,
                err.sip_status,
                time.monotonic() - started,
                sip_failure_hint(err.sip_status_code),
            )
            raise
        except Exception:
            self.failure = TransferFailure("provider_error")
            raise
        # Someone (or something) picked up. Now they must say yes within the deadline.
        logger.info("transfer leg answered after %.0fs", time.monotonic() - started)
        self._arm(self._settings.consult_seconds, "no_confirmation")

    # -- accepting -------------------------------------------------------

    def _on_consult_key(self, ev: Any) -> None:
        if getattr(ev, "digit", None) != "1" or self.done() or self._merged:
            return
        who = getattr(ev, "participant", None)
        if who is not None and getattr(who, "identity", None) != self._human_agent_identity:
            return
        logger.info("transfer accepted with a keypress")
        self._start_accept()

    def _start_accept(self) -> None:
        task = asyncio.get_running_loop().create_task(self._accept_by_key())
        self._background.add(task)
        task.add_done_callback(self._background.discard)

    async def _accept_by_key(self) -> None:
        # DTMF can arrive before the SIP API returns the answered leg.
        if self._human_agent_sess is None:
            await self._ready.wait()
        if self.done() or self._merged:
            return
        try:
            await self.connect_to_caller()
        except Exception:
            # _merge_calls has already ended the attempt with a failure.
            logger.exception("could not connect after the acceptance")

    # -- what the person says --------------------------------------------
    #
    # Accepting used to depend only on the screening model calling connect_to_caller.
    # On a live call (2026-12-18 13:15) the person said "oui" over the end of an 11 s
    # introduction and the model called decline_transfer: the line went dead on
    # someone who had said yes. The transcript is now checked in code as well.

    def _listen(self, consult: Any) -> None:
        on = getattr(consult, "on", None)
        if on is None:
            return
        on("agent_state_changed", self._on_assistant_state)
        on("user_state_changed", self._on_person_state)
        on("user_input_transcribed", self._on_person_words)

    def _on_assistant_state(self, ev: Any) -> None:
        speaking = getattr(ev, "new_state", None) == "speaking"
        if speaking and self._intro_at is None:
            self._intro_at = time.monotonic()
        self._assistant_speaking = speaking

    def _on_person_state(self, ev: Any) -> None:
        if getattr(ev, "new_state", None) == "speaking":
            self._speech_at = time.monotonic()
            self._speech_overlapped = self._assistant_speaking

    def _on_person_words(self, ev: Any) -> None:
        if not getattr(ev, "is_final", False) or self.done() or self._merged:
            return
        answer = recipient_answer(getattr(ev, "transcript", ""))
        if answer == "no":
            self._answer = "no"
            return
        if answer != "yes":
            return
        started = self._speech_at if self._speech_at is not None else time.monotonic()
        if self._intro_at is None or started < self._intro_at + INTRO_HEARD_SECONDS:
            logger.info("a yes before the introduction was heard; the assistant decides")
            return
        self._answer = "yes"
        if self._speech_overlapped:
            # Said over the assistant: maybe "oui... oui..." while listening. Remember
            # it; a decline_transfer from the model now connects instead.
            logger.info("the person said yes while the assistant was speaking")
            return
        logger.info("transfer accepted by voice")
        self._start_accept()

    @function_tool(flags=ToolFlag.IGNORE_ON_ENTER)
    async def decline_transfer(self, reason: str) -> str | None:
        """Handles the case when the human agent explicitly declines to connect to the caller.

        Args:
            reason: A short explanation of why the human agent declined to connect to the caller
        """
        if self.done() or self._merged:
            return None
        if self._answer == "yes":
            logger.info("decline overridden: the person said yes (%s)", reason[:80])
            await self.connect_to_caller()
            return None
        if self._answer != "no" and not self._asked_again:
            self._asked_again = True
            logger.info("decline without a clear no; asking once more (%s)", reason[:80])
            return ASK_AGAIN
        await super().decline_transfer(reason)
        return None

    async def _merge_calls(self) -> None:
        async with self._merge_lock:
            if self._merged:
                return
            self._merging = True
            try:
                await super()._merge_calls()
                self._merged = True
            except Exception:
                self._merging = False
                self._fail(TransferFailure("provider_error"), "could not connect the calls")
                raise
            finally:
                self._merging = False

    def _set_result(self, result: WarmTransferResult | Exception) -> None:
        if self.done():
            return
        self._disarm()
        if isinstance(result, Exception):
            if self.failure is None:
                self.failure = classify_tool_error(str(result))
        else:
            self.connected = True
            self.failure = None
        super()._set_result(result)
        self._ready.set()
        self._finished.set()
        if self.connected:
            # The parent switches the caller's audio back on for the model. Two people
            # are now talking; the model must not hear them or answer for them.
            with contextlib.suppress(Exception):
                self._set_io_enabled(False)

    def outcome(self) -> TransferOutcome:
        if self.connected:
            return TransferOutcome(True, mechanism="warm")
        return TransferOutcome(
            False, self.failure or TransferFailure("provider_error"), mechanism="warm"
        )


def delete_room_when_a_party_leaves(room: Any) -> None:
    """End the call for everyone once the caller or the contractor hangs up.

    LiveKit's own task installs the same hook after a screened transfer. It is needed
    when the contractor is dialed straight into the caller's room, because the room
    would otherwise stay open (and the other person's phone connected) until it times out.
    """

    def on_left(participant: Any) -> None:
        if participant.kind not in _PARTY_KINDS:
            return
        room.off("participant_disconnected", on_left)
        logger.info("a party left the connected call; ending it")
        get_job_context().delete_room(room_name=room.name)

    room.on("participant_disconnected", on_left)


_PARTY_KINDS = (
    rtc.ParticipantKind.PARTICIPANT_KIND_SIP,
    rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD,
    rtc.ParticipantKind.PARTICIPANT_KIND_CONNECTOR,
)


# -- fallbacks that do not need a screening conversation ------------------


def _ringing(request: Any, seconds: float) -> None:
    request.ringing_timeout.FromNanoseconds(int(seconds * 1e9))


async def refer_transfer(
    *, identity: str, number: str, settings: TransferSettings
) -> TransferOutcome:
    """Hand the caller over with a SIP REFER, and read what LiveKit says happened.

    Only a SUCCESSFUL status counts. LiveKit reports the transfer's final status even
    when no exception is raised, and the old code ignored it. A voicemail greeting still
    counts as an answer here; the warm transfer is the way to screen for that.

    `AGENT_TRANSFER_MODE=off` is final here too: no caller is ever handed off with a
    REFER when transfers are switched off, whatever line the business configured
    (the personal-contacts hand-off reaches this function directly).
    """
    if settings.mode == "off":
        logger.warning("SIP REFER skipped: transfers are off (%s)", settings.problem)
        return TransferOutcome(False, TransferFailure("unavailable"), "blind")
    job = get_job_context()
    request = api.TransferSIPParticipantRequest(
        room_name=job.room.name,
        participant_identity=identity,
        transfer_to=f"tel:{number}",
        play_dialtone=True,
    )
    _ringing(request, settings.ring_seconds)
    try:
        response = await job.api.sip.transfer_sip_participant(request)
    except api.SipCallError as err:
        return TransferOutcome(False, classify_sip_status(err.sip_status_code), "blind")
    except Exception:
        logger.exception("SIP REFER failed")
        return TransferOutcome(False, TransferFailure("provider_error"), "blind")

    status = api.SIPTransferStatus.Name(response.status)
    if status == "STS_TRANSFER_SUCCESSFUL":
        return TransferOutcome(True, mechanism="blind")
    reason = api.SIPTransferReason.Name(response.reason)
    logger.warning("SIP REFER did not complete: %s / %s", status, reason)
    sip_code = int(response.sip_status.code) if response.HasField("sip_status") else None
    if sip_code:
        failure = classify_sip_status(sip_code)
    elif reason == "STR_RINGING_TIMEOUT":
        failure = TransferFailure("no_answer")
    elif reason == "STR_REJECTED":
        failure = TransferFailure("declined")
    elif reason in ("STR_CALL_ENDED", "STR_CANCELED"):
        failure = TransferFailure("caller_left")
    else:
        failure = TransferFailure("provider_error")
    return TransferOutcome(False, failure, "blind")


async def bridge_without_screening(
    *, number: str, caller_id: str | None, settings: TransferSettings, dialtone: bool = True
) -> TransferOutcome:
    """Dial the contractor straight into the caller's room: a cold transfer
    (cold_transfer.py), or the rescue of a call whose model has died.

    Nobody screens the answer, so a voicemail greeting looks like a success. For a dead
    model that is still better than dead air; for a cold transfer the business chose it.
    """
    job = get_job_context()
    request = api.CreateSIPParticipantRequest(
        sip_trunk_id=settings.trunk_id,
        sip_call_to=number,
        room_name=job.room.name,
        participant_identity=BRIDGE_IDENTITY,
        wait_until_answered=True,
        play_dialtone=dialtone,
        sip_number=caller_id or None,
    )
    _ringing(request, settings.ring_seconds)
    try:
        await asyncio.wait_for(
            job.api.sip.create_sip_participant(request),
            timeout=settings.ring_seconds + REPORT_GRACE_SECONDS,
        )
    except api.SipCallError as err:
        logger.warning(
            "bridge failed: sip %s %s %s",
            err.sip_status_code,
            err.sip_status,
            sip_failure_hint(err.sip_status_code),
        )
        return TransferOutcome(False, classify_sip_status(err.sip_status_code), "bridge")
    except asyncio.TimeoutError:
        return TransferOutcome(False, TransferFailure("no_answer"), "bridge")
    except Exception:
        logger.exception("could not bridge the call")
        return TransferOutcome(False, TransferFailure("provider_error"), "bridge")
    return TransferOutcome(True, mechanism="bridge")
