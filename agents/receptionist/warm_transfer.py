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
from livekit.agents import Agent, AgentSession, StopResponse, get_job_context
from livekit.agents.beta.workflows import WarmTransferResult, WarmTransferTask
from livekit.agents.llm import ToolError, ToolFlag, function_tool
from livekit.agents.utils import is_given
from livekit.agents.voice import room_io

from routing import TransferTarget
from transfer import (
    ScreeningLines,
    TransferFailure,
    TransferOutcome,
    TransferSettings,
    classify_sip_status,
    sip_failure_hint,
    classify_tool_error,
    consult_instructions,
    is_recording,
    log_safe,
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
# introduction began, so "Oui ?" said while picking up never puts a caller through
# before the person has heard that a caller is waiting.
INTRO_HEARD_SECONDS = 2.0
INTRO_HEARD_SHARE = 0.55
# How fast the voice reads the fixed introduction, to know when its question starts.
SPOKEN_CHARS_PER_SECOND = 15.0
# Nothing heard this long after the introduction ended: ask once more.
SILENCE_ASK_AGAIN_SECONDS = 6.0
# The model's tool result when it tries to give up before the person has answered.
WAIT_FOR_ANSWER = (
    "Do not hang up: the person has not answered yet. Say nothing and wait for their answer."
)
ASKED_AGAIN = "The question was just asked again. Say nothing and wait for their answer."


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
        lines: ScreeningLines | None = None,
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
        self._lines = lines
        # What the screening conversation has heard, from its own events.
        self._intro_at: float | None = None  # the introduction started playing
        self._intro_done = False  # ...and has finished
        self._intro_seconds = 0.0  # its expected length
        self._assistant_speaking = False
        self._speech_at: float | None = None  # the person last started speaking
        self._answer: str | None = None  # last clear "yes" / "no" from the person
        self._answered = False  # the person said something after the introduction
        self._asked_again = False
        self._silence: asyncio.TimerHandle | None = None
        self._consult: Any = None  # the screening session the introduction was said on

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
        self._introduce(consult)

    def _introduce(self, consult: Any) -> None:
        """Say the fixed introduction the moment the line answers, whatever the person
        says while picking up. Never interrupted, so it is never cut into pieces."""
        if self._lines is None:
            # No fixed wording (older callers): the model introduces the call, never
            # over a reply already underway.
            self._intro_done = True
            if consult.agent_state == "listening" and consult.user_state != "speaking":
                consult.generate_reply(
                    instructions="Introduce the waiting call now. Ask the recipient to say yes "
                    "or press 1 to accept. Follow the screening instructions and language."
                )
            return
        self._consult = consult
        self._intro_at = time.monotonic()
        self._intro_seconds = len(self._lines.intro) / SPOKEN_CHARS_PER_SECOND
        handle = self._say(consult, self._lines.intro)
        if handle is None:
            self._intro_done = True
            return

        def finished(_: Any) -> None:
            self._intro_done = True
            self._watch_silence()

        add = getattr(handle, "add_done_callback", None)
        if add is not None:
            add(finished)
        else:
            finished(None)

    def _say(self, consult: Any, text: str) -> Any:
        try:
            return consult.say(text, allow_interruptions=False)
        except Exception:
            logger.warning("the screening line could not be spoken", exc_info=True)
            return None

    def _watch_silence(self) -> None:
        """The person said nothing after the question: ask once more, then the deadline
        (no_confirmation) ends the attempt."""
        if self._silence is not None:
            self._silence.cancel()
        self._silence = asyncio.get_running_loop().call_later(
            SILENCE_ASK_AGAIN_SECONDS, self._on_silence
        )

    def _on_silence(self) -> None:
        self._silence = None
        if self.done() or self._merged or self._merging or self._answered or self._asked_again:
            return
        logger.info("no answer after the introduction; asking once more")
        self._ask_again()

    def _ask_again(self) -> None:
        self._asked_again = True
        consult = self._consult or self._human_agent_sess
        if consult is not None and self._lines is not None:
            self._say(consult, self._lines.ask_again)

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

    async def _dial_human_agent(self) -> AgentSession:
        """LiveKit's own `_dial_human_agent` (1.8.10), with two changes:

        * the screening agent is a `_ScreeningAgent`, so code decides before the model
          may answer the person (the model once declined before anyone had spoken);
        * the assistant cannot be interrupted. With LiveKit's default, every "oui" or
          "allô" the person said paused its sentence and resumed it up to 2 s later:
          the person heard a voice cutting out between words. What they say is still
          transcribed and read by code (_on_person_words), so nothing is missed.
        """
        assert self._caller_room is not None
        job_ctx = get_job_context()
        ws_url = job_ctx._info.url
        human_agent_room_name = self._caller_room.name + "-human-agent"
        room = rtc.Room()
        token = (
            api.AccessToken()
            .with_identity(self._caller_room.local_participant.identity)
            .with_grants(
                api.VideoGrants(
                    room_join=True,
                    room=human_agent_room_name,
                    can_update_own_metadata=True,
                    can_publish=True,
                    can_subscribe=True,
                )
            )
            .with_kind("agent")
        ).to_jwt()

        agent_turn_handling = dict(self._turn_handling)
        agent_turn_handling["interruption"] = {
            **dict(agent_turn_handling.get("interruption") or {}),
            "enabled": False,
        }
        if is_given(self.turn_detection):
            agent_turn_handling["turn_detection"] = self.turn_detection
        session_turn_handling = dict(agent_turn_handling)
        if "turn_detection" not in session_turn_handling:
            caller_turn_detection = self.session.turn_detection
            if caller_turn_detection is not None:
                session_turn_handling["turn_detection"] = caller_turn_detection

        session_models = {
            name: value
            for name, value in (
                ("vad", self.session.vad),
                ("llm", self.session.llm),
                ("stt", self.session.stt),
                ("tts", self.session.tts),
            )
            if value is not None
        }
        human_agent_sess: AgentSession = AgentSession(
            **session_models, turn_handling=session_turn_handling
        )
        screener = _ScreeningAgent(
            self,
            instructions=self.instructions,
            turn_handling=agent_turn_handling,
            stt=self.stt,
            vad=self.vad,
            llm=self.llm,
            tts=self.tts,
            tools=self.tools,
            chat_ctx=self.chat_ctx,
        )
        try:
            await room.connect(ws_url, token)
            # Resume the caller conversation if the human agent hangs up.
            room.on("disconnected", self._on_human_agent_room_close)
            await human_agent_sess.start(
                agent=screener,
                room=room,
                room_options=room_io.RoomOptions(
                    close_on_disconnect=True,
                    delete_room_on_close=True,
                    participant_identity=self._human_agent_identity,
                ),
                record=False,
            )
            await self._originate_human_agent(
                room_name=human_agent_room_name,
                identity=self._human_agent_identity,
                room=room,
            )
        except BaseException:
            room.off("disconnected", self._on_human_agent_room_close)
            human_agent_sess.shutdown(drain=False)
            with contextlib.suppress(Exception):
                await room.disconnect()
            raise
        return human_agent_sess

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
    # Accepting used to depend on the screening model. On live calls it declined a person
    # who said "oui" over its introduction (2026-12-18 13:15), declined before anyone had
    # answered (13:59, 14:01), and a "oui" said while it was talking was only remembered,
    # so the caller waited 18 s more (14:01). Code now reads every final transcript:
    # a clear yes connects, a clear no declines, a recording ends the attempt; the model
    # only answers questions, and may not give up before the person has answered.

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

    def _on_person_words(self, ev: Any) -> None:
        if not getattr(ev, "is_final", False):
            return
        self._judge(getattr(ev, "transcript", ""))

    def _judge(self, text: str | None) -> str | None:
        """Act on what the person said, as soon as it is transcribed. Returns what was
        decided ("yes", "no", "recording"), or None when the model should answer."""
        if self.done() or self._merged or self._merging:
            return "done"
        if not (text or "").strip():
            return None
        started = self._speech_at if self._speech_at is not None else time.monotonic()
        # During the introduction, a yes counts once the person has heard that a caller
        # is waiting (past its first half); an early "oui" just means "I'm listening".
        heard_after = max(INTRO_HEARD_SECONDS, INTRO_HEARD_SHARE * self._intro_seconds)
        heard_intro = self._intro_done or (
            self._intro_at is not None and started >= self._intro_at + heard_after
        )
        if is_recording(text) and self._answer != "yes":
            logger.info("screening heard a recording: %r", log_safe(text))
            self.failure = TransferFailure("voicemail")
            self._set_result(ToolError("voicemail detected"))
            return "recording"
        answer = recipient_answer(text)
        logger.info(
            "screening heard %r -> %s%s",
            log_safe(text),
            answer or "unclear",
            "" if heard_intro else " (before the introduction was heard)",
        )
        if not heard_intro:
            return None
        self._answered = True
        if answer == "yes":
            self._answer = "yes"
            logger.info("transfer accepted by voice")
            self._start_accept()
            return "yes"
        if answer == "no":
            self._answer = "no"
            self._start_decline("the person said no")
            return "no"
        return None

    def model_may_reply(self, text: str | None) -> bool:
        """Called for each finished turn of the person: False when code has handled it, or
        while the introduction is still playing ("allô ?" needs no answer from the model)."""
        if self.done() or self._merged or self._merging:
            return False
        decided = self._judge(text) if self._answer is None else None
        if decided is not None:
            return False
        return self._intro_done

    def _start_decline(self, reason: str) -> None:
        task = asyncio.get_running_loop().create_task(self._decline(reason))
        self._background.add(task)
        task.add_done_callback(self._background.discard)

    async def _decline(self, reason: str) -> None:
        if self.done() or self._merged or self._merging:
            return
        logger.info("transfer declined by the person")
        await super().decline_transfer(reason)

    @function_tool(flags=ToolFlag.IGNORE_ON_ENTER)
    async def decline_transfer(self, reason: str) -> str | None:
        """Handles the case when the human agent explicitly declines to connect to the caller.

        Args:
            reason: A short explanation of why the human agent declined to connect to the caller
        """
        if self.done() or self._merged or self._merging:
            return None
        if self._answer == "yes":
            logger.info("decline overridden: the person said yes (%s)", reason[:80])
            await self.connect_to_caller()
            return None
        if self._answer != "no":
            if not self._answered:
                logger.info("decline before the person answered; waiting (%s)", reason[:80])
                return WAIT_FOR_ANSWER
            if not self._asked_again:
                logger.info("decline without a clear no; asking once more (%s)", reason[:80])
                self._ask_again()
                return ASKED_AGAIN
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
        if self._silence is not None:
            self._silence.cancel()
            self._silence = None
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


class _ScreeningAgent(Agent):
    """The assistant that talks to the person who picked up. Code reads each of their
    turns first (ScreenedTransfer.model_may_reply); the model answers only what code
    left open, such as "c'est à quel sujet ?"."""

    def __init__(self, screen: ScreenedTransfer, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self._screen = screen

    async def on_user_turn_completed(self, turn_ctx: Any, new_message: Any) -> None:
        if not self._screen.model_may_reply(getattr(new_message, "text_content", None)):
            raise StopResponse()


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
