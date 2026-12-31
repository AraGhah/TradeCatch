"""TradeCatch AI receptionist — LiveKit voice agent.

Calls arrive from the Twilio SIP trunk. For each call this agent:
  1. finds out which business number was dialed,
  2. fetches that business's rendered instructions, opening words and transfer
     lines from TradeCatch (so every company is configured in the TradeCatch UI,
     not here),
  3. greets in French ("Bonjour, ici Sophie de <business>. Comment puis-je vous
     aider ?"), then follows the language the caller speaks, in the same voice
     (language.py decides from what a speech-to-text stream hears; an explicit
     "in English, please" switches at once; there is no keypad menu),
  4. talks to the caller, books only through TradeCatch's calendar, and can
     really transfer the call,
  5. reports the finished call to TradeCatch, which sends the owner the usual
     summary and notifications.

Required environment (see .env.example): TRADECATCH_BASE_URL, TRADECATCH_OPS_SECRET.
LiveKit credentials are provided by LiveKit Cloud. Optional turn-taking and voice
tuning lives in tuning.py.

Voice: most calls use the realtime speech-to-speech model. A Receptionist Plus
business that cloned its owner's voice (and activated it) gets a speech-to-text ->
LLM -> ElevenLabs pipeline instead, because a speech-to-speech model cannot speak
with a custom voice. TradeCatch decides per call (`cfg["voice"]`, see voice.py);
if the cloned voice cannot be set up, or fails mid-call, the caller still gets an
answer in a standard voice.
"""

from __future__ import annotations

import asyncio
import contextlib
import functools
import logging
import os
import time
from typing import Any, Coroutine, Literal, Mapping

from dotenv import load_dotenv
from livekit import rtc
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    JobContext,
    RunContext,
    cli,
    function_tool,
    get_job_context,
    inference,
    room_io,
)
from livekit.agents.llm import FunctionTool, RealtimeModel, StopResponse, ToolError
from livekit.agents.llm.utils import build_legacy_openai_schema
from livekit.agents.voice.events import CloseReason
from livekit.plugins import ai_coustics

import phrases
from address import PART_LABELS, caller_objected
from call_record import CallRecord, FoundAppointment, TransferAttempt, is_e164
from calendar_sounds import CALENDAR_KINDS, CalendarSounds
from urgency import (
    EMERGENCY,
    EVACUATE_KINDS,
    LIFE_KINDS,
    STATED,
    classify as classify_urgency,
    danger_over,
    possible_danger,
)
from caller_policy import CallerPolicy, parse_caller_policy, say_exactly_instruction
from delivery import (
    DELIVERY_POLICY,
    MAX_BOOKING_CORRECTIONS,
    UNBOOKABLE_RULE,
    UNBOOKED_RULE,
    VOICE_BRIEF,
    WAITING_POLICY,
    claims_booking,
    progress_instruction,
    progress_line,
    progress_seconds,
)
from language import CallLanguage, Heard, Verdict, detection_enabled
from language_listener import start_listener
from latency import CallLatency, TurnTimer
from spoken_text import without_repeats
from persona import persona_policy, receptionist_name
from policy import SilencePolicy, asked_to_wait, check_in_seconds, only_filler
from slot_readback import slot_read_back
from routing import (
    TransferPlan,
    TransferTarget,
    call_id_from_room,
    caller_number,
    dialed_number,
    env_transfer_lines,
    own_transfer_leg,
    plan_transfer,
    transfer_permitted,
    with_env_lines,
)
from tool_results import (
    format_availability,
    format_booking,
    format_cancel,
    format_found,
    format_move,
    format_text,
    parse_appointments,
    parse_offers,
)
from tradecatch_api import TradeCatchClient
from transfer import (
    TransferFailure,
    TransferOutcome,
    TransferSettings,
    clean_fact,
    failure_message,
    format_event,
    hold_line,
    rounds_spent_message,
    safety_line,
    say_exactly,
    says_911,
    screening_lines,
    transfer_announcement,
    transfer_event,
    transfer_settings,
    with_business_settings,
)
from transfer_request import (
    accepts_offer,
    announces_transfer,
    asks_visit_or_person,
    caller_intent,
    cancels_request,
    offers_transfer,
    wants_person,
)
from vad_settings import describe as describe_vad, vad_load_options
from turn_patience import UNFINISHED_SECONDS, patience_enabled, least_wait_for, turn_state, wait_for
from tuning import (
    cascade_turn_handling,
    delegation_options,
    hang_up_tail_seconds,
    llm_priority,
    llm_reasoning,
    persona_voice_settings,
    turn_handling_from_env,
)
from voice import (
    VOICE_ENCODING,
    CustomVoice,
    backup_tts,
    call_voice,
    cascade_settings,
    delivery_settings,
    STT_LANGUAGES as STT_PIN_LANGUAGES,
    pin_stt_enabled,
    stt_extra,
    stt_language,
)
from address import keyterms
from cold_transfer import DirectTransfer
from warm_transfer import (
    ScreenedTransfer,
    bridge_without_screening,
    delete_room_when_a_party_leaves,
    refer_transfer,
)

logger = logging.getLogger("agent-tradecatch-receptionist")

load_dotenv(".env.local")

# Used only when TradeCatch cannot be reached. It must not promise anything the
# agent cannot do, and it offers no transfer (there is no vetted number to dial).
FALLBACK_INSTRUCTIONS = """You are the phone receptionist for a home-services contractor.
You are having technical difficulties and cannot look up the business's details.
Be brief, warm and polite. Collect the caller's name, callback number, address and the
reason for the call. Explain that delivery is unconfirmed and ask them to try again.
Never state prices, availability or hours, and never say anything is
booked or confirmed. If anyone is in danger, tell the caller to hang up and call 911.
Never say you will transfer the call: no transfer is available."""

RECHECK_INSTRUCTIONS = """The business settings were slow to load. Do not promise a transfer,
booking or delivery. If the caller asks to speak to a person, call transfer_to_human now to
check the line again before answering. For emergencies call transfer_emergency. If anyone is
in danger first tell them to hang up and call 911. Never ask for a destination number.
If the check fails, offer to take a message and explain that delivery is unconfirmed."""

# Appended to every business's instructions, after the backend's text, so the
# tool names and the rules are right even before the backend is redeployed.
TRANSFER_POLICY = """# HUMAN TRANSFERS (these rules override anything above about transfers)
* When the caller asks to SPEAK with a person now (a human, the owner, a manager, someone from \
the team, a department, "transfer me", "je veux parler à quelqu'un"), call transfer_to_human. \
Pass the department only if the caller named one that is offered. Call it at once: do not first \
ask why, ask for details, ask them to confirm, or try to keep the caller; the person is told \
what you already know.
* A specialist, technician, plumber or electrician is usually wanted AT THE HOUSE, not on the \
phone. "Send me a technician", "I need someone to come fix my tap", "prends rendez-vous pour un \
spécialiste": that is an appointment. Never transfer it; take the request and book the visit.
* If they only say they want one ("Je voudrais un spécialiste", "I'd like a technician") and \
nothing they said settles which, ask one short question before anything else, for example \
"Voulez-vous qu'un spécialiste se déplace chez vous, ou parler à quelqu'un maintenant?" / "Would \
you like someone to come to you, or to speak with someone now?" Then do what they answer. Do not \
ask when it is already clear, and never ask twice.
* For an emergency (gas smell, fire or smoke, carbon-monoxide alarm, flooding, sparking or \
burning electrical, no heat in freezing weather, injury), call transfer_emergency.
* If there is any danger to life (gas, fire, smoke, carbon monoxide, injury), first tell the \
caller to hang up and call 911 now, then call transfer_emergency. 911 is never a transfer \
destination: you cannot transfer anyone to 911.
* Never say or ask for a phone number to transfer to. The tools only ring the business's own \
configured lines; you cannot dial any other number.
* Saying you will transfer without calling the tool does nothing. The tool speaks the transfer \
announcement itself: after calling it, say nothing more unless it returns a failure.
* A transfer is only done when the tool says so. If it fails, the caller is still with you: \
never hang up on them. Say briefly that nobody could be reached, offer a callback, and make sure \
you have their name, callback number and the reason (and the address for an emergency). The team \
is notified automatically.
* When the caller wants to be called back (after a failed transfer, or because they ask for it), \
call request_callback with when it suits them. Never promise an exact time for the callback.
* Keep speaking the caller's current language for every word, including after a failed transfer."""

# Appended to every call's instructions: how to listen and take details. The tools
# enforce the same rules (record_details, book_appointment); this says how to sound.
CONVERSATION_POLICY = """# LISTENING AND TAKING DETAILS (these rules override anything above that conflicts)
* Let the caller finish. People pause while giving an address, a number or a postal code: \
wait for them; never cut in mid-sentence or finish their sentence for them.
* Callers often give several details at once ("Marie Tremblay, 1230 Saint-Denis, my water \
heater is leaking"). Take all of it, save it in one record_details call, and ask only for \
what is still missing. Each save makes the caller wait: never call record_details when they \
gave nothing new. Never ask again for something the caller already said or that is on \
file; if you are unsure of one part, ask about that part only ("Was that 1230 or 1320?").
* Never save in silence: the caller hears nothing while you do. When you call record_details, \
first say a few words that answer what they just said ("Enchantée, Marc." / "Ah, pas drôle, ça." \
/ "Perfect, Mark."), as text in that same reply, with no question in it. Ask your next question \
once the tool answers, without thanking or acknowledging again.
* A correction replaces only what was corrected. Acknowledge it in a few words and move on.
* Addresses: save exactly what you heard, part by part (number, street, unit, city, postal \
code). Never invent, guess or complete any part: if the caller did not say the city or \
the postal code, ask; do not assume the business's city. When the address is complete, read \
it back once in a natural way and ask if it is right. If one part is unclear, ask only for \
that part (spelling a street name or a postal code letter by letter is fine).
* Names: write the name as you heard it, with its usual spelling ("Josée" for a woman who \
says "Josée, comme le prénom de fille"). Spelled letters are hard to hear on a phone line: ask \
for a spelling at most once, and if it is still unclear, keep the most likely spelling, say it \
once and move on. Never ask about the same detail more than twice; after that, save it as \
heard (say so in message) and let the team confirm it.
* Before booking, sum up once, briefly: the name, the work and the day and time, and get a \
yes. Say the weekday and time ("jeudi à une heure", "Thursday at one"), even for tomorrow. The \
address was already read back. Confirm it again only if the caller corrects it.
* Never read out lists or field names. Adapt to what the caller says instead of following a \
fixed questionnaire.
* If a tool fails, say so in a few words ("Le système ne répond pas, je note tout et \
l'équipe vous confirme"), carry on, and never end the call because of it."""

# A caller can ask again after a failed transfer, but not forever: each round holds
# the caller for up to the whole transfer budget.
MAX_TRANSFER_ROUNDS = 2
# The caller asked for a person: how long the model has to call the transfer tool itself
# before code starts the transfer.
PERSON_REQUEST_GRACE_SECONDS = 0.0
# At most this long waiting for a lookup or backend run that may be the tool call.
PERSON_REQUEST_MAX_WAIT_SECONDS = 3.0
# The same sentence reaches the agent twice (final transcript, conversation item).
PERSON_REQUEST_DEDUPE_SECONDS = 8.0
# A yes counts as accepting the receptionist's offer of a transfer for this long.
TRANSFER_OFFER_SECONDS = 30.0
# "A visit, or speak with someone now?" is asked at most this often before the model's own
# reading of the answers is trusted: a check, never a wall between a caller and a person.
MAX_INTENT_QUESTIONS = 2
# How many of the caller's last lines may carry their request for a person: they can give a
# name or answer a question between asking and being transferred.
INTENT_LINES = 4
# The caller stops talking about this long before LiveKit says so: Silero's quiet period
# (min_silence_duration, LiveKit's default). The caller hears it as part of the wait.
VAD_SILENCE_SECONDS = 0.55
# The receptionist said "je vous transfère" itself: the tool call of that same reply gets
# this long to start before code starts the transfer it promised.
ANNOUNCED_TRANSFER_GRACE_SECONDS = 1.0
# ...and the hold line then only asks for a second, instead of announcing it twice.
ANNOUNCED_TRANSFER_RECENT_SECONDS = 10.0
# The caller described a danger: how long the model has to give the 911 advice and call
# transfer_emergency itself. It does both within a few seconds when it does them at all;
# in 8 of 48 emergencies it never made the call (measured 2026-12-28).
DANGER_GRACE_SECONDS = 6.0
# ...and at most this long while it is still speaking or a tool is still running.
DANGER_MAX_WAIT_SECONDS = 20.0
# What is known of the call is sent this long after the first news, then at most this
# often, so a server that dies mid-call does not take the caller's message with it.
DRAFT_FIRST_SECONDS = 2.0
DRAFT_EVERY_SECONDS = 20.0
# How long the process may live after a call: the report's own retries
# (tradecatch_api.REPORT_BUDGET_SECONDS), after the wait below. LiveKit's default is 10 s,
# which killed the report whenever TradeCatch took longer than that to come back.
SHUTDOWN_SECONDS = 180.0
# How long the report of a finished transferred conversation waits for the call's own.
REPORT_WAIT_SECONDS = 60.0
# How long the "please hold" line may take before ringing starts anyway.
HOLD_LINE_TIMEOUT_SECONDS = 10.0
# Every screening attempt uses the same side-room name and identity, and the previous
# room is deleted asynchronously. A short pause keeps a quick second attempt from
# joining a room that is still being torn down.
BETWEEN_ATTEMPTS_SECONDS = 1.5
# After a successful warm transfer this process stays only to hang up the second
# leg when either person leaves; this is the backstop if that never happens.
CONNECTED_JOB_MAX_SECONDS = 4 * 3600.0
# A reply in the wrong language is corrected at most this often: the correction is a
# standing rule, and repeating it every sentence would only clutter the model's context.
DRIFT_CORRECTION_SECONDS = 15.0
# Telltale words needed to call a reply still being spoken "in the wrong language".
DRIFT_MIN_HITS = 5
# One spoken request reaches the agent up to three times (the language listener, the
# voice model's final transcript, the conversation item).
LANGUAGE_REQUEST_DEDUPE_SECONDS = 8.0
# The language listener hears the caller's line, and on a speakerphone or a cellphone
# that line carries the agent's own voice back (2026-12-16: the opening's "How can I
# help you?" came back as 5 English words and decided the call). An utterance heard
# while the agent spoke, or this soon after, in the language the agent was speaking,
# may be that echo: it is not counted.
ECHO_TAIL_SECONDS = 1.5
# Echo starts after the agent does. The caller's own words, which the agent answers,
# started before it; their first transcript can still come back up to this long after
# the agent's reply began (the recogniser waits 0.4 s of quiet before it writes them).
ECHO_LEAD_SECONDS = 0.8
# After a switch, the next reply that is plainly in the old language is cut and redone.
# A reply already in the new language plays on: nothing correct is cut. Past this
# long, the standing rule alone is trusted.
SWITCH_WATCH_SECONDS = 15.0
# What the listener last heard the caller speak stays current this long: the voice
# model's transcript of the same words arrives later, and its tools run later still.
HEARD_FRESH_SECONDS = 20.0
# After an "away" event, this long for speech-to-text to report words still in flight.
QUIET_GRACE_SECONDS = 0.6
# Unanswered caller turns the agent is prompted to answer before the normal check-in.
MAX_UNANSWERED_NUDGES = 2
# A backend model run that never reports its end stops counting after this long.
BACKEND_RUN_MAX_SECONDS = 20.0
# The same availability question asked again within this long is answered from memory.
AVAILABILITY_REUSE_SECONDS = 45.0
# Every this many turns, what the caller already gave is restated to the model.
MEMO_EVERY_TURNS = 40
# The caller finished speaking and the agent has neither started thinking nor speaking
# after this long: the reply was lost (a stale check-in, a dropped response). Ask for it.
REPLY_WATCHDOG_SECONDS = 3.5
# How long after the caller stops their finished transcript can arrive.
TRANSCRIPT_LAG_SECONDS = 2.0
# How long a confirmation waits for the caller's "yes" to reach the transcript.
CONFIRM_WAIT_SECONDS = 1.5
# How far back book_appointment looks for the receptionist reading the day and time back:
# the summary, the caller's yes, and a "one moment" before the tool, with room to spare.
SLOT_READBACK_TURNS = 6


class _CodeRunContext:
    """What transfer_call needs from a tool's RunContext, for a transfer code starts.

    Code has no tool call: the floor is taken by interrupting the model first, and a
    screened transfer runs in place (`_transfer_from_code`) instead of as an AgentTask.
    """

    def __init__(self, session: Any) -> None:
        self.session = session

    @contextlib.asynccontextmanager
    async def foreground(self):
        yield self


class ReceptionistAgent(Agent):
    def __init__(
        self,
        *,
        cfg: dict[str, Any] | None,
        call: CallRecord,
        client: TradeCatchClient | None,
        sip_identity: str | None,
        transfers: TransferSettings | None = None,
        resumed_from: "ReceptionistAgent | None" = None,
    ) -> None:
        self._cfg: dict[str, Any] = cfg or {}
        self._has_config = cfg is not None
        self._name = receptionist_name(cfg)
        self._base_instructions = cfg["instructions"] if cfg else FALLBACK_INSTRUCTIONS
        self._call = call
        self._client = client
        self._sip_identity = sip_identity
        self._retry_config = bool(
            cfg is None and client and getattr(client, "config_retryable", False)
            and call.number and sip_identity
        )
        # The operator's transfer numbers for this line (AGENT_TRANSFER_NUMBERS).
        self._env_lines = env_transfer_lines(os.environ, call.number)
        if self._retry_config or (cfg is None and self._env_lines and sip_identity):
            self._base_instructions = RECHECK_INSTRUCTIONS
        self._transfer_settings = with_business_settings(
            transfers or transfer_settings(os.environ), cfg
        )
        self._transfer_rounds = 0
        # Emergencies among them: one is always allowed, whatever was tried before.
        self._emergency_rounds = 0
        # The danger being watched ("stated", "home" or "life", worst so far), since when, and
        # at which turn of the call: see _note_danger.
        self._danger_watched: str | None = None
        self._danger_at: float | None = None
        self._danger_turn = 0
        self._danger_repeated = False
        self._danger_over = False
        # An emergency transfer was asked for on this call, by the model or by code.
        self._emergency_taken_up = False
        # When a reply with the 911 advice was last written (it may still be playing).
        self._advised_911_at: float | None = None
        self.danger_grace = DANGER_GRACE_SECONDS
        self._active_transfer: ScreenedTransfer | DirectTransfer | None = None
        # When the caller last asked for a person out loud and no transfer has started yet.
        self._person_asked_at: float | None = None
        self.person_request_grace = PERSON_REQUEST_GRACE_SECONDS
        # True while code (not a tool call) runs a transfer: a screened transfer then
        # runs in place, since LiveKit can await its task only inside a tool call.
        self._transfer_from_code = False
        # When the receptionist last offered to put the caller through to a person.
        self._transfer_offered_at: float | None = None
        # Times the caller was asked "a visit, or someone on the phone?" (_intent_question).
        self._intent_questions = 0
        # How long a doubtful end of turn waits, chosen per utterance (turn_patience.py).
        self._turn_wait: tuple[float, float] | None = None
        self._shortest_wait = 0.0
        self._listening_words = -1
        self._reply_asks = False  # the reply being generated ends with a question
        self._reply_has_question = False  # ... or has one somewhere
        self._held_for_answer: tuple[str, int] | None = None
        self._waiting_for_answer = False
        self._longest_wait: float | None = None
        # When the caller last started talking, and when their words last came back.
        self._speech_started_at: float | None = None
        self._words_heard_at: float | None = None
        # When the receptionist last told the caller it was transferring them.
        self._transfer_announced_at: float | None = None
        # When a person took the call, for the length of their conversation.
        self._connected_at: float | None = None
        self._report_sent = asyncio.Event()
        # True once a person has the call. The process then stays alive only to end
        # the call when either side leaves.
        self._keep_job_alive = False

        self._lang = CallLanguage(
            phrases.enabled_languages(cfg),
            phrases.start_language(cfg),
            detect=detection_enabled(os.environ),
        )
        call.language = self._lang.language
        # The language the voice model was last told to speak; None = "whichever the caller speaks".
        # Always a language: the start language until the caller is heard (with a rule
        # that tells the model to follow the caller's own language from the first words).
        self._model_language: str | None = self._lang.language
        self._listener: asyncio.Task[Any] | None = None
        # When the caller last stopped talking, for the language-decision timing in the log.
        self._speech_ended_at: float | None = None
        self._drift_corrected_at: float | None = None
        # The last language the caller asked for out loud, and when: the same request
        # arrives twice (final transcript, then the conversation item).
        self._language_asked: tuple[str, float] | None = None
        # The language the listener last heard the caller speak (clear speech only), and when.
        self._heard_language: tuple[str, float] | None = None
        # When the agent last stopped speaking: its voice may still come back as echo.
        self._agent_quiet_at: float | None = None
        self._agent_speaking_since: float | None = None
        # A requested language, and when, until a reply in it (or not) has been heard.
        self._switch_watch: tuple[str, float] | None = None
        # The language whose "stay in it" rule the voice model has been given.
        self._settled_rule: str | None = None
        # A language rule held back while the voice model was mid-reply (see _apply_verdict).
        self._held_rule: str | None = None
        configured_wait, max_check_ins = phrases.silence_settings(cfg)
        self.check_in_seconds = check_in_seconds(configured_wait, os.environ)
        self._silence = SilencePolicy(max_check_ins)
        # 1.0 on a call; tests shorten the extra waits.
        self.patience_scale = 1.0
        # Bumped on every sound from either side: a pending wait that sees it move gives up.
        self._sound_count = 0
        # When gpt-live's backend model started the run it has not finished yet.
        self._backend_since: float | None = None
        self.progress_seconds = progress_seconds(os.environ)
        # The last availability question and its answer, and the one being asked now.
        self._availability_asked: tuple[tuple, float, str] | None = None
        self._availability_pending: tuple | None = None
        # When the caller last made any sound the call noticed (speech, interim words) and
        # when each side last finished a turn: an "away" event alone is not proof of silence.
        self._caller_active_at: float | None = None
        self._caller_turn_at: float | None = None
        self._agent_turn_at: float | None = None
        # Replies the agent was prompted for because the caller's answer went unanswered.
        self._unanswered_nudges = 0
        self.quiet_grace = QUIET_GRACE_SECONDS
        # The agent's state ("listening", "thinking", "speaking") and when it last started
        # to think or speak: the surest sign it is answering, before any transcript exists.
        self._agent_state = "initializing"
        self._stt_pinned: str | None = None  # the language the speech-to-text listens for
        self._agent_active_at: float | None = None
        # When the last "are you still there?" was asked: a check-in is not an answer.
        self._check_in_at: float | None = None
        # When a check-in was last actually said (its transcript arrived).
        self._check_in_spoken_at: float | None = None
        self.reply_watchdog_seconds = REPLY_WATCHDOG_SECONDS

        self._ctx: JobContext | None = None
        self._language_lock = asyncio.Lock()
        self._tasks: set[asyncio.Task[Any]] = set()
        self._busy = 0
        self._book_lock = asyncio.Lock()
        self._transferring = False
        self._closing = False
        # end_call refuses once while a request is incomplete, then lets the caller go.
        self._end_checked = False
        # A booking was started and is not made yet; "it's booked" said without one.
        self._booking_open = False
        self._booking_corrections = 0
        self._reported = False
        self._report_lock = asyncio.Lock()
        # The one report of this call, however many places ask for it (finish).
        self._report_task: asyncio.Task[None] | None = None
        self._draft_task: asyncio.Task[Any] | None = None
        self._draft_wanted = False
        self.draft_first = DRAFT_FIRST_SECONDS
        self.draft_every = DRAFT_EVERY_SECONDS
        # The reply gap the caller hears (stop talking -> first sound) and where the time
        # went, logged per turn without any of their words (latency.py).
        self._turn = TurnTimer()
        self._latency = CallLatency()
        # Set by the entrypoint: reopens this call on a backup voice when the session dies.
        self.resume: Any = None
        # Set by the entrypoint: soft mouse clicks during calendar lookups (one per call,
        # shared with a backup voice that takes the call over).
        self.calendar_sounds: CalendarSounds | None = (
            resumed_from.calendar_sounds if resumed_from is not None else None
        )
        self._resumed = resumed_from is not None
        # True once another agent took this call over: it, not this one, reports the call.
        self._handed_off = False
        history = None
        if resumed_from is not None:
            # Same call, same caller: keep the language, the checks already made and the
            # conversation, so nothing the caller said has to be said again.
            self._lang = resumed_from._lang
            self._model_language = None
            self._heard_language = resumed_from._heard_language
            self._language_asked = resumed_from._language_asked
            self._end_checked = resumed_from._end_checked
            self._booking_open = resumed_from._booking_open
            self._booking_corrections = resumed_from._booking_corrections
            self._transfer_rounds = resumed_from._transfer_rounds
            self._emergency_rounds = resumed_from._emergency_rounds
            self._danger_watched = resumed_from._danger_watched
            self._danger_at = resumed_from._danger_at
            self._danger_turn = resumed_from._danger_turn
            self._danger_repeated = resumed_from._danger_repeated
            self._danger_over = resumed_from._danger_over
            self._emergency_taken_up = resumed_from._emergency_taken_up
            self._advised_911_at = resumed_from._advised_911_at
            self._intent_questions = resumed_from._intent_questions
            self._silence = resumed_from._silence
            with contextlib.suppress(Exception):
                history = resumed_from.chat_ctx.copy(
                    exclude_function_call=True, exclude_instructions=True
                )

        if history is not None:
            super().__init__(
                instructions=self._instructions_for(self._lang.language),
                chat_ctx=history,
            )
        else:
            super().__init__(instructions=self._instructions_for(self._model_language))

    # -- wiring ---------------------------------------------------------

    def attach(self, session: AgentSession, ctx: JobContext) -> None:
        """Subscribe to the call's events. Call before session.start()."""
        session.on("user_state_changed", self._on_user_state)
        session.on("agent_state_changed", self._on_agent_state)
        session.on("metrics_collected", self._on_metrics)
        session.on("conversation_item_added", self._on_item)
        session.on("user_input_transcribed", self._on_transcribed)
        session.on("function_tools_executed", self._on_tools_done)
        session.on("close", self._on_close)
        session.on("error", lambda ev: logger.error("session error: %s", type(ev.error).__name__))
        self._ctx = ctx

    def _instructions_for(self, language: str | None) -> str:
        parts = [VOICE_BRIEF, self._base_instructions]
        if self._has_config:
            parts.append(TRANSFER_POLICY)
            parts.append(CONVERSATION_POLICY)
        parts.append(persona_policy(self._name))
        parts.append(DELIVERY_POLICY)
        parts.append(WAITING_POLICY)
        parts.append(
            phrases.language_directive(
                language, detecting=self._lang.detecting, confirmed=self._lang.decided
            )
        )
        return "\n\n".join(parts)

    def _spawn(self, work: Coroutine[Any, Any, Any]) -> asyncio.Task[Any]:
        task = asyncio.create_task(work)
        self._tasks.add(task)

        def done(t: asyncio.Task[Any]) -> None:
            self._tasks.discard(t)
            if not t.cancelled() and t.exception() is not None:
                logger.error("background task failed", exc_info=t.exception())

        task.add_done_callback(done)
        return task

    @contextlib.asynccontextmanager
    async def _working(self, context: Any = None, kind: str = "other"):
        """A tool is waiting on TradeCatch: silence now is not the caller's. A wait that
        drags gets one short spoken update."""
        self._busy += 1
        update: asyncio.Task[Any] | None = None
        filler: Any = None
        # Soft mouse clicks while the calendar is really being read; stopped in `finally`,
        # so a result, an error and an interruption (cancellation) all end them at once.
        sounds = self.calendar_sounds if kind in CALENDAR_KINDS else None
        if sounds is not None:
            sounds.begin()
        try:
            if self.progress_seconds > 0:
                if self._duplex() is not None:
                    update = self._spawn(self._progress_update(kind))
                else:
                    # The speech-to-text pipeline: LiveKit's own filler for a running tool.
                    with_filler = getattr(context, "with_filler", None)
                    if callable(with_filler) and getattr(self.session, "tts", None) is not None:
                        filler = with_filler(
                            progress_line(kind, self._call.language),
                            delay=self.progress_seconds,
                            max_steps=1,
                        )
                        await filler.__aenter__()
            yield
        finally:
            if sounds is not None:
                sounds.end()
            self._busy -= 1
            if update is not None:
                update.cancel()
            if filler is not None:
                with contextlib.suppress(Exception):
                    await filler.__aexit__(None, None, None)
            with contextlib.suppress(Exception):
                self.session.reset_away_timer()

    def _duplex(self) -> Any:
        """gpt-live's own session, or None on any other voice path."""
        try:
            return self.duplex_session
        except Exception:
            return None

    async def _progress_update(self, kind: str) -> None:
        """One "still checking" for a slow lookup. Sent as commentary, which gpt-live
        speaks while the tool runs; a queued reply would only play after its result."""
        await asyncio.sleep(self.progress_seconds)
        if self._busy <= 0 or self._closing or self._transferring:
            return
        if getattr(self.session, "user_state", None) == "speaking":
            return
        append = getattr(self._duplex(), "append_commentary", None)
        if not callable(append):
            return
        logger.info("a lookup is taking long; giving one update (%s)", kind)
        try:
            append(progress_instruction(progress_line(kind, self._call.language)))
        except Exception:
            logger.exception("could not give a progress update")

    def _watch_backend(self) -> None:
        """Follow gpt-live's backend model: while it works on a request the caller is
        waiting for us, although no tool of ours is running yet."""
        on = getattr(self._duplex(), "on", None)
        if callable(on):
            on("openai_server_event_received", self._on_server_event)

    def _on_server_event(self, event: Any) -> None:
        if not isinstance(event, Mapping):
            return
        kind = event.get("type")
        if kind == "session.delegation.created":
            self._backend_since = time.monotonic()
            return
        if kind != "response.event":
            return
        inner = event.get("event")
        step = inner.get("type") if isinstance(inner, Mapping) else None
        if step == "response.created":
            self._backend_since = time.monotonic()
        elif step in ("response.completed", "response.failed", "response.incomplete"):
            self._backend_since = None
            self._sound_count += 1
            with contextlib.suppress(Exception):
                self.session.reset_away_timer()  # the answer is about to be spoken

    async def on_user_turn_completed(self, turn_ctx: Any, new_message: Any) -> None:
        """No model reply while a transfer is starting or connected: the fixed
        announcement is the only thing the caller hears, never a second improvised one
        ("je vais vous transférer...") from the model answering the same request."""
        if self._transferring or self._keep_job_alive:
            raise StopResponse()

    def _operation_pending(self) -> bool:
        """A lookup, a booking or the backend model is still working for the caller."""
        if self._busy > 0:
            return True
        since = self._backend_since
        return since is not None and time.monotonic() - since < BACKEND_RUN_MAX_SECONDS

    # -- opening and language ------------------------------------------

    async def on_enter(self) -> None:
        """Greet in the start language (French on a bilingual line); the caller's own words
        then decide whether the call carries on in English."""
        self._watch_reconnects()
        self._watch_backend()
        if self._resumed:
            # The caller was mid-conversation: no greeting, pick up where it stopped.
            language = self._lang.language
            self._model_language = language
            if self._lang.decided:
                self._pin_voice(language)
            self.session.generate_reply(
                instructions=phrases.resume_instruction(language, self._call.on_file(self._call.language)),
                allow_interruptions=True,
            )
            if self._danger_at is not None and not self._emergency_taken_up:
                # The voice died while a danger was being handled: keep watching it.
                self._spawn(self._answer_danger(self._danger_at))
            return
        # The opening is in the start language: the voice says it with that language's
        # pronunciation, and the speech-to-text keeps listening for both.
        self._pin_voice(self._lang.language, stt_too=self._lang.decided)
        self.session.generate_reply(
            instructions=phrases.opening_instruction(self._cfg or None),
            allow_interruptions=True,
        )

    def _watch_reconnects(self) -> None:
        """A dropped realtime connection is reopened from the recent conversation only
        (the oldest turns are cut), which is how a receptionist "forgets" a name or an
        address given early in a long call. Restate what is on file when that happens."""
        for name in ("duplex_session", "realtime_llm_session"):
            try:
                live = getattr(self, name)
            except Exception:
                continue
            on = getattr(live, "on", None)
            if callable(on):
                on("session_reconnected", lambda *_: self._spawn(self._remember_details("reconnected")))
                return

    async def _remember_details(self, why: str) -> None:
        if self._closing or self._transferring or self._keep_job_alive:
            return
        known = self._call.on_file(self._call.language)
        if known.startswith("Nothing"):
            return
        logger.info("restating the caller's details to the voice model (%s)", why)
        try:
            chat_ctx = self.chat_ctx.copy()
            chat_ctx.add_message(role="system", content=phrases.memo_update(known))
            await self.update_chat_ctx(chat_ctx)
        except Exception:
            logger.exception("could not restate the caller's details")

    def start_language_detection(self, participant: Any) -> None:
        """Listen to the caller for the language they speak. Never raises; the call goes on without it."""
        if not self._lang.detecting:
            logger.info("automatic language detection is off for this call")
            return
        self._listener = start_listener(
            participant=participant,
            on_heard=self._on_heard,
            on_failed=self._on_listener_failed,
            environ=os.environ,
            spawn=self._spawn,
            on_request=self._on_listener_request,
        )

    def _on_heard(self, heard: Heard) -> None:
        """One utterance of the caller, as a language and a size. Never the words."""
        if self._transferring or self._keep_job_alive or self._closing:
            return
        evidence = self._lang.evidence(heard)
        heard_as = (
            f"{heard.language or 'unknown'}, words {heard.text_language or 'unclear'}"
            f" ({heard.words} words, confidence "
            + ("n/a" if heard.confidence is None else f"{heard.confidence:.2f}")
            + ")"
        )
        if self._maybe_echo(evidence.language, heard.started_at):
            logger.info("caller language heard: %s -> ignored, the agent was speaking it", heard_as)
            return
        if evidence.language is not None and evidence.clear and not self._contradicts_request(evidence.language):
            self._heard_language = (evidence.language, time.monotonic())
        verdict = self._lang.observe(heard)
        logger.info(
            "caller language heard: %s%s",
            heard_as,
            f" -> {verdict.action} {verdict.language or ''} [{verdict.reason}]" if verdict else "",
        )
        if verdict is not None:
            missed = self._missed_words(evidence.language, evidence.clear)
            self._spawn(self._apply_verdict(verdict))
            if missed and verdict.action in ("set", "switch"):
                self._spawn(self._answer_missed(evidence.language))
        elif self._lang.detecting and self._lang.settled and self._settled_rule != self._lang.language:
            # Settled without a change (a French call that stays French): the voice model
            # still has its opening rule, "reply in the language the caller speaks".
            if not self._hold_rule(self._lang.language):
                self._spawn(self._set_language(self._lang.language))
        elif (
            self._lang.detecting
            and self._lang.decided
            and self._model_language != self._lang.language
        ):
            # The voice model refused the last language rule: try again with this utterance.
            self._spawn(self._set_language(self._lang.language))

    def _missed_words(self, language: str | None, clear: bool) -> bool:
        """The caller spoke a language the pinned speech-to-text was not listening for, and
        none of it came back. On 2026-12-28 16:40 a whole French sentence was lost this way
        after an English "how are you", and the caller waited ten seconds before "Allô"."""
        started = self._speech_started_at
        return (
            clear
            and language is not None
            and self._stt_pinned is not None
            and self._stt_pinned != language
            and started is not None
            and (self._words_heard_at is None or self._words_heard_at < started)
            and self._agent_state not in ("speaking", "thinking")
        )

    async def _answer_missed(self, language: str) -> None:
        """Say at once, in their language, that it was not heard. Runs after the switch."""
        since = self._speech_started_at
        await self._set_language(language)
        if self._closing or self._transferring or self._keep_job_alive:
            return
        if self._speech_started_at != since or self._agent_state in ("speaking", "thinking"):
            return  # they carried on, or are being answered
        if self._words_heard_at is not None and since is not None and self._words_heard_at >= since:
            return  # the words came back after all
        if getattr(self.session, "user_state", None) == "speaking":
            return
        logger.warning("the caller's words were lost to a language change; asking them again")
        self.session.generate_reply(
            instructions=phrases.missed_words_instruction(language), allow_interruptions=True
        )

    def _maybe_echo(self, language: str | None, started_at: float | None) -> bool:
        """Heard in the language the agent is speaking, and begun while it spoke or just
        after: possibly the agent's own voice coming back on the caller's line. Such an
        utterance can only confirm the language already spoken, so dropping it loses
        nothing a caller would notice, while counting it once moved a call to English.
        The caller's own words, which the agent is answering, began before its reply
        and are kept. Unknown timing is never echo."""
        if started_at is None or language is None or language != self._model_language:
            return False
        since = self._agent_speaking_since
        if since is None or started_at < since + ECHO_LEAD_SECONDS:
            return False
        if self._agent_state == "speaking":
            return True
        quiet = self._agent_quiet_at
        return quiet is not None and quiet >= since and started_at <= quiet + ECHO_TAIL_SECONDS

    def _contradicts_request(self, language: str) -> bool:
        """The caller just asked for another language, in words of this one ("can we
        speak French?"): that sentence is not them choosing English."""
        asked = self._language_asked
        return (
            asked is not None
            and asked[0] != language
            and time.monotonic() - asked[1] < LANGUAGE_REQUEST_DEDUPE_SECONDS
        )

    def _recent_caller_language(self) -> str | None:
        """The language the listener last heard the caller speak clearly, if recent."""
        heard = self._heard_language
        if heard is None or time.monotonic() - heard[1] > HEARD_FRESH_SECONDS:
            return None
        return heard[0]

    def _on_listener_request(self, wanted: str) -> None:
        """The listener heard the caller ask for a language: switch before the voice
        model's own transcript of it has even arrived."""
        self._request_language(wanted, "listener")

    def _on_listener_failed(self, why: str) -> None:
        logger.warning("automatic language detection stopped: %s", why)
        verdict = self._lang.fail()
        if verdict is not None:
            self._spawn(self._apply_verdict(verdict))

    async def _apply_verdict(self, verdict: Verdict) -> None:
        if self._closing:
            return
        since = (
            f"{time.monotonic() - self._speech_ended_at:.2f}s after the caller stopped"
            if self._speech_ended_at is not None
            else "timing unknown"
        )
        logger.info(
            "language decision: %s %s [%s] after %d utterances, %s",
            verdict.action,
            verdict.language or "-",
            verdict.reason,
            verdict.heard,
            since,
        )
        if verdict.action in ("set", "switch") and verdict.language:
            if self._hold_rule(verdict.language):
                return
            await self._set_language(verdict.language)
        elif verdict.action == "fallback":
            if verdict.reason == "no_answer" and verdict.language:
                await self._set_language(verdict.language)
            else:
                await self._tell_model(
                    phrases.detection_unavailable_update(),
                    self._instructions_for(self._model_language),
                )

    def _hold_rule(self, language: str) -> bool:
        """Hold a rule that came from the caller's own speech until the reply under way
        ends. gpt-live takes a rule mid-reply by starting that reply over (debugger call,
        2026-12-16: "Sure, no problem." said twice), and holding it costs nothing: the
        model is already answering in the language the caller just spoke, and the rule is
        in place before their next turn. A caller's explicit request is never held."""
        if (
            not self._instructions_are_fixed()
            or self._agent_state not in ("speaking", "thinking")
            or self._rule_in_place(language)
        ):
            return False
        self._held_rule = language
        logger.info("language rule for %s held until the current reply ends", language)
        return True

    def _rule_in_place(self, language: str) -> bool:
        """The voice model already has the rule it needs for this language. A call still
        in its start language needs no update until that language is settled."""
        if language != self._model_language:
            return False
        return not self._lang.settled or self._settled_rule == language

    def _instructions_are_fixed(self) -> bool:
        """gpt-live refuses new instructions once the session has started."""
        capabilities = getattr(getattr(self.session, "llm", None), "capabilities", None)
        return getattr(capabilities, "mutable_instructions", True) is False

    async def _tell_model(self, rule: str, instructions: str) -> bool:
        """Give the voice model a standing rule: as a system message when its
        instructions are fixed, else by replacing them. True if it went through."""
        try:
            if self._instructions_are_fixed():
                # A system message reaches gpt-live as a standing rule (append_instructions).
                chat_ctx = self.chat_ctx.copy()
                chat_ctx.add_message(role="system", content=rule)
                await self.update_chat_ctx(chat_ctx)
            else:
                await self.update_instructions(instructions)
            return True
        except Exception:
            logger.exception("could not update the voice model's language rule")
            return False

    def _pin_voice(self, language: str, *, stt_too: bool = True) -> None:
        """The ElevenLabs voice (the owner's clone) pronounces the call's language, and
        its speech-to-text listens for that language only (better on addresses).
        `stt_too=False` pins the voice alone: the opening is said in French, but an
        English caller's first words must still be understood."""
        stt = getattr(self.session, "stt", None) if stt_too else None
        if stt is not None and pin_stt_enabled(os.environ):
            # A fallback chain has no options of its own: pin each model in it.
            for model in getattr(stt, "_stt_instances", None) or [stt]:
                try:
                    model.update_options(language=stt_language(language))
                except Exception:
                    logger.exception("could not pin the speech-to-text language")
                    break
            else:
                self._stt_pinned = language
                logger.info("speech-to-text pinned to %s", stt_language(language))
        tts = getattr(self.session, "tts", None)
        if tts is None:
            return  # the realtime voice speaks whatever language its rule says
        try:
            if pin_voice_language(tts, language):
                logger.info("voice pronunciation pinned to %s", language)
        except Exception:
            logger.exception("could not pin the voice's language")

    async def _set_language(self, language: str) -> None:
        self._held_rule = None
        async with self._language_lock:
            if language != self._lang.language:
                return
            self._call.language = language
            self._pin_voice(language)
            if self._rule_in_place(language):
                return
            if await self._tell_model(
                phrases.language_update(language), self._instructions_for(language)
            ):
                self._model_language = language
                self._settled_rule = language
                logger.info("language rule sent to the voice model: %s", language)

    # -- session events -------------------------------------------------

    def _on_agent_state(self, ev: Any) -> None:
        if self._agent_state == "speaking" and ev.new_state != "speaking":
            self._agent_quiet_at = time.monotonic()
        elif ev.new_state == "speaking" and self._agent_state != "speaking":
            self._agent_speaking_since = time.monotonic()
        self._agent_state = ev.new_state
        held = self._held_rule
        if held is not None and ev.new_state not in ("speaking", "thinking"):
            self._held_rule = None
            if held == self._lang.language and not self._closing:
                self._spawn(self._set_language(held))
        if ev.new_state == "speaking":
            self._sound_count += 1
        if ev.new_state in ("speaking", "thinking"):
            self._agent_active_at = time.monotonic()
        if ev.new_state != "speaking":
            return
        record = self._turn.agent_spoke(time.monotonic())
        if record is None:
            return
        self._latency.add(record)
        logger.info(record.line())

    def _on_metrics(self, ev: Any) -> None:
        metrics = getattr(ev, "metrics", None)
        if self._turn.add(metrics) is None:
            return
        logger.info(
            "backend run: %s reasoning tokens, %s output tokens",
            getattr(metrics, "reasoning_tokens", "?"),
            getattr(metrics, "completion_tokens", "?"),
        )

    def _on_user_state(self, ev: Any) -> None:
        if getattr(ev, "old_state", None) == "speaking" and ev.new_state != "speaking":
            now = time.monotonic()
            self._turn.caller_stopped(now - self._vad_silence())
            self._speech_ended_at = now
        if ev.new_state == "speaking":
            self._speech_started_at = time.monotonic()
            self._turn.caller_spoke()
            self._caller_activity()
        elif ev.new_state == "away" and not self._closing:
            self._spawn(self._on_quiet())

    def _vad_silence(self) -> float:
        """How long the caller had already been quiet when LiveKit reported it. Only the
        speech-to-text pipeline runs our voice-activity detection."""
        if getattr(self.session, "stt", None) is None:
            return 0.0
        return vad_load_options(os.environ).get("min_silence_duration", VAD_SILENCE_SECONDS)

    def _set_turn_wait(self, text: str) -> None:
        """Speech-to-text pipeline: how long to wait before answering, by what was said.
        LiveKit hands us the transcript before it decides, so what was just
        said chooses the wait for this very turn."""
        if getattr(self.session, "stt", None) is None or not patience_enabled(os.environ):
            return
        try:
            endpointing = self.session.options.endpointing
            if endpointing.get("mode", "fixed") != "fixed":
                return  # the operator chose a learned delay: leave it alone
            if self._longest_wait is None:
                self._longest_wait = float(endpointing.get("max_delay", UNFINISHED_SECONDS))
                self._shortest_wait = float(endpointing.get("min_delay", 0.0))
            state = turn_state(text, self._last_line("agent"))
            shortest = least_wait_for(state, self._shortest_wait, self._longest_wait)
            wait = (shortest, max(wait_for(state, self._longest_wait), shortest))
            if wait != self._turn_wait:
                self.session.update_options(
                    endpointing_opts={"min_delay": wait[0], "max_delay": wait[1]}
                )
                self._turn_wait = wait
        except Exception:
            logger.exception("could not set how long to wait for the caller")

    def _caller_activity(self) -> None:
        self._sound_count += 1
        self._caller_active_at = time.monotonic()
        self._silence.on_activity()
        self._unanswered_nudges = 0

    def _on_transcribed(self, ev: Any) -> None:
        """Speech-to-text heard the caller. With the realtime voice this is the surest
        sign they are talking: its "speaking" state only starts once words come back."""
        text = (getattr(ev, "transcript", "") or "").strip()
        if not text or self._closing:
            return
        self._caller_activity()
        self._words_heard_at = time.monotonic()
        if not getattr(ev, "is_final", False):
            self._call.pending_caller_text = text[:600]
            return
        self._set_turn_wait(text)
        self._pin_stt_early(text, getattr(ev, "language", None))
        self._honor_language_request(text)
        self._note_danger(text)
        self._honor_person_request(text)

    def _is_emergency(self) -> bool:
        """The caller described a danger, or a tool said so. The caller's own words count
        on their own: a tool the model forgot to call must not cost them the emergency line."""
        return self._call.emergency or self._call.urgency.level == EMERGENCY

    def _note_danger(self, text: str | None) -> None:
        """The caller described a danger: make sure they hear the 911 advice and that the
        emergency line rings, whatever the model does (_answer_danger).

        Watched once per call, again when it turns out worse ("it's an emergency", then a
        flood, then sparks), and once more when it is described again after the
        receptionist's answer ("no, it won't stop!").
        """
        heard = classify_urgency(text)
        kind = heard.kind if heard is not None else None
        if kind is None:
            if danger_over(text):
                self._danger_over = True
            return
        self._call.urgency.hear(text)
        if self._closing or self._keep_job_alive or self._emergency_taken_up:
            return
        now = time.monotonic()
        level = "life" if kind in LIFE_KINDS else "stated" if kind == STATED else "home"
        rank = {None: 0, "stated": 1, "home": 2, "life": 3}
        if level == "life" and self._danger_watched == "life":
            return
        if rank[level] <= rank[self._danger_watched]:
            if self._danger_repeated or not self._answered_danger():
                return
            self._danger_repeated = True
        self._danger_over = danger_over(text)
        if rank[level] > rank[self._danger_watched]:
            self._danger_watched = level
        self._danger_at = now
        self._danger_turn = self._call.turns_total
        logger.info("the caller described a danger (%s)", kind)
        self._spawn(self._answer_danger(now))

    def _answered_danger(self) -> bool:
        """The receptionist said something since the danger was described."""
        return bool(self._call.agent_lines(since=self._danger_turn))

    def _told_911(self, *, written: bool = False) -> bool:
        """The caller was told about 911 since describing the danger. `written`: a reply
        still being spoken counts too."""
        if any(says_911(line) for line in self._call.agent_lines(since=self._danger_turn)):
            return True
        return (
            written
            and self._danger_at is not None
            and self._advised_911_at is not None
            and self._advised_911_at >= self._danger_at
        )

    def _safety_line_due(self) -> str:
        """The fixed 911 sentence when the caller still has to hear it, else ""."""
        if self._danger_at is None or self._told_911(written=True):
            return ""
        return safety_line(
            self._call.language, leave=self._call.urgency.kind in EVACUATE_KINDS
        )

    def _emergency_line_ready(self) -> bool:
        """An emergency transfer started now would really ring a line."""
        if not self._sip_identity or self._transfer_settings.mode == "off":
            return False
        cfg = with_env_lines(self._cfg if self._has_config else None, self._env_lines)
        if not cfg:
            return self._retry_config
        plan = plan_transfer(
            cfg, "emergency", business_number=self._call.number, caller=self._call.from_e164
        )
        return bool(plan.targets)

    async def _answer_danger(self, noted_at: float) -> None:
        """The model gets a moment to give the 911 advice and call transfer_emergency; then
        code does what is still missing.

        A danger to people always gets both. A danger to the home (water, no heat) is the
        model's to judge once it has answered: a leak that stops when the water is shut
        off is no emergency. Code steps in for it only when nothing was answered, or when
        the caller describes it again after the answer.
        """
        await asyncio.sleep(self.danger_grace)
        waited = self.danger_grace
        while self._transferring or (
            waited < DANGER_MAX_WAIT_SECONDS
            and (
                self._agent_state in ("speaking", "thinking")
                or self._operation_pending()
                or getattr(self.session, "user_state", None) == "speaking"
            )
        ):
            await asyncio.sleep(0.25)
            waited += 0.25
        if (
            self._danger_at != noted_at
            or self._closing
            or self._keep_job_alive
            or self._emergency_taken_up
            or not self._caller_present()
        ):
            return
        if self._danger_watched != "life" and (
            self._danger_over or (self._answered_danger() and not self._danger_repeated)
        ):
            return
        if self._told_911() and not self._emergency_line_ready():
            return  # told what to do, and there is no line to ring: the model takes the callback
        logger.warning("the caller described a danger and the model did not act on it; acting")
        with contextlib.suppress(Exception):
            await self.session.interrupt()
        if not self._emergency_line_ready():
            # No transfer will announce anything: say the 911 sentence on its own.
            due = self._safety_line_due()
            if due:
                await self._say_fixed(due)
        if self._transferring or self._closing or self._emergency_taken_up:
            return
        await self._transfer_by_code("emergency")

    def _honor_language_request(self, text: str | None) -> None:
        """The caller asked out loud for the other language ("in English please",
        "parlez-vous anglais?"): switch now, in code. Waiting for the model to call
        set_language (through the slow backend) or for several sentences of detected
        speech left callers answered in the old language."""
        wanted = phrases.language_request(text)
        if wanted is not None:
            self._request_language(wanted, "transcript")

    def _honor_person_request(self, text: str | None) -> None:
        """The caller asked for a person ("je veux parler à quelqu'un", "transfer me"):
        make sure a transfer starts now, whatever the model says instead."""
        if cancels_request(text):
            self._person_asked_at = None
            return
        if self._closing or self._transferring or self._keep_job_alive:
            return
        if self._has_config and not transfer_permitted(self._cfg):
            # The plan has no live transfer: the model already offers a callback
            # (its instructions say so). Starting a transfer from code would only
            # cut that answer off to say the same thing again.
            return
        now = time.monotonic()
        offered = self._transfer_offered_at
        # "Voulez-vous que je vous transfère ?" "Oui." is a request too, and is not asked
        # again: the receptionist already asked once.
        confirmed = (
            offered is not None
            and now - offered < TRANSFER_OFFER_SECONDS
            and accepts_offer(text)
        )
        if not self._sip_identity or not (confirmed or wants_person(text)):
            return
        asked = self._person_asked_at
        if asked is not None and now - asked < PERSON_REQUEST_DEDUPE_SECONDS:
            return
        self._person_asked_at = now
        logger.info("caller asked for a person")
        self._spawn(self._ensure_transfer(now))

    def _honor_transfer_announcement(self, text: str | None) -> None:
        """The receptionist said "je vous transfère" (a statement, not an offer): the
        transfer must happen. On 2026-12-18 15:10 the model said "Bien sûr, je vous
        transfère à quelqu'un de l'équipe." for a garbled request it did not act on, and the
        caller waited in silence until they hung up."""
        if not announces_transfer(text):
            return
        if self._intent_question() is not None:
            # Announced for a caller who asked for a technician's visit, or may have: the
            # promise was the model's misunderstanding, not something to carry out.
            logger.warning("the receptionist announced a transfer nobody asked for; not starting it")
            self.session.generate_reply(
                instructions=self._ask_intent() or "", allow_interruptions=True
            )
            return
        now = time.monotonic()
        self._transfer_announced_at = now
        if self._closing or self._transferring or self._keep_job_alive or not self._sip_identity:
            return
        asked = self._person_asked_at
        if asked is not None and now - asked < PERSON_REQUEST_DEDUPE_SECONDS:
            return  # a request of the caller's is already being honored
        self._person_asked_at = now
        logger.info("the receptionist announced a transfer")
        self._spawn(self._ensure_transfer(now, grace=ANNOUNCED_TRANSFER_GRACE_SECONDS))

    def _intent_question(self) -> str | None:
        """"visit" or "unclear" when the caller's own words do not ask for a person on the
        phone; None when a transfer may start. Reads their last few lines, newest first."""
        if self._is_emergency() or self._transfer_rounds > 0:
            return None  # an emergency, or a request already honored once
        lines = [line for line in self._call.caller_lines() if (line or "").strip()]
        if not lines:
            return None  # nothing was transcribed: the voice model heard more than we did
        offered = self._transfer_offered_at
        if (
            offered is not None
            and time.monotonic() - offered < TRANSFER_OFFER_SECONDS
            and accepts_offer(lines[-1])
        ):
            return None
        asked = self._intent_questions
        for position, line in enumerate(reversed(lines[-INTENT_LINES:])):
            intent = caller_intent(line)
            if intent == "speak":
                return None
            if intent == "visit" and position == 0:
                return "visit"
            if position == 0 and asked and not (
                accepts_offer(line) and asks_visit_or_person(self._last_line("agent"))
            ):
                # They answered our question in words of their own ("au téléphone", "the
                # second one"): the model understood it better than a word list would.
                if intent is None:
                    return None
            if intent is not None:
                break  # said which a while ago, then something else: ask, never refuse
        return "unclear" if asked < MAX_INTENT_QUESTIONS else None

    def _ask_intent(self) -> str | None:
        """What to tell the model instead of transferring, or None to go ahead."""
        intent = self._intent_question()
        if intent is None:
            return None
        self._person_asked_at = None
        language = self._spoken_language() or self._call.language
        if intent == "visit":
            logger.info("transfer not started: the caller asked for a visit")
            return phrases.visit_not_transfer_instruction(language)
        self._intent_questions += 1
        logger.info("transfer not started: asking whether the caller wants a visit or a person")
        return phrases.visit_or_person_instruction(
            language, can_transfer=not self._has_config or transfer_permitted(self._cfg)
        )

    async def _ensure_transfer(self, asked_at: float, grace: float | None = None) -> None:
        """The model gets a short moment to call the transfer tool itself; then code
        starts the transfer, and the caller is told what really happened.

        This used to ask the model again with a forced tool_choice. gpt-live ignored it
        on a live call (2026-12-18 13:11): it said "je vous transfère maintenant" three
        times and nothing was ever dialed. Code now runs the same transfer_call the tool
        does, so a request heard in the transcript always reaches the phone line, or the
        caller hears why it cannot.
        """
        await asyncio.sleep(self.person_request_grace if grace is None else grace)
        waited = 0.0
        # The model may be calling the tool right now; never wait on it for long.
        while self._operation_pending() and waited < PERSON_REQUEST_MAX_WAIT_SECONDS:
            await asyncio.sleep(0.25)
            waited += 0.25
        if self._person_asked_at != asked_at or self._closing or self._transferring:
            return  # taken up (by the tool), withdrawn, or the call is ending
        if self._keep_job_alive or not self._caller_present():
            return
        logger.warning("caller asked for a person and the model did not start it; starting it")
        with contextlib.suppress(Exception):
            await self.session.interrupt()
        if self._person_asked_at != asked_at or self._transferring:
            return
        await self._transfer_by_code("emergency" if self._is_emergency() else "caller_request")

    async def _transfer_by_code(self, reason: Literal["caller_request", "emergency"]) -> None:
        """Run the transfer the model did not start, then have it tell the caller how it went."""
        self._transfer_from_code = True
        try:
            result = await self.transfer_call(_CodeRunContext(self.session), reason)
        except Exception:
            logger.exception("transfer started by code failed")
            self._log_transfer("transfer_failed", level=logging.ERROR, failure="provider_error")
            result = failure_message(
                TransferFailure("provider_error"),
                emergency=reason == "emergency",
                attempts=0,
                can_retry=False,
            )
        finally:
            self._transfer_from_code = False
        if self._keep_job_alive or self._closing or not self._caller_present():
            return  # connected to a person (the agent has left), or nobody to tell
        # The words are the model's; what happened is not. The result says it plainly
        # (no answer, no line, transfers off...) and asks for a callback offer.
        self.session.generate_reply(instructions=result)

    def _request_language(self, wanted: str, source: str) -> None:
        if self._closing or self._transferring:
            return
        if wanted not in phrases.enabled_languages(self._cfg or None):
            return
        if wanted == self._lang.language:
            # Already speaking it ("oui, en français" on a French call): nothing to cut
            # or redo, but the caller's choice settles the call.
            if not self._lang.decided:
                self._lang.switch(wanted)
                self._spawn(self._set_language(wanted))  # pins the voice, tells the model nothing new
            return
        now = time.monotonic()
        if (
            self._language_asked is not None
            and self._language_asked[0] == wanted
            and now - self._language_asked[1] < LANGUAGE_REQUEST_DEDUPE_SECONDS
        ):
            return
        self._language_asked = (wanted, now)
        # The caller chose it: what they were heard speaking before no longer counts.
        self._heard_language = (wanted, now)
        self._lang.switch(wanted)
        logger.info("caller asked for %s (%s): switching now", wanted, source)
        self._spawn(self._switch_now(wanted))

    async def _switch_now(self, language: str) -> None:
        """Same voice, same conversation, new language: the standing rule goes to the
        model at once. The voice model hears the request too and usually answers it in
        the new language already ("Oui, bien sûr"), so nothing is cut blindly: the next
        reply is watched as it is spoken (transcription_node), and only one that is
        plainly in the old language is cut and redone in the new one."""
        await self._set_language(language)
        if not self._closing:
            self._switch_watch = (language, time.monotonic())

    def _judge_reply(self, spoken: str) -> None:
        """The reply being spoken is plainly in `spoken`: settle a pending switch."""
        watch, self._switch_watch = self._switch_watch, None
        if watch is None or time.monotonic() - watch[1] > SWITCH_WATCH_SECONDS:
            return
        wanted = watch[0]
        if spoken == wanted or wanted != self._lang.language:
            return
        logger.info("reply started in %s after the caller asked for %s: redoing it", spoken, wanted)
        self._spawn(self._redo_in(wanted))

    async def _watch_reply_language(self, text: Any) -> Any:
        """Pass the reply's text through unchanged, judging its language: while a switch is
        pending, as early as three telltale words allow; otherwise for drift."""
        heard: list[str] = []
        drift_checked = False
        async for chunk in text:
            heard.append(str(chunk))
            if says_911("".join(heard[-12:])):
                self._advised_911_at = time.monotonic()
            if self._switch_watch is not None:
                spoken = phrases.reply_language("".join(heard))
                if spoken is not None:
                    drift_checked = True  # one verdict per reply: it is redone or kept
                    self._judge_reply(spoken)
            elif not drift_checked and self._lang.settled:
                # Sliding into the other language: correct it while it is being said. More
                # words are needed than for a whole reply, because an English sentence
                # reading back "rue de la Gauchetière à Montréal" is not French.
                said = "".join(heard)
                spoken = phrases.reply_language(said, min_hits=DRIFT_MIN_HITS)
                if spoken is not None:
                    drift_checked = True
                    self._check_reply_language(said)
            yield chunk

    async def _redo_in(self, language: str) -> None:
        if self._closing or self._transferring:
            return
        try:
            await self.session.interrupt()
        except Exception:
            # A reply that cannot be interrupted (a goodbye, a booking notice) plays out;
            # the rule already sent makes the next one right.
            logger.info("reply in progress could not be interrupted for the language switch")
            return
        if not self._closing:
            self.session.generate_reply(
                instructions=phrases.switched_instruction(language),
                allow_interruptions=True,
            )

    async def llm_node(self, chat_ctx: Any, tools: Any, model_settings: Any) -> Any:
        """Speech-to-text pipeline: a reply that opens by saving details is heard at once.

        The model is told to say a few words before record_details, and often does not. The
        caller then waited for the save AND a second model run, 2.3 to 5 s on the bench. A
        neutral word goes in front ("D'accord."), as from someone writing it down; the
        question that follows comes from the second run.
        """
        last = chat_ctx.items[-1] if chat_ctx.items else None
        answering = getattr(last, "role", None) == "user"
        said = ""
        self._reply_asks = self._reply_has_question = False
        async for chunk in Agent.default.llm_node(self, chat_ctx, tools, model_settings):
            delta = getattr(chunk, "delta", None)
            if delta is not None and delta.content:
                said += delta.content
                self._reply_asks = said.rstrip(" \n\"»”’)*").endswith("?")
                self._reply_has_question = "?" in said
                if says_911(said[-40:]):
                    self._advised_911_at = time.monotonic()
            if answering and delta is not None:
                if (delta.content or "").strip():
                    answering = False
                elif delta.tool_calls:
                    answering = False
                    if delta.tool_calls[0].name == "record_details":
                        word = self._listening_word(last.text_content)
                        if word:
                            yield word
            yield chunk

    def _on_tools_done(self, ev: Any) -> None:
        """The reply asked its question before saving: wait for the answer.

        The second model run would ask it again in other words ("Is it still leaking, or
        did it stop?" "Is it still leaking, or has it stopped?"). What the tool returned
        stays in the conversation for the next turn.
        """
        waiting, self._waiting_for_answer = self._waiting_for_answer, False
        if waiting:
            ev.cancel_tool_reply()
        elif (
            self._reply_asks
            and ev.function_calls
            and all(call.name in QUIET_TOOLS for call in ev.function_calls)
            and not any(out.is_error for out in ev.function_call_outputs)
        ):
            self._reply_asks = False
            ev.cancel_tool_reply()

    def _unanswered(self, action: str, option: int) -> str | None:
        """Why the calendar must not change yet: the receptionist asked "is that right?" and
        acted in the same breath. Seen in 8 of 14 bookings (live_eval, 2026-12-28).

        Held once for each choice, so a caller who already said yes is never kept waiting
        by a model that asks again.
        """
        asked = self._reply_has_question or any("?" in t for t in self._said_since_caller())
        if not asked or self._held_for_answer == (action, option):
            return None
        self._held_for_answer = (action, option)
        self._waiting_for_answer = True
        logger.info("%s held: the caller has not answered yet", action)
        return (
            "NOT done yet: you asked the caller a question and they have not answered. Wait "
            "for their answer. If it is yes, call this tool again without asking again."
        )

    def _listening_word(self, said: str | None) -> str | None:
        """A short acknowledgment in the caller's language, never the same twice running."""
        language = (
            self._spoken_language() or phrases.speech_language(said) or self._stt_pinned or ""
        )[:2]
        words = phrases.LISTENING_WORDS.get(language)
        if not words:
            return None  # not sure of the language yet: better quiet than wrong
        self._listening_words += 1
        return words[self._listening_words % len(words)]

    def tts_node(self, text: Any, model_settings: Any) -> Any:
        """Speech-to-text pipeline: a sentence the model wrote twice in one reply is said once."""
        text = without_repeats(text, self._dropped_repeats, self._said_since_caller())
        return Agent.default.tts_node(self, text, model_settings)

    def transcription_node(self, text: Any, model_settings: Any) -> Any:
        # The transcript matches what the voice says. The realtime voice speaks its own
        # audio, so its transcript is left exactly as it was spoken.
        if getattr(self.session, "tts", None) is not None:
            text = without_repeats(text, already=self._said_since_caller())
        return Agent.default.transcription_node(self, self._watch_reply_language(text), model_settings)

    @staticmethod
    def _dropped_repeats(count: int) -> None:
        logger.warning("the reply repeated %d sentence(s) word for word; said once", count)

    def _pin_stt_early(self, text: str, tagged: Any) -> None:
        """Speech-to-text pipeline only: pin the recogniser to the caller's language as
        soon as one sentence of theirs is plainly in it, before the call's language is
        decided. Measured on phone-band audio (live_eval/stt_bench.py): in "multi" mode
        Deepgram lost every spelled French postal code and most facts under street noise
        (18 % heard), against 55 % in fr-CA, and tagged two misheard French turns as
        Indonesian. Both the recogniser's own tag and the words must agree."""
        if self._stt_pinned is not None or self._lang.decided or not pin_stt_enabled(os.environ):
            return
        if getattr(self.session, "stt", None) is None:
            return  # the realtime voice hears the audio itself
        language = str(tagged or "").split("-")[0].lower()
        if language not in phrases.enabled_languages(self._cfg or None):
            return
        if phrases.reply_language(text) != language:
            return
        self._pin_voice(language)

    def _caller_waiting(self) -> bool:
        """The caller finished a turn after the agent's last one: they answered and the
        agent owes them a reply. Silence now is the agent's, not the caller's."""
        if self._caller_turn_at is None:
            return False
        return self._agent_turn_at is None or self._caller_turn_at > self._agent_turn_at

    def heard_language(self) -> str | None:
        """The language a backup recogniser should listen for: the decided one, else the
        one this call's recogniser was already pinned to, else None ("multi")."""
        return self._lang.language if self._lang.decided else self._stt_pinned

    def _spoken_language(self) -> str | None:
        """The call's language; before detection decides it, the one the caller has been
        speaking, so a French caller is not asked "are you still there?" in English too."""
        if self._lang.decided:
            return self._lang.language
        language = phrases.caller_language(self._call.caller_lines())
        return language if language in phrases.enabled_languages(self._cfg or None) else None

    def _agent_answered_since(self, moment: float) -> bool:
        """The agent started thinking or speaking after `moment`, and not just to say a
        check-in (an "are you still there?" is not an answer to the caller)."""
        active = self._agent_active_at
        if active is None or active < moment:
            return False
        check_in = self._check_in_spoken_at
        return not (check_in is not None and check_in >= moment and active <= check_in)

    async def _watch_reply(self, turn_at: float) -> None:
        """The caller finished a turn: if the agent neither thinks nor speaks within a few
        seconds, its reply was lost (a stale check-in said instead, a dropped response).
        Ask for the reply instead of leaving the caller in silence until "are you there?"."""
        await asyncio.sleep(self.reply_watchdog_seconds)
        if self._closing or self._transferring or self._operation_pending():
            return
        said = self._last_line("caller")
        if asked_to_wait(said) or only_filler(said):
            return  # thinking, or asked for a moment: saying nothing is right
        if self._caller_turn_at != turn_at or not self._caller_waiting():
            return  # the caller spoke again, or the agent answered
        if self._agent_state in ("speaking", "thinking"):
            return  # answering right now (its transcript comes when it is done)
        # The caller's transcript is finalised after they stop, and the realtime voice
        # often starts its answer before that: count agent activity a little earlier.
        stopped = turn_at - TRANSCRIPT_LAG_SECONDS
        if self._speech_ended_at is not None and turn_at - 10.0 < self._speech_ended_at < stopped:
            stopped = self._speech_ended_at
        if self._agent_answered_since(stopped):
            return
        if getattr(self.session, "user_state", None) == "speaking":
            return
        self._prompt_answer(f"no reply {self.reply_watchdog_seconds:.1f}s after the caller's turn")

    def _prompt_answer(self, why: str) -> None:
        """The caller is waiting for an answer that did not come: ask the model for it."""
        if self._unanswered_nudges >= MAX_UNANSWERED_NUDGES or self._closing:
            return
        self._unanswered_nudges += 1
        logger.warning("%s; prompting a reply", why)
        self.session.generate_reply(
            instructions=phrases.answer_caller_instruction(self._spoken_language()),
            allow_interruptions=True,
        )

    def _heard_recently(self) -> bool:
        return (
            self._caller_active_at is not None
            and time.monotonic() - self._caller_active_at < self.check_in_seconds
        )

    def _said_since_caller(self) -> list[str]:
        """The receptionist's lines since the caller last spoke: the first part of a reply
        that continues after a tool call."""
        lines: list[str] = []
        for turn in reversed(self._call.transcript):
            if turn.get("speaker") != "agent":
                break
            lines.append(turn["text"])
        return lines

    def _last_line(self, speaker: str) -> str | None:
        for turn in reversed(self._call.transcript):
            if turn.get("speaker") == speaker:
                return turn["text"]
        return None

    async def _on_quiet(self) -> None:
        if self._transferring or self._operation_pending():
            self.session.reset_away_timer()
            return
        # An "away" can race the caller's first words: give speech-to-text a moment.
        await asyncio.sleep(self.quiet_grace)
        if self._closing or self._transferring or self._operation_pending():
            return
        if getattr(self.session, "user_state", "away") == "speaking":
            return
        language = self._spoken_language()
        said = self._last_line("caller")
        if (
            self._caller_waiting()
            and self._unanswered_nudges < MAX_UNANSWERED_NUDGES
            and not asked_to_wait(said)
            and not only_filler(said)
        ):
            # The caller DID answer (it is in the transcript) and nothing came back: never
            # "are you still there?" here, answer them.
            self._unanswered_nudges += 1
            logger.warning("the caller's last turn went unanswered; prompting a reply")
            self.session.generate_reply(
                instructions=phrases.answer_caller_instruction(language),
                allow_interruptions=True,
            )
            return
        if self._heard_recently():
            with contextlib.suppress(Exception):
                self.session.reset_away_timer()
            return
        # The "away" proves one first wait of silence; some silences deserve a longer one.
        needed = self._silence.wait_seconds(self.check_in_seconds, self._last_line("agent"))
        extra = (needed - self.check_in_seconds) * self.patience_scale
        if extra > 0:
            activity = self._sound_count
            await asyncio.sleep(extra)
            if self._sound_count != activity or self._closing or self._transferring:
                return  # someone made a sound: the wait starts over
            if self._operation_pending():
                self.session.reset_away_timer()
                return
            if getattr(self.session, "user_state", "away") == "speaking":
                return
        # Before the caller's language is known the line is spoken in both.
        if self._silence.on_quiet() == "check_in":
            logger.info("caller quiet for %.0fs; checking in", needed)
            self._check_in_at = time.monotonic()
            self.session.generate_reply(
                instructions=phrases.quiet_instruction(self._cfg or None, language, "check_in"),
                allow_interruptions=True,
            )
            return
        self._closing = True
        self._call.end_reason = "silence"
        speech = self.session.generate_reply(
            instructions=phrases.quiet_instruction(self._cfg or None, language, "goodbye"),
            allow_interruptions=False,
        )
        await speech.wait_for_playout()
        await self._hang_up()

    def _on_item(self, ev: Any) -> None:
        item = ev.item
        if getattr(item, "type", None) != "message":
            return
        speaker = {"user": "caller", "assistant": "agent"}.get(item.role)
        if speaker:
            self._call.add_turn(speaker, item.text_content)
        now = time.monotonic()
        if speaker == "caller":
            self._caller_turn_at = now
            self._caller_activity()
            self._silence.on_caller_turn(item.text_content)
            self._honor_language_request(item.text_content)
            self._note_danger(item.text_content)
            self._honor_person_request(item.text_content)
            if item.text_content and item.text_content.strip():
                self._spawn(self._watch_reply(now))
        elif speaker == "agent" and phrases.is_check_in(item.text_content, self._cfg or None):
            # "Are you still there?" answers nothing: the caller is still owed a reply.
            self._check_in_spoken_at = now
            stale = (
                self._caller_turn_at is not None
                and self._check_in_at is not None
                and self._caller_turn_at > self._check_in_at
            )
            # Counted even when the model asked on its own: once per call is enough.
            self._silence.note_check_in(answered=stale)
            if stale:
                # The caller spoke after the check-in was asked for: it was stale, and the
                # caller's words went unanswered. Answer them now.
                self._prompt_answer("a check-in was said after the caller spoke")
        elif speaker == "agent":
            self._agent_turn_at = now
            self._unanswered_nudges = 0
            self._transfer_offered_at = now if offers_transfer(item.text_content) else None
            self._honor_transfer_announcement(item.text_content)
            self._check_booking_claim(item.text_content)
        if speaker:
            self._save_draft()
        if speaker and self._call.turns_total and self._call.turns_total % MEMO_EVERY_TURNS == 0:
            # Long call: restate what is known, so it survives the model's context limit.
            self._spawn(self._remember_details("long call"))
        if speaker == "agent" and phrases.spoken_ask(item.text_content):
            # The model asked "French or English?" itself: the caller's next words answer it.
            self._lang.note_asked()
        elif speaker == "agent":
            if self._switch_watch is not None:
                # No streamed transcript reached transcription_node: judge the whole reply.
                spoken = phrases.reply_language(item.text_content)
                if spoken is not None:
                    self._judge_reply(spoken)
            self._check_reply_language(item.text_content)

    def _check_booking_claim(self, text: str | None) -> None:
        """The voice said an appointment is booked and no tool booked one: the caller
        would wait for a visit that is not in the calendar. Have it corrected, and made."""
        call = self._call
        if self._closing or self._transferring or self._booking_corrections >= MAX_BOOKING_CORRECTIONS:
            return
        if call.booking or call.appointments or call.appointment_changes:
            return  # speaking of an appointment that exists
        if not claims_booking(text):
            return
        self._booking_corrections += 1
        self._booking_open = self._booking_enabled()
        logger.warning("booking claimed but none was made; correcting")
        self._spawn(self._correct_booking_claim())

    async def _correct_booking_claim(self) -> None:
        rule = UNBOOKED_RULE if self._booking_enabled() else UNBOOKABLE_RULE
        try:
            chat_ctx = self.chat_ctx.copy()
            chat_ctx.add_message(role="system", content=rule)
            await self.update_chat_ctx(chat_ctx)
        except Exception:
            logger.exception("could not add the booking correction")
        if not self._closing and not self._operation_pending():
            self.session.generate_reply(instructions=rule, allow_interruptions=True)

    def _check_reply_language(self, text: str | None) -> None:
        """The voice model answered in the other language than the call's. Two cases:

        * The caller asked for it, or no language is settled yet and the listener just
          heard them speak it: the model followed the caller. Make it the call's language.
        * Anything else is drift (realtime voice models slide into the other language
          mid-call). Tell it at once, before the caller has to ask again.

        While the call is still in its start language only provisionally, nothing is
        corrected: the caller has not been heard clearly yet, and the model hears them."""
        if self._closing or self._transferring:
            return
        spoken = phrases.reply_language(text)
        expected = self._lang.language
        if spoken is None or spoken == expected:
            return
        if spoken not in phrases.enabled_languages(self._cfg or None):
            return
        if self._caller_chose(spoken):
            logger.info("reply language follows a spoken request: %s", spoken)
            self._lang.switch(spoken)
            self._spawn(self._set_language(spoken))
            return
        if not self._lang.settled and self._recent_caller_language() == spoken:
            logger.info("reply language follows the caller's own language: %s", spoken)
            self._lang.follow(spoken)
            self._spawn(self._set_language(spoken))
            return
        if not self._lang.decided:
            return
        now = time.monotonic()
        if (
            self._drift_corrected_at is not None
            and now - self._drift_corrected_at < DRIFT_CORRECTION_SECONDS
        ):
            return
        self._drift_corrected_at = now
        logger.warning("reply language drift: answered in %s, the call is in %s", spoken, expected)
        self._spawn(self._remind_language(expected))

    async def _remind_language(self, language: str) -> None:
        """Add the correction as a system message: it reaches gpt-live as a standing
        rule and the ElevenLabs pipeline's LLM on its next turn."""
        try:
            chat_ctx = self.chat_ctx.copy()
            chat_ctx.add_message(role="system", content=phrases.language_drift_update(language))
            await self.update_chat_ctx(chat_ctx)
        except Exception:
            logger.exception("could not correct the voice model's language")

    def _caller_chose(self, language: str, turns: int = 2) -> bool:
        """The caller asked for `language`, as far as their own words tell: the newest
        request wins ("my French is not great, English please" is not about French).
        A yes to "would you like to continue in English?" counts too."""
        asked = self._language_asked
        if asked is not None and time.monotonic() - asked[1] < HEARD_FRESH_SECONDS:
            return asked[0] == language
        said = [t["text"] for t in self._call.transcript if t.get("speaker") == "caller"]
        for text in reversed(said[-turns:]):
            wanted = phrases.language_request(text)
            if wanted is not None:
                return wanted == language
            if phrases.languages_named(text) == {language}:
                return True
        question = self._last_line("agent") or ""
        if "?" not in question or language not in phrases.languages_named(question):
            return False
        return not phrases.is_refusal(said[-1] if said else None)

    def _stop_language_detection(self) -> None:
        listener, self._listener = self._listener, None
        if listener is not None:
            listener.cancel()

    def _on_close(self, ev: Any) -> None:
        self._closing = True
        self._stop_language_detection()
        summary = self._latency.summary()
        if summary is not None:
            logger.info(summary.line())
        pending = self._active_transfer
        if pending is not None and not pending.done():
            # The caller left (or the model died) while a contractor's phone was ringing:
            # drop that second leg now, and report that no one was connected.
            pending.abort("caller_left")
            mechanism = pending.mechanism
            self._call.transfer = _transfer_record(pending.target.name, False, mechanism)
            self._log_transfer(
                "transfer_failed",
                failure="caller_left",
                mechanism=mechanism,
                target=pending.target.name,
            )
        if ev.reason == CloseReason.ERROR:
            logger.error("session closed with an error: %s", type(ev.error).__name__)
            self._call.end_reason = "error"
        elif self._call.end_reason is None:
            self._call.end_reason = (
                "caller_hung_up"
                if ev.reason == CloseReason.PARTICIPANT_DISCONNECTED
                else "completed"
            )
        self._spawn(self._after_close(ev.reason == CloseReason.ERROR))

    async def _after_close(self, failed: bool) -> None:
        if failed and await self._try_resume():
            return  # the call goes on with a backup voice, which reports it at the end
        if failed:
            await self._recover()
        await self.finish()
        if self._ctx is not None and not self._keep_job_alive:
            self._ctx.shutdown(reason="call ended")

    @property
    def transfer_settings(self) -> TransferSettings:
        return self._transfer_settings

    def _caller_id(self) -> str | None:
        """The number the contractor's phone shows: the configured one, else the business line."""
        return self._transfer_settings.caller_id or self._call.number or None

    async def _try_resume(self) -> bool:
        """The voice session died mid-call: reopen the same call on a backup voice, once,
        instead of dropping the caller. False if there is no backup or it fails to start."""
        resume, self.resume = self.resume, None
        if resume is None or self._keep_job_alive or self._transferring:
            return False
        if not self._caller_present():
            return False
        try:
            resumed = bool(await resume(self))
        except Exception:
            logger.exception("could not resume the call on a backup voice")
            return False
        if resumed:
            self._handed_off = True
            self._call.resumed = True
            logger.warning("voice session failed; the call continues on a backup voice")
        return resumed

    async def _recover(self) -> None:
        """The model session died: connect the caller to a person if one can be reached.

        With no model there is nobody to screen the answer, so this is a direct
        connection. It is only used here, to avoid leaving the caller in dead air.
        """
        if self._keep_job_alive:
            return  # a person already has the call; the model failing no longer matters
        settings = self._transfer_settings
        plan = plan_transfer(
            self._cfg,
            "emergency" if self._is_emergency() else "caller_request",
            business_number=self._call.number,
            caller=self._call.from_e164,
        )
        if not plan.targets or settings.mode == "off" or not self._sip_identity:
            await self._hang_up()
            return
        self._transferring = True
        target = plan.targets[0]
        attempt = self._begin_attempt(target, "blind" if settings.mode == "blind" else "bridge")
        if settings.mode in ("warm", "bridge"):
            outcome = await bridge_without_screening(
                number=target.number, caller_id=self._caller_id(), settings=settings
            )
        else:
            outcome = await refer_transfer(
                identity=self._sip_identity, number=target.number, settings=settings
            )
        self._end_attempt(attempt, outcome)
        # Nobody screened this answer, so it is never a confirmed human answer.
        self._call.transfer = _transfer_record(target.name, outcome.connected, outcome.mechanism)
        if not outcome.connected:
            logger.error("recovery transfer failed (%s)", _why(outcome))
            await self._hang_up()
            return
        if outcome.mechanism == "bridge":
            self._stay_until_call_ends(watch_room=True)

    async def _hang_up(self) -> None:
        await _end_room(hang_up_tail_seconds(os.environ))

    async def finish(self) -> None:
        """Send the call to TradeCatch once, whatever way the call ended.

        Called when the session closes and again when the process shuts down. Both wait for
        the same report: the second used to return at once because the first had begun, and
        the process then exited in the middle of sending it.
        """
        async with self._report_lock:
            if self._handed_off:
                return
            if self._report_task is None:
                self._reported = True
                self._report_task = asyncio.create_task(self._send_report())
            sending = self._report_task
        await asyncio.shield(sending)

    def _save_draft(self) -> None:
        """Something new is known: have it kept by TradeCatch, in the background."""
        client = self._client
        if (
            not callable(getattr(client, "draft", None))
            or not getattr(client, "drafts_supported", True)
            or self._reported
            or self._closing
            or self._handed_off
            or not self._call.number
            or not any(t.get("speaker") == "caller" for t in self._call.transcript)
        ):
            return
        self._draft_wanted = True
        if self._draft_task is None or self._draft_task.done():
            self._draft_task = self._spawn(self._send_drafts())

    async def _send_drafts(self) -> None:
        pause = self.draft_first
        while self._draft_wanted:
            await asyncio.sleep(pause)
            if self._reported or self._handed_off:
                return
            self._draft_wanted = False
            await self._client.draft(self._call.payload())
            if not getattr(self._client, "drafts_supported", True):
                return
            # Stays here for the pause: what comes meanwhile goes out together after it.
            pause = 0.0
            await asyncio.sleep(self.draft_every)

    async def _send_report(self) -> None:
        draft, self._draft_task = self._draft_task, None
        if draft is not None:
            draft.cancel()  # the report says all of it, and more
        if self._client is None or not self._call.number:
            logger.error("call not reported: no TradeCatch connection or dialed number")
            return
        if self._call.end_reason is None:
            self._call.end_reason = "caller_hung_up"
        sent = await self._client.report(self._call.payload())
        if sent:
            self._report_sent.set()
            logger.info("call reported (%s)", self._call.end_reason)
        else:
            logger.error("call report FAILED (%s)", self._call.end_reason)

    # -- tools ----------------------------------------------------------

    def _booking_enabled(self) -> bool:
        return bool(
            self._has_config and self._client is not None and self._cfg.get("bookingEnabled")
        )

    def booking_possible(self) -> bool:
        """This line can read the calendar on this call (the entrypoint's view)."""
        return self._booking_enabled()

    def spawn(self, work: Coroutine[Any, Any, Any]) -> asyncio.Task[Any]:
        """A background task tied to this call (failures are logged, never raised)."""
        return self._spawn(work)

    def _texts_enabled(self) -> bool:
        return bool(
            self._has_config and self._client is not None and self._cfg.get("callerTexts")
        )

    def _body(self, **fields: Any) -> dict[str, Any]:
        body: dict[str, Any] = {
            "number": self._call.number,
            "callId": self._call.call_id,
            "language": self._call.language,
        }
        if is_e164(self._call.from_e164):
            body["from"] = self._call.from_e164
        body.update({k: v for k, v in fields.items() if v})
        return body

    @function_tool()
    async def record_details(
        self,
        context: RunContext,
        caller_name: str | None = None,
        callback_number: str | None = None,
        callback_same_as_caller_id: bool = False,
        street_number: str | None = None,
        street_name: str | None = None,
        unit: str | None = None,
        city: str | None = None,
        postal_code: str | None = None,
        province: str | None = None,
        address: str | None = None,
        address_confirmed: bool = False,
        service: str | None = None,
        project: str | None = None,
        reason: str | None = None,
        preferred_time: str | None = None,
        email: str | None = None,
        message: str | None = None,
        emergency: bool = False,
        urgency: Literal["urgent", "not_urgent"] | None = None,
    ) -> str:
        """Save what the caller told you, and get back everything on file. ALWAYS write a few
        spoken words first, in the same reply as this call ("Enchantée, Marc." / "Ah, pas
        drôle, ça." / "Perfect, Mark."): otherwise the caller waits in silence. Save as
        soon as the caller gives details, all of them in one call (a caller often gives the
        name, the problem and the address in one sentence), and again when they correct one.
        Never mention that you are saving. Only send what the caller actually said, exactly
        as heard, in a few words: never fill in a part they did not say (a city, a postal code, a street
        number). The answer says what is on file, what is still missing and what to
        confirm: never ask again for something on file.

        Args:
            caller_name: The caller's name.
            callback_number: Their callback number, as digits.
            callback_same_as_caller_id: True when they say to use the number they are calling from.
            street_number: The civic number as heard ("1230", "douze trente", "4-1230").
            street_name: The street with its type, as heard ("rue Saint-Denis", "boulevard
                René-Lévesque Ouest", "Main Street"). Without the number.
            unit: Apartment, unit or suite number, if they gave one.
            city: The city or town, only if the caller said it.
            postal_code: The postal code as heard or spelled ("H2X 1Y4", "H deux X un Y quatre").
            province: The province, only if the caller said it.
            address: The whole address in one line, only if you cannot separate the parts.
            address_confirmed: True only right after you read the address back and the
                caller said it is right.
            service: The service wanted (painting, plumbing...).
            project: What exactly needs doing, with size or rooms if given.
            reason: The problem or the work, in one or two clear sentences a technician could
                act on: what is wrong or wanted, where in the home, since when, anything
                urgent. Your own words, never a single word or the caller's filler.
            preferred_time: The day and time they would like the visit, in their words.
            email: Their email address, only if they offered it.
            message: A message for the team, if they left one.
            emergency: True only when someone is in danger (gas, fire, flooding, injury).
            urgency: "urgent" when the caller says they need someone soon, even indirectly
                ("sort of urgent", "as soon as possible", "c'est quand même urgent",
                "rapidement"); "not_urgent" when they say it can wait. Leave empty if they
                said nothing about it: never guess.
        """
        before = self._saved_state()
        rejected = self._call.update(
            caller_name=caller_name,
            callback_number=callback_number,
            service=service,
            project=project,
            reason=reason,
            preferred_time=preferred_time,
            email=email,
            message=message,
        )
        parts = {
            "street_number": street_number,
            "street_name": street_name,
            "unit": unit,
            "city": city,
            "postal_code": postal_code,
            "province": province,
        }
        address_note = ""
        if any(v and v.strip() for v in parts.values()) or (address and address.strip()):
            result = self._call.update_address(full=address, **parts)
            address_note = self._address_note(result)
            rejected.extend(f"address.{p}" for p in result.problems)
        if address_confirmed:
            # The caller's "yes" can still be on its way from speech-to-text.
            waited = 0.0
            while (
                waited < CONFIRM_WAIT_SECONDS
                and self._call.address.complete
                and not self._call.address_confirmed
                and self._call.confirm_address() == "no_answer"
            ):
                await asyncio.sleep(0.25)
                waited += 0.25
            address_note = self._confirmation_note()
        elif not address_note and not self._call.address.empty and not self._call.address_confirmed:
            address_note = self._address_note(None)
        if callback_same_as_caller_id and not self._call.use_caller_number():
            rejected.append("callback_same_as_caller_id")
        if emergency:
            self._call.emergency = True
        if emergency or urgency:
            # The caller's own last words justify the level in the owner's recap.
            self._call.urgency.set(
                EMERGENCY if emergency else urgency, self._last_line("caller")
            )

        notes: list[str] = []
        if "callback_number" in rejected:
            notes.append(
                "The callback number was NOT saved: it is not a valid 10-digit number. Ask the "
                "caller to repeat only the number, slowly, then save it again."
            )
        if "callback_same_as_caller_id" in rejected:
            notes.append("The caller's own number is not available. Ask for a callback number.")
        if "email" in rejected:
            notes.append("The email was NOT saved: it is not valid. Ask them to spell it.")
        if address_note:
            notes.append(address_note)
        unchanged = self._saved_state() == before
        if rejected:
            lead = "Saved what was valid."
        elif unchanged:
            lead = "" if notes else "Nothing new to save: this was already on file."
        else:
            lead = "Saved."
        if not notes:
            lead += " Say nothing about saving and repeat none of it."
        return " ".join(
            x for x in (lead, *notes, self._call.on_file(self._call.language)) if x
        ) + self._still_to_ask()

    def _saved_state(self) -> tuple:
        call = self._call
        return (
            dict(call.slots),
            call.address,
            call.address_confirmed,
            call.emergency,
            call.urgency.level,
        )

    def _address_note(self, result: Any) -> str:
        """What to do next about the address, part by part. Never "repeat the address"
        when only one part is the problem."""
        call = self._call
        a = call.address
        notes: list[str] = []
        if result is not None:
            for part, why in result.problems.items():
                label = PART_LABELS.get(part, part)
                notes.append(
                    f"NOT saved: {label} ({why}). Ask the caller to repeat only {label}"
                    + (", letter by letter" if part == "postal_code" else "")
                    + "."
                )
        if call.address_unheard:
            said = ", ".join(f"{PART_LABELS[p]} ({a.get(p)})" for p in call.address_unheard)
            notes.append(
                f"The caller does not seem to have said {said}. Never assume or fill in an "
                "address: ask them for it. If they did say it, it will be confirmed in the "
                "read-back."
            )
        if not a.empty and not a.complete:
            notes.append(
                "Ask only for "
                + " and ".join(PART_LABELS[p] for p in a.missing())
                + "; keep what you already have."
            )
        elif a.complete and not call.address_confirmed:
            notes.append(self._readback_note())
        return " ".join(notes)

    def _readback_note(self) -> str:
        """The one thing to say about a complete address the caller has not confirmed."""
        call = self._call
        if call.address_read_back():
            return (
                "You have already read this address back: do NOT read it again. Wait for the "
                "caller's answer; if it was yes, save address_confirmed. If they correct a "
                "part, save only that part."
            )
        changed = call.changed_since_readback()
        if changed:
            return (
                "Repeat ONLY the corrected part, not the whole address, as: "
                f'"{call.address.readback_of(changed, call.language)}", and ask if that is '
                "right."
            )
        return (
            "Before booking, read the address back once, naturally, as: "
            f'"{call.address.readback(call.language)}", and ask if it is right. If they '
            "correct a part, save only that part."
        )

    async def _caller_answer(self) -> str | None:
        """The caller's answer to the agent's last question: their latest words, if at most
        one agent line (a "one moment" before the tool) came after them. Waits briefly for
        a transcript still on its way; None when there is nothing to judge."""
        waited = 0.0
        while True:
            if self._call.pending_caller_text:
                return self._call.pending_caller_text
            for turn in reversed(self._call.transcript[-2:]):
                if turn.get("speaker") == "caller":
                    return turn["text"]
            if waited >= CONFIRM_WAIT_SECONDS:
                return None
            await asyncio.sleep(0.25)
            waited += 0.25

    def _slot_read_back(self, offer: Any) -> bool:
        """The receptionist said the chosen day and time aloud in its recent lines, so the
        caller's yes was a yes to that date. Nothing to judge (no transcript of the agent,
        a label this cannot read) and a second attempt for the same time both pass: the
        check makes the model read the date back, it must never strand a booking."""
        call = self._call
        recent = [
            t["text"] for t in call.transcript[-SLOT_READBACK_TURNS:] if t.get("speaker") == "agent"
        ]
        if not recent:
            return True
        heard = slot_read_back(offer.label, recent)
        if heard is None or heard:
            return True
        if offer.start_at in call.slot_readback_asked:
            logger.warning("booking after a second attempt without a detected date read-back")
            return True
        call.slot_readback_asked.add(offer.start_at)
        logger.info("booking held: the day and time were not read back")
        return False

    def _confirmation_note(self) -> str:
        call = self._call
        why = call.confirm_address()
        if why is None:
            return "Address confirmed."
        if why == "incomplete":
            return self._address_note(None)
        if why == "denied":
            return (
                "The caller said the address is not right: ask which part is wrong, and save "
                "only that part."
            )
        if why == "no_answer":
            return (
                "NOT confirmed yet: the caller has not answered your read-back. Wait for their "
                "answer; if it is yes, save address_confirmed again."
            )
        if why == "unclear":
            return (
                "NOT confirmed: the caller's answer was not a clear yes. If they corrected a "
                "part, save only that part; otherwise ask only whether that was right, "
                "without saying the address again."
            )
        return "NOT confirmed yet. " + self._readback_note() + " Then save address_confirmed again."

    def _still_to_ask(self) -> str:
        """The rest of a request, for the model: what to ask next, one question at a time."""
        needed = self._call.still_needed()
        if not needed:
            return ""
        return (
            " Still to ask before you wrap up (one question at a time, never as a list): "
            + "; ".join(needed)
            + "."
        )

    def _unrequested_switch(self, language: str) -> bool:
        """The model wants to change the call's language although the caller did not ask
        for it (nor, before the language is settled, started speaking it). Only judged while the caller's
        speech is being listened to, and only once there is something they said: a
        misheard sentence must not move the whole call to English."""
        if not self._lang.detecting or not self._lang.decided:
            return False
        if language == self._lang.language:
            return False
        if not self._lang.settled and (
            self._lang.leaning == language or self._recent_caller_language() == language
        ):
            return False
        if not any(t.get("speaker") == "caller" for t in self._call.transcript):
            return False
        return not self._caller_chose(language)

    @function_tool()
    async def set_language(
        self, context: RunContext, language: Literal["fr", "en"]
    ) -> str:
        """Switch the call's language, only when the caller asks for the other language or
        says yes to continuing in it. Never because of an accent, a borrowed word, a
        name, an address, spelled letters or one sentence in the other language."""
        if language not in phrases.enabled_languages(self._cfg or None):
            return (
                "This line answers in French and in English only. Tell the caller, in French "
                "and in English, that you can help them in either, and ask which they prefer."
            )
        if self._unrequested_switch(language):
            current = phrases.LANGUAGE_NAMES.get(self._lang.language, self._lang.language)
            logger.info(
                "set_language(%s) refused: the caller did not ask for it and is speaking %s",
                language,
                self._lang.language,
            )
            return (
                f"Not switched yet: the caller is speaking {current} and did not ask to change. "
                f"Keep answering in {current}. You do speak both French and English: as soon "
                "as the caller asks for the other language, call set_language again and switch. "
                "Never tell the caller you cannot speak a language."
            )
        already = self._model_language == language and self._lang.language == language
        self._lang.switch(language)
        if already:
            return "The call is already in that language. Carry on."
        await self._set_language(language)
        name = phrases.LANGUAGE_NAMES.get(language, language)
        return (
            f"Switched. From now on reply in {name}, in the same voice. Do not greet again. "
            "Acknowledge with one short word and carry on with the question you were on, "
            "using everything the caller already told you."
        )

    @function_tool()
    async def check_availability(
        self,
        context: RunContext,
        preferred_time: str | None = None,
        reason: str | None = None,
        existing_appointment: int | None = None,
    ) -> str:
        """Look up real appointment openings in the calendar. Use it for any appointment or
        estimate request; never promise a time that this tool did not return. The wait is
        announced to the caller once: never announce it again or repeat their details.

        Args:
            preferred_time: The day and time the caller prefers, in their words, if any.
            reason: A short description of the job, if you have not recorded it yet.
            existing_appointment: To move one of the caller's appointments: its number
                from find_appointment. Leave empty for a new booking.
        """
        if not self._booking_enabled():
            logger.warning("availability refused: phone booking is off for this call")
            return format_availability({"ok": False, "reason": "booking_disabled"}, [])
        moving = None
        if existing_appointment is not None:
            moving = self._call.found(existing_appointment)
            if moving is None:
                return (
                    "That appointment number is not in the list. Call find_appointment "
                    "first, then use one of its numbers."
                )
        else:
            self._call.update(preferred_time=preferred_time, reason=reason)
        slots = {**self._call.report_slots(), **self._call.slots}
        body = self._body(
            preferredTime=preferred_time if moving else slots.get("preferredTime"),
            issue=None if moving else slots.get("issue"),
            serviceAddress=None if moving else slots.get("serviceAddress"),
            appointmentId=moving.appointment_id if moving else None,
            callerName=slots.get("callerName") if moving else None,
        )
        # What the answer depends on: the time wanted, the job, the appointment moved.
        question = tuple(
            str(body.get(k) or "") for k in ("preferredTime", "issue", "serviceAddress", "appointmentId")
        )
        if self._availability_pending == question:
            return (
                "This lookup is already running: its answer is coming. Say nothing about it "
                "and do not ask anything."
            )
        asked = self._availability_asked
        if (
            asked is not None
            and asked[0] == question
            and time.monotonic() - asked[1] < AVAILABILITY_REUSE_SECONDS
        ):
            return (
                "Already looked up moments ago; the openings have not been asked again. If "
                "the caller has heard these times, do not read them all again.\n" + asked[2]
            )
        self._availability_pending = question
        try:
            async with self._working(context, "availability"):
                result = await self._client.availability(body)  # type: ignore[union-attr]
        finally:
            self._availability_pending = None
        if result is None:
            logger.warning("availability: no answer from TradeCatch")
        elif not result.get("ok"):
            logger.warning("availability refused: %s", result.get("reason"))
        else:
            logger.info("availability: %d openings", len(result.get("offers") or []))
        offers = parse_offers(result.get("offers")) if result and result.get("ok") else []
        if result and result.get("ok") and not offers:
            result = {"ok": False, "reason": "no_openings"}
        if offers and result and moving:
            # New times for an existing appointment: book_appointment must not use them.
            self._call.offers = list(offers)
            self._call.timezone = result.get("timezone") or self._call.timezone
            self._call.offers_for = moving.appointment_id
            answer = format_availability(result, offers).replace(
                "call book_appointment with that option number",
                f"call move_appointment with appointment {existing_appointment} and that "
                "option number",
            )
            self._availability_asked = (question, time.monotonic(), answer)
            return answer
        if offers and result:
            self._call.offers_for = None
            self._call.set_offers(
                offers, result.get("serviceId"), result.get("serviceName"), result.get("timezone")
            )
            self._call.availability_checked = True
            # Times were read out: from here a goodbye without a booking is checked once.
            # The model has hung up on "oui, c'est bien ça" without ever booking.
            self._booking_open, self._end_checked = True, False
        answer = format_availability(result, offers)
        if offers:  # a failed or empty lookup may be tried again at once
            self._availability_asked = (question, time.monotonic(), answer)
        return answer

    @function_tool()
    async def book_appointment(
        self, context: RunContext, option: int, details_confirmed: bool = False
    ) -> str:
        """Book one of the times returned by check_availability. Needs the caller's name,
        a valid callback number and the service address saved with record_details, and the
        address read back to the caller. Before calling it, sum up in one natural sentence
        the name, the address, the work and the chosen day and time (the weekday and the
        time, never only "tomorrow"), and get a yes. Say a short
        phrase such as "one moment" first. Tell the caller it is booked only when this
        tool says BOOKED.

        Args:
            option: The number (1, 2, 3...) of the time the caller chose, from the list.
            details_confirmed: True only after the caller said yes to that summary.
        """
        held = self._unanswered("book_appointment", option)
        if held:
            return held
        if self._call.booking:
            return (
                f"Already booked for {self._call.booking.get('label')}. "
                "Do not book again; just confirm it."
            )
        if self._call.offers_for:
            return (
                "These times are for moving an existing appointment. Use move_appointment, "
                "or call check_availability without existing_appointment for a new booking."
            )
        offer = self._call.offer(option)
        uncertain = self._call.uncertain_booking_at
        if offer is not None and uncertain and offer.start_at != uncertain:
            # The earlier request may have gone through: another time could make two.
            return (
                "NOT booked: the earlier booking request got no answer and may already be "
                "made, so no other time can be booked on this call. You may retry that same "
                "time (it can never be booked twice); otherwise tell the caller the team will "
                "confirm their appointment, and take any change as a note."
            )
        if offer is None:
            logger.info("booking held: unknown option")
            return (
                "That option number is not in the list. Re-read the times you were given, "
                "or call check_availability again, and ask which one they want."
            )
        call = self._call
        if call.callback_from_caller_id():
            logger.info("callback number: the caller ID (no other number was saved)")
        slots = call.slots
        missing = [
            name
            for name, key in (
                ("name", "callerName"),
                ("callback number", "callbackE164"),
                ("service address", "serviceAddress"),
            )
            if not slots.get(key)
        ]
        if missing:
            self._booking_open = True
            logger.info("booking held: missing %s", ", ".join(missing))
            return (
                format_booking(
                    {"status": "missing_details", "missing": missing},
                    [],
                    address_missing=[PART_LABELS[p] for p in call.address.missing()]
                    if not call.address.empty
                    else None,
                )
                + " "
                + call.on_file(call.language)
            )
        # Never book at an address the caller has not heard and accepted.
        why = None if call.address_confirmed else call.confirm_address()
        if why is not None:
            self._booking_open = True
            logger.info("booking held: address %s", why)
            if why == "denied":
                return (
                    "NOT booked: the caller said the address is not right. Ask which part is "
                    "wrong, save only that part with record_details, confirm only that part, "
                    "then book."
                )
            return (
                "NOT booked yet: the caller has not confirmed the address. "
                + self._readback_note()
                + " When they say yes, call book_appointment again (if they correct a part, "
                "save it with record_details first)."
            )
        if not details_confirmed:
            self._booking_open = True
            logger.info("booking held: waiting for the yes to the summary")
            callback = (
                ", and that the team will call them back at the number they are calling from"
                if call.callback_is_caller_id()
                else ""
            )
            return (
                "NOT booked yet. First sum up in one short, natural sentence: the name "
                f"({slots.get('callerName')}), the work, and the day and time ({offer.label})"
                f"{callback}. Say the weekday and time, then ask if that is right. "
                "The address is already confirmed, so do not say it again. When they say yes, "
                "call book_appointment "
                "again with details_confirmed true."
            )
        if not self._slot_read_back(offer):
            return (
                "NOT booked yet: the caller has not heard the day and time of this appointment. "
                f'Read it back as "{offer.label}" (the weekday and the time, not just '
                '"tomorrow"), and ask if it is right. When they say yes, '
                "call book_appointment again with details_confirmed true."
            )
        answer = await self._caller_answer()
        if answer is not None and caller_objected(answer):
            # The model says the caller agreed; the caller's own last words say otherwise.
            logger.info("booking held: the caller's last answer is not a clear yes")
            return (
                "NOT booked: the caller's last words were not a yes to your summary. "
                "If they corrected something, save it with record_details; then ask once, "
                "briefly, whether you can book it, and book only after they say yes."
            )
        if not self._booking_enabled():
            logger.warning("booking refused: phone booking is off for this call")
            return format_booking({"status": "request", "reason": "booking_disabled"}, [])

        self._availability_asked = None  # a booking attempt changes what is open
        async with self._book_lock, self._working(context, "booking"):
            if call.booking:
                return f"Already booked for {call.booking.get('label')}."
            result = await self._client.book(  # type: ignore[union-attr]
                self._body(
                    startAt=offer.start_at,
                    serviceId=call.service_id,
                    serviceName=call.service_name,
                    timezone=call.timezone,
                    callerName=slots.get("callerName"),
                    callbackE164=slots.get("callbackE164"),
                    serviceAddress=slots.get("serviceAddress"),
                    # The server re-checks the address and refuses an incomplete one.
                    strictAddress=True,
                    issue=call.report_slots().get("issue"),
                )
            )
        alternatives: list = []
        status = result.get("status") if result else None
        # Status and reason codes only: nothing the caller said.
        log = logger.info if status == "confirmed" else logger.warning
        log("booking result: %s %s", status or "no answer", (result or {}).get("reason") or "")
        self._booking_open = status != "confirmed"
        if status == "confirmed" and result:
            self._call.uncertain_booking_at = None
            self._call.booking = {
                "appointmentId": str(result.get("appointmentId") or ""),
                "startAt": str(result.get("startAt") or offer.start_at),
                "label": str(result.get("label") or offer.label),
            }
        elif result is None:
            self._call.uncertain_booking_at = offer.start_at
            logger.warning("booking request got no answer; only that time may be retried")
        elif status == "taken" and result:
            alternatives = parse_offers(result.get("offers"))
            self._call.set_offers(alternatives, None, None, result.get("timezone"))
        return format_booking(result, alternatives)

    # -- existing appointments and texts ------------------------------

    @function_tool()
    async def find_appointment(self, context: RunContext, caller_name: str | None = None) -> str:
        """Find the caller's own upcoming appointments: when, which service, which
        technician. Use it when they ask about, want to move or cancel an appointment, or
        ask where the technician is. Only appointments booked under the number they are
        calling from and the name they give are found.

        Args:
            caller_name: The name the appointment is under, if you have not recorded it.
        """
        if not self._booking_enabled():
            return format_found({"status": "disabled"}, [])
        self._call.update(caller_name=caller_name)
        if not self._call.slots.get("callerName"):
            return format_found({"status": "name_needed"}, [])
        if not is_e164(self._call.from_e164):
            return format_found({"status": "caller_unknown"}, [])
        async with self._working(context):
            result = await self._client.appointments(  # type: ignore[union-attr]
                self._body(action="find", callerName=self._call.slots.get("callerName"))
            )
        found = parse_appointments(result.get("appointments")) if result else []
        if result and result.get("status") == "found" and not found:
            result = {"status": "not_found"}
        self._call.appointments = found
        self._call.offers_for = None
        return format_found(result, found)

    @function_tool()
    async def move_appointment(self, context: RunContext, appointment: int, option: int) -> str:
        """Move one of the caller's appointments to a new time. First call
        check_availability with existing_appointment, read out the times, and let the
        caller choose. Say it is moved only when this tool says MOVED.

        Args:
            appointment: The appointment number from find_appointment.
            option: The number of the new time the caller chose.
        """
        held = self._unanswered("move_appointment", option)
        if held:
            return held
        found = self._call.found(appointment)
        if found is None:
            return "That appointment number is not in the list. Call find_appointment first."
        if self._call.offers_for != found.appointment_id:
            return (
                "There are no new times for this appointment yet. Call check_availability "
                f"with existing_appointment={appointment} first."
            )
        offer = self._call.offer(option)
        if offer is None:
            return "That option number is not in the list of new times. Ask which one they want."
        if not self._booking_enabled():
            return format_move({"status": "disabled"}, [], appointment)
        self._availability_asked = None
        async with self._book_lock, self._working(context):
            result = await self._client.appointments(  # type: ignore[union-attr]
                self._body(
                    action="move",
                    callerName=self._call.slots.get("callerName"),
                    appointmentId=found.appointment_id,
                    startAt=offer.start_at,
                )
            )
        alternatives: list = []
        status = result.get("status") if result else None
        if status == "moved" and result:
            label = str(result.get("label") or offer.label)
            self._call.appointments[appointment - 1] = FoundAppointment(
                found.appointment_id, label, found.service_name, found.technician, found.status
            )
            self._call.appointment_changes.append({"change": "moved", "label": label})
            self._call.offers, self._call.offers_for = [], None
        elif status == "taken" and result:
            alternatives = parse_offers(result.get("offers"))
            self._call.offers = alternatives
        return format_move(result, alternatives, appointment)

    @function_tool()
    async def cancel_appointment(
        self, context: RunContext, appointment: int, caller_confirmed: bool
    ) -> str:
        """Cancel one of the caller's appointments. Before calling it, say which
        appointment (date and time) will be canceled and get a clear yes. Say it is
        canceled only when this tool says CANCELED.

        Args:
            appointment: The appointment number from find_appointment.
            caller_confirmed: True only after the caller clearly said yes to canceling it.
        """
        held = self._unanswered("cancel_appointment", appointment)
        if held:
            return held
        found = self._call.found(appointment)
        if found is None:
            return "That appointment number is not in the list. Call find_appointment first."
        if not caller_confirmed:
            return (
                "Not canceled. First ask the caller to confirm canceling the appointment of "
                f"{found.label}, then call this again with caller_confirmed true."
            )
        if not self._booking_enabled():
            return format_cancel({"status": "disabled"})
        self._availability_asked = None
        async with self._book_lock, self._working(context):
            result = await self._client.appointments(  # type: ignore[union-attr]
                self._body(
                    action="cancel",
                    callerName=self._call.slots.get("callerName"),
                    appointmentId=found.appointment_id,
                )
            )
        if result and result.get("status") == "canceled":
            self._call.appointment_changes.append({"change": "canceled", "label": found.label})
            del self._call.appointments[appointment - 1]
            self._call.offers, self._call.offers_for = [], None
        return format_cancel(result)

    @function_tool()
    async def text_caller(
        self,
        context: RunContext,
        what: Literal["business_info", "appointment"],
        appointment: int | None = None,
    ) -> str:
        """Text the caller, at the number they are calling from, when they ask for it.
        "business_info": the business's address, phone and hours. "appointment": the date
        and time of one of their appointments from find_appointment. The system writes the
        words; you cannot add anything. Say it was sent only when this tool says SENT.

        Args:
            what: "business_info" or "appointment".
            appointment: For "appointment": its number from find_appointment.
        """
        if not self._texts_enabled() or not is_e164(self._call.from_e164):
            return format_text({"status": "unavailable"})
        appointment_id = None
        if what == "appointment":
            found = self._call.found(appointment) if appointment is not None else None
            if found is None:
                return (
                    "Call find_appointment first, then text_caller with that appointment's "
                    "number."
                )
            appointment_id = found.appointment_id
        async with self._working(context):
            result = await self._client.appointments(  # type: ignore[union-attr]
                self._body(
                    action="text",
                    kind=what,
                    appointmentId=appointment_id,
                    callerName=self._call.slots.get("callerName"),
                )
            )
        return format_text(result)

    def _log_transfer(self, event: str, *, level: int = logging.INFO, **fields: Any) -> None:
        """One structured transfer event. Never a phone number, a key or caller speech."""
        safe = transfer_event(event, call_id=self._call.call_id, **fields)
        logger.log(level, format_event(safe), extra={"transfer": safe})

    def _caller_present(self) -> bool:
        """False only when the room is known and the caller's SIP participant has left."""
        room = getattr(self._ctx, "room", None) if self._ctx is not None else None
        participants = getattr(room, "remote_participants", None)
        if not isinstance(participants, Mapping):
            return True  # unknown: never block a transfer on a missing attribute
        return self._sip_identity in participants

    @function_tool()
    async def transfer_to_human(
        self, context: RunContext, department: str | None = None
    ) -> str:
        """Put the caller through to a person on the phone, now. Call this when the caller
        asks to speak with someone: a human, the owner, a manager, someone from the team, or
        a department. NOT when they want a specialist or technician to come to them: that is
        an appointment. If they only say they want one, first ask which they mean. Saying
        you will transfer without calling this tool does nothing. The tool says the transfer
        announcement itself, rings the business's own configured line while the caller
        waits, and returns what really happened.

        Args:
            department: Optional name of a department the caller asked for, exactly as
                offered. Never a phone number.
        """
        named = bool((department or "").strip())
        if not named and not self._transferring and not self._keep_job_alive:
            question = self._ask_intent()
            if question is not None:
                return question
        # In danger, "someone" is whoever answers now: the emergency line, at any hour.
        emergency = self._is_emergency() and not named
        return await self.transfer_call(
            context, "emergency" if emergency else "caller_request", department
        )

    @function_tool()
    async def transfer_emergency(self, context: RunContext) -> str:
        """Connect the caller with the business's emergency contact. Call this for an
        emergency: gas smell, fire or smoke, carbon-monoxide alarm, flooding (water pouring
        in that the caller cannot stop), sparking or burning electrical, no heat in freezing
        weather, or an injury. A leak or overflow that stops once the water is shut off, a
        clogged drain or toilet, a drip or no hot water is NOT an emergency: give the safety
        tip and take the request as usual. If anyone is in danger, first tell the caller to
        hang up and call 911, then call this tool. 911 is never a transfer destination. The
        tool says the announcement itself and returns what really happened; if nobody
        answers, the caller stays with you.
        """
        return await self.transfer_call(context, "emergency")

    async def transfer_call(
        self,
        context: RunContext,
        reason: Literal["caller_request", "emergency"],
        department: str | None = None,
    ) -> str:
        """The transfer itself, shared by transfer_to_human and transfer_emergency.

        Not a tool: the model reaches it only through those two, and neither can
        pass a phone number. A transfer counts as connected only when LiveKit says
        so, and only a screened (warm) transfer confirms that a person answered.
        """
        emergency = reason == "emergency"
        if emergency:
            self._call.emergency = True
        self._person_asked_at = None  # whatever happens next, the request was taken up
        self._log_transfer(
            "transfer_requested",
            reason=reason,
            emergency=emergency,
            language=self._call.language,
            mechanism=self._transfer_settings.mode,
        )
        if self._keep_job_alive:
            return "The caller is already connected to a person. Say nothing more."
        if self._transferring:
            return "A transfer is already in progress. Say nothing more."
        self._emergency_taken_up = self._emergency_taken_up or emergency

        cfg = self._cfg if self._has_config else None
        settings = self._transfer_settings
        if self._retry_config and self._client and self._sip_identity and self._caller_present():
            # Recover routing only. Never enable booking or bypass a caller
            # policy discovered after the fallback greeting.
            self._transferring = True
            try:
                async with self._working(context):
                    fresh = await self._client.fetch_business_config(
                        self._call.number, self._call.from_e164 or "anonymous"
                    )
                if fresh and fresh.get("answering") is not False and "callerPolicy" not in fresh:
                    cfg = fresh
                    settings = with_business_settings(settings, fresh)
                    logger.info("recovered transfer settings after initial config failure")
                elif not self._client.config_retryable:
                    self._retry_config = False
            finally:
                self._transferring = False
        # The operator's numbers for this line (AGENT_TRANSFER_NUMBERS): what rings when
        # the profile has no line or never loaded, and backups after its own lines.
        cfg = with_env_lines(cfg, self._env_lines)
        if cfg is not None and self._env_lines:
            logger.info("transfer numbers from the environment for this line: %d", len(self._env_lines))
        if not cfg or not self._sip_identity:
            self._log_transfer("transfer_failed", level=logging.ERROR, failure="no_config")
            return (
                "Transfers are unavailable on this call. Apologize briefly and "
                "take the caller's details for a callback."
                + (" Tell them to hang up and call 911 if anyone is in danger." if emergency else "")
            )
        if self._closing or not self._caller_present():
            self._log_transfer("transfer_failed", failure="caller_left")
            return "The caller has already left the call. Say nothing more."

        plan = plan_transfer(
            cfg,
            reason,
            department,
            business_number=self._call.number,
            caller=self._call.from_e164,
        )
        if plan.rejected:
            # A saved line that must never ring (a loop, 911, a premium number...).
            logger.error("transfer lines skipped as unsafe: %s", ",".join(plan.rejected))
        if not plan.targets:
            if plan.rejected:
                self._call.transfer = _transfer_record("", False, "")
            self._log_transfer(
                "transfer_failed",
                level=logging.WARNING,
                failure="invalid_destination" if plan.rejected else "no_destination",
                rejected=",".join(plan.rejected) or None,
                emergency=emergency,
            )
            self._log_fallback(emergency)
            return plan.refusal or "No transfer is possible. Offer a callback."

        if settings.mode == "off":
            # A configuration problem, not a business rule: make it loud in the logs.
            logger.error("transfer requested but unavailable: %s", settings.problem)
            self._call.transfer = _transfer_record(plan.targets[0].name, False, "")
            self._log_transfer(
                "transfer_failed", level=logging.ERROR, failure="unavailable", emergency=emergency
            )
            self._log_fallback(emergency)
            return failure_message(
                TransferFailure("unavailable"),
                emergency=emergency,
                attempts=0,
                can_retry=False,
            )
        if self._transfer_rounds >= MAX_TRANSFER_ROUNDS and not (
            emergency and self._emergency_rounds == 0
        ):
            self._log_fallback(emergency)
            return rounds_spent_message(emergency=emergency)

        self._transferring = True
        self._transfer_rounds += 1
        self._emergency_rounds += emergency
        try:
            outcome, attempts, target = await self._run_transfer(
                context, plan, settings, emergency
            )
        finally:
            self._active_transfer = None
        if outcome.connected:
            # Only a screened transfer heard the person say yes (or press 1). A REFER
            # that LiveKit reports successful may still have reached a voicemail.
            confirmed = outcome.mechanism == "warm"
            self._call.transfer = _transfer_record(target.name, True, outcome.mechanism, confirmed)
            self._call.end_reason = "completed"
            self._closing = True
            if confirmed:
                logger.info("HUMAN ANSWER CONFIRMED (%s, %s)", outcome.mechanism, target.name)
            else:
                logger.info(
                    "TRANSFER REQUEST ACCEPTED (%s, %s); human answer not confirmed",
                    outcome.mechanism,
                    target.name,
                )
            self._log_transfer(
                "transfer_accepted",
                mechanism=outcome.mechanism,
                target=target.name,
                attempt=attempts,
                answer_confirmed=confirmed,
                emergency=emergency,
            )
            if attempts > 1:
                self._log_transfer(
                    "transfer_fallback_completed", result="connected", attempts=attempts
                )
            if outcome.mechanism != "blind":
                # After a screened transfer LiveKit's task has already installed the
                # "either side left" hook; a line dialed into the room needs ours.
                self._stay_until_call_ends(watch_room=outcome.mechanism == "bridge")
            self._leave_call()
            if confirmed:
                return "The caller is now connected to a person. Say nothing more."
            return "The call has been handed to the team's phone line. Say nothing more."

        self._transferring = False
        self._call.transfer = _transfer_record(target.name, False, outcome.mechanism)
        failure = outcome.failure or TransferFailure("provider_error")
        logger.warning("transfer did not connect (%s)", _why(outcome))
        if failure.kind != "caller_left":
            self._log_fallback(emergency)
        return failure_message(
            failure,
            emergency=emergency,
            attempts=attempts,
            can_retry=self._transfer_rounds < MAX_TRANSFER_ROUNDS,
        )

    def _log_fallback(self, emergency: bool) -> None:
        """No line connected: the caller stays with the agent for a callback.

        The owner's alert is sent by TradeCatch when the call report arrives with a
        failed transfer (and, for an emergency, as an urgent call).
        """
        result = "urgent_callback" if emergency else "callback_offered"
        self._log_transfer("transfer_fallback_started", next=result, emergency=emergency)
        self._log_transfer("transfer_fallback_completed", result=result, emergency=emergency)

    async def _run_transfer(
        self,
        context: RunContext,
        plan: TransferPlan,
        settings: TransferSettings,
        emergency: bool,
    ) -> tuple[TransferOutcome, int, TransferTarget]:
        """Try each line in the plan until one connects. Never raises."""
        language = phrases.LANGUAGE_NAMES.get(self._call.language, self._call.language)
        started = time.monotonic()
        attempts = 0
        target = plan.targets[0]
        outcome = TransferOutcome(False, TransferFailure("provider_error"))
        try:
            # Hold the floor so nothing else is said while the person is being reached.
            async with context.foreground():
                await self._say_hold_line(context, self._call.language, emergency)
                for candidate in plan.targets:
                    spent = time.monotonic() - started
                    if attempts and spent + settings.ring_seconds > settings.budget_seconds:
                        break
                    if attempts:
                        self._log_transfer(
                            "transfer_fallback_started", next=candidate.name, attempt=attempts + 1
                        )
                        await asyncio.sleep(BETWEEN_ATTEMPTS_SECONDS)
                    target = candidate
                    attempts += 1
                    record = self._begin_attempt(target, settings.mode, emergency)
                    outcome = await self._attempt(target, settings, language, emergency)
                    self._end_attempt(record, outcome)
                    if outcome.connected:
                        break
                    self._log_attempt_failure(outcome, target, attempts)
                    if outcome.failure is None or not outcome.failure.try_next:
                        break
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("transfer failed unexpectedly")
            outcome = TransferOutcome(False, TransferFailure("provider_error"))
        return outcome, attempts, target

    def _begin_attempt(
        self, target: TransferTarget, mechanism: str, emergency: bool | None = None
    ) -> TransferAttempt:
        """One line starts ringing: kept for the call report, even if the call ends now."""
        record = TransferAttempt(
            target.name,
            mechanism,
            self._call.emergency if emergency is None else emergency,
            phone=target.number,
        )
        self._call.transfer_attempts.append(record)
        return record

    def _end_attempt(self, record: TransferAttempt, outcome: TransferOutcome) -> None:
        if outcome.connected:
            record.end("connected")
            return
        failure = outcome.failure or TransferFailure("provider_error")
        record.end(failure.kind, failure.sip_status)

    def _log_attempt_failure(
        self, outcome: TransferOutcome, target: TransferTarget, attempt: int
    ) -> None:
        failure = outcome.failure or TransferFailure("provider_error")
        logger.info("transfer attempt %d failed (%s)", attempt, _why(outcome))
        fields: dict[str, Any] = {
            "failure": failure.kind,
            "sip_status": failure.sip_status,
            "mechanism": outcome.mechanism,
            "target": target.name,
            "attempt": attempt,
            "seconds": self._call.transfer_attempts[-1].seconds,
        }
        self._log_transfer("transfer_failed", level=logging.WARNING, **fields)
        if failure.kind in ("no_answer", "timeout"):
            self._log_transfer("transfer_timeout", level=logging.WARNING, **fields)

    async def _say_hold_line(
        self, context: RunContext, language: str | None, emergency: bool
    ) -> None:
        """Tell the caller to hold: "Bien sûr, je vous transfère maintenant. Donnez-moi une
        petite seconde." A slow or failed announcement never blocks ringing.

        The fixed sentence goes straight to the voice (session.say): no model turn to
        wait for, nothing improvised, and it cannot be swallowed by a model reply. When it
        was asked of the model instead, the transfers code started (2026-12-18 13:57, 13:59)
        rang with no announcement at all: the caller heard silence, then hold music.
        A speech-to-speech voice without a separate voice still needs the model.
        """
        session = context.session
        # The 911 advice comes first when the caller described a danger and has not had it.
        first = self._safety_line_due() if emergency else ""
        announced = self._transfer_announced_at
        already = (
            announced is not None
            and time.monotonic() - announced < ANNOUNCED_TRANSFER_RECENT_SECONDS
        )
        try:
            if getattr(session, "tts", None) is not None:
                speech = session.say(
                    f"{first} {transfer_announcement(language, emergency, already_announced=already)}".strip(),
                    allow_interruptions=False,
                )
            else:
                speech = session.generate_reply(
                    instructions=hold_line(language, emergency, first),
                    allow_interruptions=self._server_turns(),
                )
            if not await self._spoken(speech):
                logger.warning("the hold announcement took too long; ringing anyway")
        except Exception:
            logger.warning("could not announce the hold", exc_info=True)

    def _server_turns(self) -> bool:
        """The voice model decides the turns itself and refuses uninterruptible replies."""
        model = getattr(self.session, "llm", None)
        return isinstance(model, RealtimeModel) and bool(model.capabilities.turn_detection)

    async def _spoken(self, speech: Any) -> bool:
        """Wait for one fixed sentence to be heard. False if it takes too long."""

        async def finished() -> None:
            await speech

        done, _ = await asyncio.wait({self._spawn(finished())}, timeout=HOLD_LINE_TIMEOUT_SECONDS)
        return bool(done)

    async def _say_fixed(self, sentence: str) -> None:
        """Say one fixed sentence, word for word, and wait for it. Never raises."""
        session = self.session
        try:
            if getattr(session, "tts", None) is not None:
                speech = session.say(sentence, allow_interruptions=False)
            else:
                speech = session.generate_reply(
                    instructions=say_exactly(self._call.language, sentence),
                    allow_interruptions=self._server_turns(),
                )
            await self._spoken(speech)
        except Exception:
            logger.warning("could not say the safety line", exc_info=True)

    async def _attempt(
        self,
        target: TransferTarget,
        settings: TransferSettings,
        language: str,
        emergency: bool,
    ) -> TransferOutcome:
        if settings.mode not in ("warm", "bridge"):
            return await refer_transfer(
                identity=self._sip_identity or "", number=target.number, settings=settings
            )
        task: ScreenedTransfer | DirectTransfer
        model = getattr(self.session, "llm", None)
        realtime_in_place = isinstance(model, RealtimeModel) and not model.capabilities.manual_function_calls
        # Code-started transfers have no tool call to await LiveKit's task in.
        screen_in_place = settings.mode == "warm" and (realtime_in_place or self._transfer_from_code)
        if settings.mode == "bridge":
            task = DirectTransfer(
                target=target,
                settings=settings,
                caller_id=self._caller_id(),
                session=self.session,
            )
        else:
            consult = None
            if screen_in_place and realtime_in_place:
                # The duplex caller model can stay on hold, but it cannot reliably
                # start a second conversation before the recipient says hello.
                voice = cascade_settings(os.environ)
                # The person is addressed in the call's language. "multi" mishears short
                # French answers on phone audio (live_eval/stt_bench.py), and a lost
                # "oui" is a lost transfer.
                spoken = self.heard_language() or self._call.language
                consult = {
                    "stt": inference.STT(
                        voice.stt,
                        language=stt_language(spoken)
                        if spoken in STT_PIN_LANGUAGES
                        else voice.stt_language,
                    ),
                    "llm": inference.LLM(voice.llm),
                    "tts": _backup_voice(receptionist_name(self._cfg), self._call.language),
                    "vad": self.session.vad,
                    "turn_handling": {"turn_detection": "vad"},
                }
            task = ScreenedTransfer(
                target=target,
                settings=settings,
                language_name=language,
                emergency=emergency,
                facts=self._call.report_slots(),
                caller_id=self._caller_id(),
                business_name=str(self._cfg.get("businessName") or ""),
                consult=consult,
                lines=screening_lines(
                    language=self._call.language,
                    emergency=emergency,
                    facts=self._call.report_slots(),
                    business_name=str(self._cfg.get("businessName") or ""),
                    agent_name=receptionist_name(self._cfg),
                ),
            )
        self._active_transfer = task
        try:
            if screen_in_place:
                await task.screen_in_place(self.session)
            else:
                await task
        except ToolError:
            pass  # the reason is on task.failure
        except asyncio.CancelledError:
            task.abort("caller_left")
            raise
        except Exception:
            logger.exception("%s transfer raised", settings.mode)
            task.abort("provider_error")
        finally:
            self._active_transfer = None
        return task.outcome()

    def _leave_call(self) -> None:
        """A person has the call: the model must neither listen nor speak, and ends."""
        session = self.session
        with contextlib.suppress(Exception):
            session.output.set_audio_enabled(False)
        with contextlib.suppress(Exception):
            session.input.set_audio_enabled(False)
        with contextlib.suppress(Exception):
            # Not delete_room: that would hang up on both of them.
            session.shutdown(drain=False)

    def _stay_until_call_ends(self, *, watch_room: bool) -> None:
        """Keep this process running so the call is ended when either side leaves.

        `watch_room` installs the hook that does that. A screened transfer already has
        one (LiveKit adds it when it merges the calls); a contractor dialed straight
        into the room does not.
        """
        self._keep_job_alive = True
        self._connected_at = time.monotonic()
        self._stop_language_detection()
        ctx = self._ctx
        if ctx is None:
            return
        with contextlib.suppress(Exception):
            ctx.add_shutdown_callback(self._report_talk_time)
        if watch_room:
            with contextlib.suppress(Exception):
                delete_room_when_a_party_leaves(ctx.room)
        with contextlib.suppress(Exception):
            asyncio.get_running_loop().call_later(
                CONNECTED_JOB_MAX_SECONDS, ctx.shutdown, "connected call limit"
            )

    async def _report_talk_time(self) -> None:
        """The two people have hung up: log and send how long they talked. The call's own
        report left when the receptionist did, so this one only adds to it."""
        if self._connected_at is None:
            return
        talked = round(time.monotonic() - self._connected_at)
        self._connected_at = None
        transfer = self._call.transfer or {}
        self._log_transfer(
            "transfer_ended",
            seconds=talked,
            target=transfer.get("targetName"),
            mechanism=transfer.get("mechanism"),
        )
        if self._client is None or not self._call.number:
            return
        try:
            # Sent first, it would close the call record before its details arrive.
            await asyncio.wait_for(self._report_sent.wait(), timeout=REPORT_WAIT_SECONDS)
        except asyncio.TimeoutError:
            return
        body = self._body(
            transfer={
                "targetName": str(transfer.get("targetName") or "")[:80],
                "completed": True,
                "talkSeconds": talked,
            }
        )
        if not await self._client.report(body):
            logger.warning("the transferred conversation's length was not recorded")

    @function_tool()
    async def request_callback(
        self,
        context: RunContext,
        preferred_time: str | None = None,
        reason: str | None = None,
    ) -> str:
        """Note that the caller wants the team to call them back: after a transfer nobody
        answered, or whenever they ask for it. It does not schedule a call, so never
        promise an exact time.

        Args:
            preferred_time: When it suits the caller, in their words ("demain matin").
            reason: What the callback is about, in one short sentence, if they said it.
        """
        kept = dict(self._call.callback or {})
        for key, value in (("preferredTime", preferred_time), ("reason", reason)):
            text = clean_fact(value, 200)
            if text:
                kept[key] = text
        first = self._call.callback is None
        self._call.callback = kept
        if first:
            self._log_transfer("callback_requested", emergency=self._call.emergency)
        missing = []
        if "callerName" not in self._call.slots:
            missing.append("the caller's name")
        if "callbackE164" not in self._call.slots:
            missing.append(
                "the number to call back (ask if the number they are calling from is right, then "
                "save callback_same_as_caller_id=true)"
                if is_e164(self._call.from_e164)
                else "the number to call back"
            )
        if missing:
            return (
                "The callback request is noted. Still missing: "
                + " and ".join(missing)
                + ". Ask for it, one question at a time, and save it with record_details."
            )
        return (
            "The callback request is noted and the team will see it. Tell the caller briefly "
            "that the team will call them back; do not promise an exact time."
        )

    @function_tool()
    async def end_call(self, context: RunContext) -> str:
        """Hang up. Call this only after you have said goodbye and the caller has
        nothing left to ask. Never while a booking or transfer is in progress, and never
        right after answering a question: first ask one relevant follow-up (what they need,
        or the next detail the team lacks) and wait for the answer."""
        if self._transferring or self._busy > 0:
            return "Something is still in progress. Do not hang up yet."
        # One check, never a trap: a caller who cannot or will not give a detail is let go
        # on the second try. The point is that the model does not wave goodbye while the
        # address, the time or the problem is still missing.
        if not self._end_checked:
            self._end_checked = True
            gap = self._incomplete_request()
            if gap:
                return gap
        self._closing = True
        if self._call.end_reason is None:
            self._call.end_reason = "completed"
        await context.wait_for_playout()
        await self._hang_up()
        return "Call ended."

    def _incomplete_request(self) -> str | None:
        """Why the call should not end yet, or None when nothing the team needs is missing."""
        if self._call.transfer and self._call.transfer.get("completed"):
            return None
        if self._booking_open and not self._call.booking and self._booking_enabled():
            return (
                "Do not hang up yet: the appointment is NOT booked. Finish it with "
                "book_appointment, or tell the caller plainly that it is not booked and that "
                "the team will call back, then call end_call again."
            )
        needed = self._call.still_needed()
        if needed:
            return (
                "Do not hang up yet: the team still needs "
                + "; ".join(needed)
                + ". Ask for it now, one question at a time, save it with record_details, "
                "then say goodbye and call end_call again. If the caller cannot or will not "
                "give it, say the team will follow up and call end_call again."
            )
        callers = sum(1 for t in self._call.transcript if t.get("speaker") == "caller")
        if not self._call.slots and callers >= 3:
            return (
                "Nothing from this call is saved yet. If the caller wanted anything (work, a "
                "visit, a quote, a message), call record_details now with what they told you "
                "and ask for what is missing; otherwise call end_call again."
            )
        return None


def _transfer_record(
    target_name: str, completed: bool, mechanism: str, answer_confirmed: bool = False
) -> dict[str, Any]:
    """What the call report says about the transfer.

    `completed` means the call left the agent for a person's line; only
    `answerConfirmed` means a person was heard accepting it.
    """
    return {
        "targetName": target_name,
        "completed": completed,
        "answerConfirmed": bool(completed and answer_confirmed),
        "mechanism": mechanism,
    }


def _why(outcome: TransferOutcome) -> str:
    """A log-safe reason (no phone numbers, no caller speech)."""
    failure = outcome.failure
    if failure is None:
        return "connected" if outcome.connected else "unknown"
    code = f", sip {failure.sip_status}" if failure.sip_status else ""
    return f"{outcome.mechanism or 'transfer'}: {failure.kind}{code}"


server = AgentServer(shutdown_process_timeout=SHUTDOWN_SECONDS)


def prewarm(proc: Any) -> None:
    """Load the voice-activity model once per worker process, not once per call.

    Only the cloned-voice pipeline needs it; if the plugin is missing or fails
    to load, those calls use the standard voice and nothing else is affected.
    The standard voice's model code is imported here too: loading it on the first
    use blocked each call's event loop for about a second before the greeting.
    """
    try:
        import livekit.agents.inference.realtime  # noqa: F401
    except Exception:
        logger.warning("realtime voice model not preloaded", exc_info=True)
    try:
        # The ElevenLabs pipeline's model streaming code: imported on the first reply, it
        # blocked a live call's event loop for 108 ms just before the greeting (2026-12-18
        # 14:00:56), and a blocked loop is a gap in the audio the caller hears.
        import openai.lib.streaming.chat._completions  # noqa: F401
    except Exception:
        logger.debug("model streaming code not preloaded", exc_info=True)
    try:
        from livekit.plugins import silero

        # LiveKit's defaults unless AGENT_VAD_* is set (see vad_settings.py).
        vad_options = vad_load_options(os.environ)
        proc.userdata["vad"] = silero.VAD.load(**vad_options)
        logger.info(describe_vad(vad_options))
    except Exception:
        logger.warning("voice-activity model not preloaded; cloned voice unavailable", exc_info=True)


server.setup_fnc = prewarm


def build_custom_voice_session(
    custom: CustomVoice,
    vad: Any,
    options: dict[str, Any],
    language: str | None = None,
    name: str | None = None,
) -> AgentSession:
    """Speech-to-text -> LLM -> an ElevenLabs voice (the owner's clone or the standard one).

    The text-to-speech is wrapped in a fallback chain: if ElevenLabs errors or
    times out mid-call, the same sentence is spoken by a standard voice instead
    of leaving the caller in silence. Plugins are imported here so a deployment
    without them keeps working with the standard voice.

    `language` pins the voice's pronunciation when the line offers one language;
    otherwise it is pinned once the caller's language is known (`pin_voice_language`).
    """
    from livekit.agents import tts as lk_tts
    from livekit.plugins import elevenlabs

    settings = cascade_settings(os.environ)
    delivery = delivery_settings(os.environ)
    cloned = elevenlabs.TTS(
        voice_id=custom.voice_id,
        model=custom.model,
        api_key=os.environ["ELEVENLABS_API_KEY"],
        # Raw PCM, not the plugin's default 32 kbps MP3: nothing to decode, no MP3
        # artifacts on a voice that is already squeezed into a phone line, and no
        # encoder padding swallowing the end of the last word.
        encoding=VOICE_ENCODING,
        **({"language": language} if language else {}),
        **({"voice_settings": elevenlabs.VoiceSettings(**delivery)} if delivery else {}),
    )
    session_options = dict(options)
    session_options["turn_handling"] = cascade_turn_handling(options.get("turn_handling"))
    return AgentSession(
        stt=_speech_to_text(settings, language),
        llm=_language_model(settings.llm),
        # The stand-in voice has the persona's sex and the call's language, never a default
        # voice that would answer as another person halfway through a sentence.
        tts=lk_tts.FallbackAdapter([cloned, _backup_voice(name, language)]),
        vad=vad,
        **session_options,
    )


# A tool with more optional fields than this is described without the strict schema.
STRICT_OPTIONAL_FIELDS = 5
# Tools whose result changes nothing in a question already asked in the same reply.
QUIET_TOOLS = frozenset({"record_details", "set_language"})
# Reasoning effort once the caller has described a danger (see _ReceptionistLLM).
EMERGENCY_REASONING = "low"
# A mere hint of danger keeps the model thinking for this many caller turns.
DOUBT_LINES = 2


@functools.cache
def _brief_tool(tool: Any) -> Any:
    """`tool` as the model should see it: a long form of optional fields is sent non-strict.

    A strict schema makes the model write every field, null or not. record_details has 19:
    124 tokens for one street address, against 35 without the nulls, and half a second of
    silence each time (measured 2026-12-28). The arguments are still validated when the tool
    runs, and a field left out takes its default, exactly as a null did.
    """
    if not isinstance(tool, FunctionTool):
        return tool
    schema = build_legacy_openai_schema(tool)["function"]
    parameters = schema["parameters"]
    optional = len(parameters.get("properties", {})) - len(parameters.get("required", []))
    if optional <= STRICT_OPTIONAL_FIELDS:
        return tool

    async def described_only(raw_arguments: dict[str, object]) -> None:
        """Never called: the session runs the agent's own tool of the same name."""

    return function_tool(described_only, raw_schema=schema)


def _danger_described(chat_ctx: Any) -> bool:
    """The caller described an emergency at some point in this conversation, or may have in
    their last words ("there's a weird smell"): worth thinking about before answering."""
    lines = [i.text_content for i in chat_ctx.items if getattr(i, "role", None) == "user"]
    for line in lines:
        heard = classify_urgency(line)
        if heard is not None and heard.level == EMERGENCY:
            return True
    return any(possible_danger(line) for line in lines[-DOUBT_LINES:])


class _ReceptionistLLM(inference.LLM):
    """LiveKit Inference for a phone call: answers without thinking first, except in an
    emergency, and with long optional forms described by _brief_tool.

    Without reasoning the model gave the 911 advice but called transfer_emergency in 13 of
    48 emergencies; at EMERGENCY_REASONING it did in 40 of 48, as at the provider's own
    default (measured 2026-12-28).
    """

    def __init__(self, model: str, *, effort: str | None = None, **options: Any) -> None:
        super().__init__(model, **options)
        self._effort = effort

    def chat(
        self, *, chat_ctx: Any, tools: list[Any] | None = None, extra_kwargs: Any = None, **options: Any
    ) -> Any:
        extra = dict(extra_kwargs or {})
        effort = self._effort
        if effort == "none" and _danger_described(chat_ctx):
            effort = EMERGENCY_REASONING
        if effort:
            extra.setdefault("reasoning_effort", effort)
        return super().chat(
            chat_ctx=chat_ctx, tools=[_brief_tool(t) for t in tools or []], extra_kwargs=extra, **options
        )


def _language_model(model: str) -> Any:
    """The model behind the ElevenLabs pipeline, told not to think before it speaks."""
    options: dict[str, Any] = {}
    if llm_priority(os.environ):
        options["inference_class"] = "priority"
    return _ReceptionistLLM(model, effort=llm_reasoning(os.environ, model), **options)


def _speech_to_text(settings: Any, language: str | None) -> Any:
    """Deepgram with Québec street and city names as key terms and numbers as digits.
    Falls back to the plain model if the options are refused, so a call is never lost
    to a speech-to-text option."""
    from livekit.agents import stt as lk_stt

    extra = stt_extra(os.environ, keyterms())
    spoken = stt_language(language) if language else settings.stt_language
    plain = inference.STT(settings.stt, language=spoken)
    try:
        tuned = inference.STT(settings.stt, language=spoken, extra_kwargs=extra)
    except Exception:
        logger.warning("speech-to-text options refused; using the plain model", exc_info=True)
        return plain
    # A provider refuses options when the stream connects, not here (Deepgram answered
    # 400 to a keyterm list that was too long): the plain model then takes over, so a
    # call never goes deaf over an option.
    return lk_stt.FallbackAdapter([tuned, plain], max_retry_per_stt=0)


def _backup_voice(name: str | None, language: str | None) -> Any:
    """The stand-in synthetic voice: the persona's sex (voice.backup_tts) and, once known,
    the call's language, so French is not read with English phonetics."""
    descriptor = backup_tts(os.environ, name)
    return inference.TTS(descriptor, language=language) if language else inference.TTS(descriptor)


def pin_voice_language(tts: Any, language: str) -> bool:
    """Make the ElevenLabs voice pronounce `language` (with its text normalization:
    numbers, times, addresses). Without it the multilingual model guesses the
    language sentence by sentence, and a short French line can come out with English
    phonetics. True if an ElevenLabs voice was found and told."""
    voices = getattr(tts, "_tts_instances", None) or [tts]
    pinned = False
    for voice in voices:
        module = type(voice).__module__
        # ElevenLabs voices, and the LiveKit Inference stand-in voice: same speaker,
        # new language, on the next sentence.
        if module.startswith("livekit.plugins.elevenlabs") or module.startswith(
            "livekit.agents.inference"
        ):
            voice.update_options(language=language)
            pinned = True
    return pinned


def build_session(
    cfg: dict[str, Any] | None, vad: Any, options: dict[str, Any]
) -> AgentSession:
    """The session for this call: the business's cloned voice, else the operator's
    standard ElevenLabs voice, else the realtime voice. Logs which one answers, so
    a live call shows the voice production really loaded."""
    custom = call_voice(cfg, os.environ)
    if custom is not None and vad is not None:
        languages = phrases.enabled_languages(cfg)
        try:
            session = build_custom_voice_session(
                custom,
                vad,
                options,
                languages[0] if len(languages) == 1 else None,
                receptionist_name(cfg),
            )
            logger.info("voice for this call: %s", custom.describe())
            return session
        except Exception:
            # Never let a voice problem stop the call from being answered.
            logger.exception("ElevenLabs voice unavailable; answering with the realtime voice")
    elif custom is not None:
        logger.warning("ElevenLabs voice requested but no voice-activity model; using the realtime voice")
    model, voice = persona_voice_settings(os.environ, receptionist_name(cfg))
    extra = delegation_options(os.environ)
    duplex = (
        inference.DuplexModel(model=model, voice=voice, extra_kwargs=extra)
        if extra
        else inference.DuplexModel(model=model, voice=voice)
    )
    logger.info("voice for this call: realtime %s, voice %s", model, voice)
    return AgentSession(llm=duplex, **options)


def build_backup_session(
    failed: AgentSession,
    vad: Any,
    options: dict[str, Any],
    name: str | None = None,
    language: str | None = None,
) -> AgentSession:
    """A session on a different voice path than the one that just failed, for the rest of
    a call: the realtime voice died -> speech-to-text, LLM and a standard synthetic voice;
    the speech-to-text pipeline died -> the realtime voice. Raises if there is none."""
    if getattr(failed, "tts", None) is None:
        if vad is None:
            raise RuntimeError("no voice-activity model for the backup pipeline")
        from livekit.agents import tts as lk_tts

        settings = cascade_settings(os.environ)
        session_options = dict(options)
        session_options["turn_handling"] = cascade_turn_handling(options.get("turn_handling"))
        logger.info(
            "backup voice: %s -> %s -> %s", settings.stt, settings.llm, backup_tts(os.environ, name)
        )
        return AgentSession(
            # The call's language, once known: a monolingual recogniser hears addresses better.
            stt=_speech_to_text(settings, language),
            llm=_language_model(settings.llm),
            tts=lk_tts.FallbackAdapter([_backup_voice(name, language)]),
            vad=vad,
            **session_options,
        )
    model, voice = persona_voice_settings(os.environ, name)
    logger.info("backup voice: realtime %s", model)
    return AgentSession(llm=inference.DuplexModel(model=model, voice=voice), **options)


def _room_options() -> Any:
    return room_io.RoomOptions(
        audio_input=room_io.AudioInputOptions(
            noise_cancellation=ai_coustics.audio_enhancement(
                model=ai_coustics.EnhancerModel.QUAIL_VF_S,
            ),
        ),
    )


class PolicyAgent(Agent):
    """A caller the owner keeps away from the receptionist (or a withheld number).

    Reads the owner's short message, or hands the call to the owner's approved line,
    then ends the call. Nothing is reported: these calls are not leads.
    """

    def __init__(self, policy: CallerPolicy, sip_identity: str | None) -> None:
        super().__init__(instructions=say_exactly_instruction(policy))
        self._policy = policy
        self._sip_identity = sip_identity

    async def on_enter(self) -> None:
        policy = self._policy
        if policy.kind == "personal_transfer" and policy.transfer_e164 and self._sip_identity:
            outcome = await refer_transfer(
                identity=self._sip_identity,
                number=policy.transfer_e164,
                settings=transfer_settings(os.environ),
            )
            if outcome.connected:
                logger.info("caller policy: handed to the owner's line")
                return
            logger.warning("caller policy: hand-off failed (%s)", _why(outcome))
        if policy.messages:
            handle = self.session.generate_reply(
                instructions=say_exactly_instruction(policy), allow_interruptions=False
            )
            with contextlib.suppress(Exception):
                await handle.wait_for_playout()
        await _end_room(hang_up_tail_seconds(os.environ) if policy.messages else 0.0)


async def _end_room(tail: float = 0.0) -> None:
    """End the call. `tail`: seconds to wait first. "Played out" means the last audio
    left this agent, not that it reached the phone: it still crosses LiveKit, the SIP
    trunk and the carrier, and deleting the room at once drops whatever is in flight,
    which the caller hears as the goodbye being cut off mid-word."""
    if tail > 0:
        await asyncio.sleep(tail)
    try:
        await get_job_context().delete_room()
    except Exception:
        logger.exception("could not end the call")


@server.rtc_session(agent_name="tradecatch-receptionist")
async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()
    participant = await ctx.wait_for_participant(
        kind=rtc.ParticipantKind.PARTICIPANT_KIND_SIP
    )

    number = dialed_number(participant.attributes)
    client = TradeCatchClient.from_env()
    caller = caller_number(participant.attributes)
    if own_transfer_leg(caller, number, transfer_settings(os.environ).caller_id):
        # An employee's phone forwarded our own transfer back here. Hanging up lets the
        # transfer move on to the next line instead of the agent talking to itself.
        logger.error("a transfer was forwarded back to this line; ending the loop")
        await _end_room()
        return
    cfg = (
        # "anonymous" tells TradeCatch the caller ID was withheld, so the owner's
        # withheld-number policy applies; a real number is matched server-side.
        await client.fetch_business_config(number, caller or "anonymous")
        if client and number
        else None
    )
    if cfg is None:
        logger.error("no TradeCatch config for dialed number; using safe fallback")

    policy = parse_caller_policy(cfg)
    if policy is not None:
        if policy.kind == "receptionist_off":
            # Switched off by the owner: a short fixed notice, no greeting, no questions,
            # nothing saved, no report. The call is never left in silence.
            logger.info("receptionist is switched off for this number; reading the notice only")
        else:
            logger.info("caller policy applies: %s", policy.kind)
        if policy.kind == "personal_end":
            await _end_room()
            return
        options = {"user_away_timeout": 30.0}
        session = build_session(cfg, ctx.proc.userdata.get("vad"), options)
        await session.start(agent=PolicyAgent(policy, participant.identity), room=ctx.room)
        return

    call = CallRecord(
        call_id=call_id_from_room(ctx.room.name, ctx.job.id),
        number=number or "",
        from_e164=caller,
    )
    agent = ReceptionistAgent(
        cfg=cfg, call=call, client=client, sip_identity=participant.identity
    )
    settings = agent.transfer_settings
    if settings.problem:
        # Transfers are off or degraded by configuration: say so at the start of every
        # call, not only when a caller finally asks for a person.
        logger.warning("transfers: %s (mode %s)", settings.problem, settings.mode)

    options: dict[str, Any] = {"user_away_timeout": agent.check_in_seconds}
    turn_handling = turn_handling_from_env(os.environ)
    if turn_handling:
        options["turn_handling"] = turn_handling
    vad = ctx.proc.userdata.get("vad")
    session = build_session(cfg, vad, options)

    agent.attach(session, ctx)
    # Backstop: the report goes out once even if the session never reports a close.
    # Whichever agent ends up holding the call sends it (a handed-off one skips).
    ctx.add_shutdown_callback(agent.finish)

    async def resume(failed: ReceptionistAgent) -> bool:
        """The voice session died: carry on with the same call on another voice path."""
        backup_session = build_backup_session(
            failed.session, vad, options, receptionist_name(cfg), failed.heard_language()
        )
        backup = ReceptionistAgent(
            cfg=cfg,
            call=call,
            client=client,
            sip_identity=participant.identity,
            resumed_from=failed,
        )
        backup.attach(backup_session, ctx)
        ctx.add_shutdown_callback(backup.finish)
        await backup_session.start(agent=backup, room=ctx.room, room_options=_room_options())
        # The failed session's close stopped its language listener: without a new one,
        # a caller who changes language after a takeover would never be followed.
        backup.start_language_detection(participant)
        return True

    agent.resume = resume
    await session.start(agent=agent, room=ctx.room, room_options=_room_options())
    # After the greeting is on its way: listening for the caller's language must
    # never delay the answer, and the call carries on without it if it cannot start.
    agent.start_language_detection(participant)
    # The calendar clicks get their own track, published in the background: the
    # greeting never waits for it, and a lookup before it is ready is simply silent.
    sounds = CalendarSounds.create(os.environ) if agent.booking_possible() else None
    if sounds is not None:
        agent.calendar_sounds = sounds
        ctx.add_shutdown_callback(sounds.aclose)
        agent.spawn(sounds.start(ctx.room))


if __name__ == "__main__":
    cli.run_app(server)
