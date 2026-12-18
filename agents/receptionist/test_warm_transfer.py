"""Tests for ScreenedTransfer, driven against LiveKit's real WarmTransferTask.

LiveKit's task is mocked only at its edges (the job context, the rooms and the SIP
API), so these tests prove that our overrides fit the parent class: the private
methods we hook still exist and still do what we rely on. They cannot show how the
contractor's phone sounds or what a carrier does with the call; that needs a live
call with a real outbound trunk.
"""

import asyncio
import importlib
import unittest
from types import SimpleNamespace
from unittest.mock import Mock

try:
    import warm_transfer as W
    from livekit import api
    from routing import TransferTarget
    from transfer import TransferFailure, TransferSettings
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

# The module that defines WarmTransferTask looks up its own get_job_context.
PARENT = importlib.import_module("livekit.agents.beta.workflows.warm_transfer")

TARGET = TransferTarget("+14385550001", "Emergency")
SETTINGS = TransferSettings(
    mode="warm",
    trunk_id="ST_test123",
    caller_id="+14385550100",
    ring_seconds=25,
    consult_seconds=45,
    budget_seconds=100,
)


def sip_error(code):
    return api.SipCallError(
        "unavailable", "call failed", status=503, metadata={"sip_status_code": str(code)}
    )


class FakeRoom:
    def __init__(self, name):
        self.name = name
        self.handlers = {}

    def on(self, event, handler):
        self.handlers.setdefault(event, []).append(handler)

    def off(self, event, handler):
        if handler in self.handlers.get(event, []):
            self.handlers[event].remove(handler)

    def emit(self, event, *args):
        for handler in list(self.handlers.get(event, [])):
            handler(*args)


class FakeJob:
    def __init__(self):
        self.room = FakeRoom("call-room")
        self.sip_requests = []
        self.sip_error = None
        self.sip_hangs = False
        self.moves = []
        self.move_error = None
        self.move_delay = 0.0
        self.deleted_rooms = []

        async def create_sip_participant(request):
            self.sip_requests.append(request)
            if self.sip_hangs:
                await asyncio.Event().wait()
            if self.sip_error:
                raise self.sip_error

        async def move_participant(request):
            self.moves.append(request)
            if self.move_delay:
                await asyncio.sleep(self.move_delay)
            if self.move_error:
                raise self.move_error

        self.api = SimpleNamespace(
            sip=SimpleNamespace(create_sip_participant=create_sip_participant),
            room=SimpleNamespace(move_participant=move_participant),
        )

    def delete_room(self, room_name=None):
        self.deleted_rooms.append(room_name)


class ScreenedCase(unittest.IsolatedAsyncioTestCase):
    settings = SETTINGS

    async def asyncSetUp(self):
        self.job = FakeJob()
        self._saved = (PARENT.get_job_context, W.get_job_context, W.REPORT_GRACE_SECONDS, W.SETUP_GRACE_SECONDS)
        PARENT.get_job_context = lambda: self.job
        W.get_job_context = lambda: self.job
        self.task = self.make_task()

    async def asyncTearDown(self):
        PARENT.get_job_context, W.get_job_context, W.REPORT_GRACE_SECONDS, W.SETUP_GRACE_SECONDS = self._saved
        self.task._disarm()
        for background in list(self.task._background):
            background.cancel()
        await asyncio.sleep(0)

    def make_task(self, settings=None):
        task = W.ScreenedTransfer(
            target=TARGET,
            settings=settings or self.settings,
            language_name="Canadian French (Québec)",
            emergency=True,
            facts={"callerName": "Marie Tremblay", "serviceAddress": "12 rue Saint-Denis"},
            caller_id="+14385550100",
        )
        # No session in these tests: record the caller's audio switching instead.
        task.io_calls = []
        task._set_io_enabled = lambda enabled: task.io_calls.append(enabled)
        task._caller_room = self.job.room
        self.consult_room = FakeRoom("call-room-human-agent")
        task.session_shutdowns = 0

        def shutdown():
            task.session_shutdowns += 1

        task._human_agent_sess = SimpleNamespace(
            room_io=SimpleNamespace(room=self.consult_room), shutdown=shutdown
        )
        return task

    async def originate(self):
        await self.task._originate_human_agent(
            room_name="call-room-human-agent", identity="human-agent-sip", room=self.consult_room
        )

    def key(self, digit, identity="human-agent-sip"):
        self.consult_room.emit(
            "sip_dtmf_received",
            SimpleNamespace(digit=digit, participant=SimpleNamespace(identity=identity)),
        )

    async def settle(self):
        for _ in range(5):
            await asyncio.sleep(0.01)
        if self.task._background:
            await asyncio.wait(set(self.task._background), timeout=1)


class RealtimeScreeningTests(ScreenedCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.caller = object()
        self.consult = self.task._human_agent_sess
        self.consult.agent_state = "listening"
        self.consult.user_state = "listening"
        self.consult.generate_reply = Mock()
        self.task._human_agent_sess = None
        self.task._hold_audio = None

        async def dial():
            self.assertIs(self.task.session, self.caller)
            await self.originate()
            return self.consult

        self.task._dial_human_agent = dial

    async def start_screening(self):
        run = asyncio.create_task(self.task.screen_in_place(self.caller))
        await asyncio.wait_for(self.task._ready.wait(), 1)
        return run

    async def test_silent_pickup_gets_instructions_and_can_accept(self):
        run = await self.start_screening()
        self.assertEqual(self.task.io_calls, [False])
        self.assertIn("press 1", self.consult.generate_reply.call_args.kwargs["instructions"])
        self.key("1")
        await asyncio.wait_for(run, 1)
        self.assertTrue(self.task.outcome().connected)
        self.assertEqual(len(self.job.moves), 1)
        self.assertFalse(self.task.io_calls[-1])

    async def test_key_before_sip_returns_waits_for_the_consultation_room(self):
        dial = self.task._dial_human_agent

        async def early_key():
            consult = await dial()
            self.key("1")
            await asyncio.sleep(0)
            return consult

        self.task._dial_human_agent = early_key
        await asyncio.wait_for(self.task.screen_in_place(self.caller), 1)
        self.assertTrue(self.task.connected)
        self.assertEqual(len(self.job.moves), 1)

    async def test_disconnect_restores_caller_without_talking_over_recipient(self):
        self.consult.user_state = "speaking"
        run = await self.start_screening()
        self.consult.generate_reply.assert_not_called()
        self.task._on_human_agent_room_close(0)
        await asyncio.wait_for(run, 1)
        self.assertEqual(self.task.failure.kind, "hung_up")
        self.assertEqual(self.task.io_calls, [False, True])
        self.assertEqual(self.job.moves, [])

    async def test_cancelling_during_screening_drops_the_consultation(self):
        run = await self.start_screening()
        run.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await run
        self.assertEqual(self.task.failure.kind, "caller_left")
        self.assertEqual(self.task.session_shutdowns, 1)


class DialingTests(ScreenedCase):
    async def test_the_call_is_placed_on_the_configured_trunk_for_the_chosen_line(self):
        await self.originate()
        request = self.job.sip_requests[0]
        self.assertEqual(request.sip_trunk_id, "ST_test123")
        self.assertEqual(request.sip_call_to, "+14385550001")
        self.assertEqual(request.sip_number, "+14385550100")
        self.assertEqual(request.room_name, "call-room-human-agent")
        self.assertTrue(request.wait_until_answered)
        self.assertEqual(request.ringing_timeout.seconds, 25)
        self.assertIsNone(self.task.failure)

    async def test_the_screening_assistant_gets_the_caller_details_and_the_language(self):
        text = self.task.instructions
        self.assertIn("EMERGENCY", text)
        self.assertIn("Marie Tremblay", text)
        self.assertIn("12 rue Saint-Denis", text)
        self.assertIn("Canadian French", text)
        self.assertIn("press 1", text)
        self.assertIn("connect_to_caller", text)

    async def test_sip_failures_are_recorded_with_their_cause(self):
        cases = {
            486: "busy",
            600: "busy",
            603: "declined",
            480: "no_answer",
            408: "no_answer",
            487: "no_answer",
            404: "invalid_number",
            484: "invalid_number",
            403: "provider_error",  # e.g. Twilio geographic permission
            503: "provider_error",
        }
        for code, kind in cases.items():
            with self.subTest(code=code):
                task = self.make_task()
                self.task = task
                self.job.sip_error = sip_error(code)
                with self.assertRaises(api.SipCallError):
                    await task._originate_human_agent(
                        room_name="r", identity="human-agent-sip", room=self.consult_room
                    )
                self.assertEqual(task.failure, TransferFailure(kind, code))

    async def test_any_other_error_is_a_provider_error(self):
        self.job.sip_error = ConnectionError("network")
        with self.assertRaises(ConnectionError):
            await self.originate()
        self.assertEqual(self.task.failure.kind, "provider_error")

    async def test_a_sip_request_that_never_returns_is_cut_off_as_no_answer(self):
        W.REPORT_GRACE_SECONDS = 0.05
        self.task = self.make_task(
            TransferSettings(mode="warm", trunk_id="ST_test123", ring_seconds=0.05)
        )
        self.job.sip_hangs = True
        with self.assertRaises(asyncio.TimeoutError):
            await self.originate()
        self.assertEqual(self.task.failure.kind, "no_answer")

    async def test_answering_starts_the_deadline_for_a_yes(self):
        await self.originate()
        self.assertIsNotNone(self.task._timer)
        self.assertFalse(self.task.done())


class AcceptingTests(ScreenedCase):
    async def test_pressing_1_connects_the_call(self):
        await self.originate()
        self.key("1")
        await self.settle()
        self.assertTrue(self.task.connected)
        self.assertTrue(self.task.done())
        self.assertIsNone(self.task.failure)
        self.assertEqual(len(self.job.moves), 1)
        self.assertEqual(self.job.moves[0].destination_room, "call-room")
        self.assertEqual(self.job.moves[0].identity, "human-agent-sip")
        self.assertTrue(self.task.outcome().connected)

    async def test_after_connecting_the_model_is_muted_not_left_listening(self):
        await self.originate()
        self.key("1")
        await self.settle()
        # LiveKit switches the caller's audio back on for the model; we switch it off again.
        self.assertEqual(self.task.io_calls, [True, False])

    async def test_after_connecting_either_party_leaving_ends_the_call(self):
        await self.originate()
        self.key("1")
        await self.settle()
        self.job.room.emit(
            "participant_disconnected",
            SimpleNamespace(kind=PARENT.DEFAULT_PARTICIPANT_KINDS[1], identity="caller"),
        )
        self.assertEqual(self.job.deleted_rooms, ["call-room"])

    async def test_other_keys_and_other_people_do_not_connect(self):
        await self.originate()
        self.key("2")
        self.key("5")
        self.key("1", identity="someone-else")
        await self.settle()
        self.assertFalse(self.task.done())
        self.assertEqual(self.job.moves, [])

    async def test_pressing_1_twice_connects_once(self):
        await self.originate()
        self.key("1")
        self.key("1")
        await self.settle()
        self.assertEqual(len(self.job.moves), 1)

    async def test_saying_yes_and_pressing_1_at_the_same_moment_connect_once(self):
        await self.originate()
        self.job.move_delay = 0.05  # the two accepts overlap while the first is merging
        results = await asyncio.gather(
            self.task.connect_to_caller(),
            self.task.connect_to_caller(),
            return_exceptions=True,
        )
        await self.settle()
        self.assertEqual(results, [None, None])  # neither accept blew up on the other
        self.assertEqual(len(self.job.moves), 1)
        self.assertTrue(self.task.connected)

    async def test_a_late_keypress_after_the_attempt_ended_does_nothing(self):
        await self.originate()
        self.task.abort("caller_left")
        self.key("1")
        await self.settle()
        self.assertEqual(self.job.moves, [])
        self.assertFalse(self.task.connected)

    async def test_if_the_calls_cannot_be_merged_the_caller_gets_the_agent_back(self):
        await self.originate()
        self.job.move_error = RuntimeError("room api down")
        self.key("1")
        await self.settle()
        self.assertTrue(self.task.done())
        self.assertFalse(self.task.connected)
        self.assertEqual(self.task.failure.kind, "provider_error")
        self.assertEqual(self.task.session_shutdowns, 1)  # the second leg is dropped


class RefusalTests(ScreenedCase):
    async def test_a_contractor_who_declines_returns_the_caller(self):
        await self.originate()
        self.task._intro_done = True
        # The model gave up before the person said anything (live calls 13:59, 14:01).
        self.assertEqual(await self.task.decline_transfer(reason="aucune réponse claire"), W.WAIT_FOR_ANSWER)
        self.assertFalse(self.task.done())
        # They answered, but not clearly: the question is asked once more.
        self.task._judge("euh attends là")
        self.assertEqual(await self.task.decline_transfer(reason="on another job"), W.ASKED_AGAIN)
        self.assertFalse(self.task.done())
        await self.task.decline_transfer(reason="on another job")
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "declined")
        self.assertFalse(self.task.outcome().connected)
        self.assertEqual(self.job.moves, [])

    async def test_voicemail_is_a_failure_even_though_the_sip_call_was_answered(self):
        await self.originate()
        await self.task.voicemail_detected()
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "voicemail")
        self.assertEqual(self.job.moves, [])

    async def test_a_contractor_who_hangs_up_during_screening_returns_the_caller(self):
        await self.originate()
        self.task._on_human_agent_room_close(0)
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "hung_up")

    async def test_the_caller_hanging_up_drops_the_second_leg(self):
        await self.originate()
        self.task.abort("caller_left")
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "caller_left")
        self.assertEqual(self.task.session_shutdowns, 1)

    async def test_aborting_twice_is_harmless(self):
        await self.originate()
        self.task.abort("caller_left")
        self.task.abort("provider_error")
        self.assertEqual(self.task.failure.kind, "caller_left")


class FakeConsult(FakeRoom):
    """The screening AgentSession's events, as LiveKit emits them."""

    def assistant(self, state):
        self.emit("agent_state_changed", SimpleNamespace(new_state=state))

    def person(self, state):
        self.emit("user_state_changed", SimpleNamespace(new_state=state))

    def words(self, transcript, final=True):
        self.emit("user_input_transcribed", SimpleNamespace(transcript=transcript, is_final=final))


class SpokenAnswerTests(ScreenedCase):
    """Saying yes must never hang up on the person (live call 2026-12-18 13:15)."""

    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.clock = [100.0]
        self._saved_time = W.time
        W.time = SimpleNamespace(monotonic=lambda: self.clock[0])
        await self.originate()
        self.consult = FakeConsult("consult")
        self.task._listen(self.consult)

    async def asyncTearDown(self):
        W.time = self._saved_time
        await super().asyncTearDown()

    def at(self, seconds):
        self.clock[0] = 100.0 + seconds

    def introduce(self, start=0.7, end=12.0):
        self.at(start)
        self.consult.assistant("speaking")
        self.intro_end = end

    def finish_intro(self):
        self.at(self.intro_end)
        self.consult.assistant("listening")

    async def test_the_live_failure_a_yes_over_the_end_of_the_introduction_connects(self):
        # 13:15:43 "Allô ?" at pickup, an 11 s introduction, "oui" over its last second,
        # then the model called decline_transfer and the line went dead. A yes said
        # over the assistant now connects at once (14:01 waited 18 s more for it).
        self.at(0.4)
        self.consult.person("speaking")
        self.consult.words("Allô ?")
        self.consult.person("listening")
        self.introduce(start=3.1, end=14.5)
        self.at(13.1)
        self.consult.person("speaking")
        self.consult.words("Oui.")
        await self.settle()
        self.assertTrue(self.task.connected)
        self.assertEqual(len(self.job.moves), 1)
        self.assertIsNone(await self.task.decline_transfer(reason="no clear answer"))
        self.assertEqual(len(self.job.moves), 1)

    async def test_a_yes_said_while_the_assistant_answers_a_question_connects(self):
        # 14:01: "oui" at 31 s and 35 s, both over the assistant, were only remembered.
        self.introduce()
        self.finish_intro()
        self.at(20.0)
        self.consult.assistant("speaking")
        self.at(21.0)
        self.consult.person("speaking")
        self.consult.words("Oui oui")
        await self.settle()
        self.assertTrue(self.task.connected)

    async def test_a_yes_after_the_introduction_connects_without_the_model(self):
        self.introduce()
        self.finish_intro()
        self.at(13.0)
        self.consult.person("speaking")
        self.consult.words("Ouais, passe-le-moi")
        await self.settle()
        self.assertTrue(self.task.connected)
        self.assertEqual(len(self.job.moves), 1)

    async def test_answering_the_phone_with_oui_allo_does_not_connect(self):
        self.at(0.2)
        self.consult.person("speaking")
        self.introduce(start=0.7)
        self.at(1.0)
        self.consult.words("Oui ?")
        await self.settle()
        self.assertFalse(self.task.done())
        self.assertEqual(self.job.moves, [])

    async def test_interim_transcripts_and_unclear_words_do_nothing(self):
        self.introduce()
        self.finish_intro()
        self.at(13.0)
        self.consult.person("speaking")
        self.consult.words("oui", final=False)
        self.consult.words("Oui, c'est qui ?")
        await self.settle()
        self.assertFalse(self.task.done())

    async def test_a_clear_no_declines_at_once(self):
        self.introduce()
        self.finish_intro()
        self.at(13.0)
        self.consult.person("speaking")
        self.consult.words("Non, je peux pas, je suis sur un chantier")
        await self.task.decline_transfer(reason="busy")
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "declined")
        self.assertEqual(self.job.moves, [])

    async def test_a_no_after_a_yes_said_over_the_assistant_wins(self):
        self.task._intro_seconds = 11.3  # a fixed introduction: its question starts later
        self.introduce()
        self.at(5.0)
        self.consult.person("speaking")
        self.consult.words("oui")  # listening, not accepting
        self.finish_intro()
        self.at(13.0)
        self.consult.person("speaking")
        self.consult.words("Non, rappelle-le plus tard")
        await self.task.decline_transfer(reason="call back later")
        self.assertEqual(self.task.failure.kind, "declined")
        self.assertEqual(self.job.moves, [])

    async def test_a_voicemail_greeting_never_connects(self):
        self.introduce()
        self.at(2.4)
        self.consult.person("speaking")
        self.consult.words("Oui bonjour, vous êtes bien chez Jean, laissez-moi un message")
        await self.task.voicemail_detected()
        self.assertEqual(self.task.failure.kind, "voicemail")
        self.assertEqual(self.job.moves, [])


class FakeSpeech:
    def __init__(self):
        self.callbacks = []

    def add_done_callback(self, callback):
        self.callbacks.append(callback)

    def finish(self):
        for callback in self.callbacks:
            callback(self)


class FakeScreeningSession(FakeConsult):
    def __init__(self):
        super().__init__("consult")
        self.said = []
        self.agent_state = "listening"
        self.user_state = "listening"
        self.generate_reply = Mock()

    def say(self, text, allow_interruptions=True):
        speech = FakeSpeech()
        self.said.append((text, allow_interruptions, speech))
        return speech


class FixedIntroductionTests(ScreenedCase):
    """The person hears fixed sentences spoken by code, and code decides on what they say."""

    def make_task(self, settings=None):
        task = super().make_task(settings)
        task._lines = W.ScreeningLines(intro="Bonjour, ici Sophie. Dites oui.", ask_again="Encore ?")
        return task

    async def asyncSetUp(self):
        await super().asyncSetUp()
        await self.originate()
        self.consult = FakeScreeningSession()
        self.task._listen(self.consult)
        self.task._introduce(self.consult)

    def finish_intro(self):
        self.consult.said[0][2].finish()

    async def test_the_introduction_is_fixed_and_cannot_be_cut_into_pieces(self):
        text, interruptible, _ = self.consult.said[0]
        self.assertEqual(text, "Bonjour, ici Sophie. Dites oui.")
        self.assertFalse(interruptible)
        self.consult.generate_reply.assert_not_called()

    async def test_the_model_never_answers_a_hello_said_while_picking_up(self):
        self.assertFalse(self.task.model_may_reply("Allô ?"))
        self.finish_intro()
        self.assertTrue(self.task.model_may_reply("C'est à quel sujet ?"))

    async def test_the_model_cannot_give_up_before_the_person_answers(self):
        self.finish_intro()
        self.assertEqual(await self.task.decline_transfer(reason="aucune réponse claire"), W.WAIT_FOR_ANSWER)
        self.assertFalse(self.task.done())

    async def test_a_yes_at_the_end_of_turn_connects_without_the_model(self):
        self.finish_intro()
        self.assertFalse(self.task.model_may_reply("Oui, vas-y"))
        await self.settle()
        self.assertTrue(self.task.connected)

    async def test_a_clear_no_declines_in_code(self):
        self.finish_intro()
        self.consult.words("Non, je suis occupé")
        await self.settle()
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "declined")

    async def test_a_voicemail_greeting_ends_the_attempt_in_code(self):
        self.consult.words("Vous êtes bien sur la boîte vocale de Jean, laissez un message après le bip")
        await self.settle()
        self.assertEqual(self.task.failure.kind, "voicemail")
        self.assertEqual(self.job.moves, [])

    async def test_silence_after_the_question_asks_once_more(self):
        saved = W.SILENCE_ASK_AGAIN_SECONDS
        W.SILENCE_ASK_AGAIN_SECONDS = 0.01
        try:
            self.finish_intro()
            await asyncio.sleep(0.05)
        finally:
            W.SILENCE_ASK_AGAIN_SECONDS = saved
        self.assertEqual([s[0] for s in self.consult.said], ["Bonjour, ici Sophie. Dites oui.", "Encore ?"])
        self.assertFalse(self.task.done())


class DeadlineTests(ScreenedCase):
    async def test_nobody_saying_yes_in_time_returns_the_caller(self):
        self.task = self.make_task(
            TransferSettings(mode="warm", trunk_id="ST_test123", consult_seconds=0.05)
        )
        await self.originate()
        await asyncio.sleep(0.2)
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "no_confirmation")
        self.assertFalse(self.task.connected)
        self.assertEqual(self.task.session_shutdowns, 1)

    async def test_a_deadline_never_cuts_off_a_merge_that_is_under_way(self):
        await self.originate()
        self.task._merging = True
        self.task._expire("no_confirmation")
        self.assertFalse(self.task.done())

    async def test_a_dial_that_never_returns_is_cut_off_at_the_deadline(self):
        W.SETUP_GRACE_SECONDS = 0.05
        self.task = self.make_task(
            TransferSettings(mode="warm", trunk_id="ST_test123", ring_seconds=0.05)
        )
        self.task._hold_audio = None  # no background audio in this test
        self.task._set_io_enabled = lambda enabled: None

        async def never():
            await asyncio.sleep(3600)

        self.task._dial_human_agent = never
        await asyncio.wait_for(self.task.on_enter(), 2)
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure.kind, "timeout")

    async def test_a_failed_dial_keeps_its_real_cause(self):
        self.task._hold_audio = None
        failure = TransferFailure("busy", 486)

        async def busy():
            self.task.failure = failure
            raise api.SipCallError("unavailable", "busy", status=503, metadata={})

        self.task._dial_human_agent = busy
        await asyncio.wait_for(self.task.on_enter(), 2)
        self.assertTrue(self.task.done())
        self.assertEqual(self.task.failure, failure)


class FallbackHelperTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.job = FakeJob()
        self._saved = W.get_job_context
        W.get_job_context = lambda: self.job

    async def asyncTearDown(self):
        W.get_job_context = self._saved

    def refer(self, status, reason, sip=None):
        response = api.TransferSIPParticipantResponse(
            status=api.SIPTransferStatus.Value(status), reason=api.SIPTransferReason.Value(reason)
        )
        if sip:
            response.sip_status.code = sip

        async def transfer(request):
            return response

        self.job.api.sip.transfer_sip_participant = transfer

    async def run_refer(self):
        return await W.refer_transfer(
            identity="sip_1", number="+14385550001", settings=SETTINGS
        )

    async def test_refer_success_requires_the_successful_status(self):
        self.refer("STS_TRANSFER_SUCCESSFUL", "STR_COMPLETED")
        self.assertTrue((await self.run_refer()).connected)

    async def test_refer_failures_keep_the_reason(self):
        cases = [
            (("STS_TRANSFER_FAILED", "STR_RINGING_TIMEOUT", None), "no_answer"),
            (("STS_TRANSFER_FAILED", "STR_REJECTED", None), "declined"),
            (("STS_TRANSFER_FAILED", "STR_REJECTED", 486), "busy"),
            (("STS_TRANSFER_FAILED", "STR_CALL_ENDED", None), "caller_left"),
            (("STS_TRANSFER_FAILED", "STR_UNSPECIFIED", None), "provider_error"),
            (("STS_TRANSFER_ONGOING", "STR_UNSPECIFIED", None), "provider_error"),
        ]
        for args, kind in cases:
            with self.subTest(args=args):
                self.refer(*args)
                outcome = await self.run_refer()
                self.assertFalse(outcome.connected)
                self.assertEqual(outcome.failure.kind, kind)

    async def test_refer_errors_are_failures_not_exceptions(self):
        async def boom(request):
            raise sip_error(486)

        self.job.api.sip.transfer_sip_participant = boom
        outcome = await self.run_refer()
        self.assertEqual(outcome.failure, TransferFailure("busy", 486))

        async def other(request):
            raise RuntimeError("x")

        self.job.api.sip.transfer_sip_participant = other
        self.assertEqual((await self.run_refer()).failure.kind, "provider_error")

    async def test_the_direct_bridge_reports_what_happened(self):
        ok = await W.bridge_without_screening(
            number="+14385550001", caller_id="+14385550100", settings=SETTINGS
        )
        self.assertTrue(ok.connected)

        self.job.sip_error = sip_error(486)
        busy = await W.bridge_without_screening(
            number="+14385550001", caller_id=None, settings=SETTINGS
        )
        self.assertEqual(busy.failure.kind, "busy")
        self.assertIsNone(self.job.sip_requests[-1].sip_number or None)


if __name__ == "__main__":
    unittest.main()
