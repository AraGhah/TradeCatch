"""The cold transfer (DirectTransfer), and the parts of the agent around a transfer:
the request made in code, the attempts in the report, the callback and the talk time."""

import asyncio
import contextlib
import unittest
from types import SimpleNamespace

try:
    import agent as A
    import cold_transfer as C
    import warm_transfer as W
    from livekit import api
    from test_agent_flow import CFG, FakeScreened, FlowCase, ctx_for, sip_call_error
    from transfer import TransferSettings
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

WARM = TransferSettings(mode="warm", trunk_id="ST_test123", caller_id="+14385550100")
COLD_CFG = {**CFG, "transferMode": "cold", "backupTransferE164s": ["+14385550003", "+14385550004"]}


class Music:
    """Stands in for LiveKit's player: records when the caller heard it."""

    def __init__(self):
        self.events: list[str] = []

    @contextlib.asynccontextmanager
    async def __call__(self, room):
        self.events.append("start")
        try:
            yield
        finally:
            self.events.append("stop")


class ColdCase(FlowCase):
    cfg = COLD_CFG
    transfers = WARM

    async def asyncSetUp(self):
        self.music = Music()
        self._direct = A.DirectTransfer
        music = self.music
        A.DirectTransfer = lambda **kw: self._direct(**kw, music=music)
        self._pause, A.BETWEEN_ATTEMPTS_SECONDS = A.BETWEEN_ATTEMPTS_SECONDS, 0.0
        self._job_c = C.get_job_context
        C.get_job_context = lambda: self.job
        await super().asyncSetUp()
        self.removed: list[str] = []

        async def remove(request):
            self.removed.append(request.identity)

        self.job.api.room = SimpleNamespace(remove_participant=remove)

    async def asyncTearDown(self):
        A.DirectTransfer = self._direct
        A.BETWEEN_ATTEMPTS_SECONDS = self._pause
        C.get_job_context = self._job_c
        await super().asyncTearDown()

    def rings(self):
        return [r.sip_call_to for r in self.job.bridges]


class ColdTransferTests(ColdCase):
    async def test_the_person_is_rung_into_the_callers_room_and_the_agent_leaves(self):
        reply = await self.agent.transfer_call(ctx_for(self.session), "caller_request")
        request = self.job.bridges[0]
        self.assertEqual(request.room_name, "call-room")
        self.assertEqual(request.sip_call_to, "+14389957350")
        self.assertEqual(request.sip_number, "+14385550100")
        self.assertFalse(request.play_dialtone)  # the caller hears hold music, not ringing
        self.assertEqual(self.music.events, ["start", "stop"])
        self.assertIn("handed to the team", reply)
        self.assertTransfer(
            self.call.transfer,
            # A voicemail could have picked up: never reported as a confirmed person.
            {"completed": True, "answerConfirmed": False, "mechanism": "bridge"},
        )
        self.assertEqual(self.session.shutdowns, [False])
        self.assertFalse(self.session.input.enabled)
        self.assertEqual(self.removed, [])
        # Nothing else ends the call when one of the two hangs up.
        self.assertTrue(self.job.room.handlers.get("participant_disconnected"))

    async def test_every_backup_line_is_tried_then_the_agent_resumes(self):
        self.job.bridge_error = sip_call_error(486)
        reply = await self.agent.transfer_call(ctx_for(self.session), "caller_request")
        self.assertEqual(self.rings(), ["+14389957350", "+14385550003", "+14385550004"])
        self.assertIn("did NOT connect", reply)
        self.assertIn("request_callback", reply)
        self.assertTrue(self.session.input.enabled)
        self.assertTrue(self.session.output.enabled)
        self.assertFalse(self.agent._transferring)
        self.assertEqual(self.session.shutdowns, [])
        attempts = self.call.payload()["transfer"]["attempts"]
        self.assertEqual([a["outcome"] for a in attempts], ["busy"] * 3)
        self.assertEqual([a["sipStatus"] for a in attempts], [486] * 3)
        self.assertEqual(
            [a["targetName"] for a in attempts], ["General line", "Backup line", "Backup line 2"]
        )

    async def test_a_caller_who_hangs_up_stops_the_ringing_phone(self):
        ringing = asyncio.Event()

        async def ring(request):
            self.job.bridges.append(request)
            ringing.set()
            await asyncio.Event().wait()

        self.job.api.sip.create_sip_participant = ring
        running = asyncio.create_task(
            self.agent.transfer_call(ctx_for(self.session), "caller_request")
        )
        await asyncio.wait_for(ringing.wait(), 2)
        self.assertFalse(self.session.input.enabled)  # she does not talk over the music
        self.agent._on_close(
            SimpleNamespace(reason=A.CloseReason.PARTICIPANT_DISCONNECTED, error=None)
        )
        await asyncio.wait_for(running, 2)
        self.assertIn(W.BRIDGE_IDENTITY, self.removed)
        self.assertEqual(len(self.job.bridges), 1)  # no backup line rings for nobody
        self.assertTransfer(self.call.transfer, {"completed": False, "mechanism": "bridge"})

    async def test_music_that_cannot_play_never_stops_the_transfer(self):
        class Broken:
            async def start(self, room):
                raise RuntimeError("no audio")

            async def aclose(self):
                raise RuntimeError("never started")

        import livekit.agents as lk

        real, lk.BackgroundAudioPlayer = lk.BackgroundAudioPlayer, Broken
        try:
            async with C.hold_music(None):
                reached = True
        finally:
            lk.BackgroundAudioPlayer = real
        self.assertTrue(reached)


class PersonRequestTests(FlowCase):
    """The caller asked for a person and the model did something else."""

    transfers = WARM

    def make_agent(self, *args, **kwargs):
        agent = super().make_agent(*args, **kwargs)
        agent.person_request_grace = 0.02
        self.forced: list = []
        plain = self.session.generate_reply

        def generate_reply(*, instructions, tool_choice=None, **kw):
            if tool_choice:
                self.forced.append(tool_choice["function"]["name"])
            return plain(instructions=instructions, **kw)

        self.session.generate_reply = generate_reply
        return agent

    async def ask(self, text="Je veux parler à quelqu'un."):
        self.agent._honor_person_request(text)
        await self.settle()

    async def test_the_agent_makes_the_transfer_start_itself(self):
        for text in ("Je veux parler à quelqu'un.", "Can I speak to a person?"):
            with self.subTest(text):
                self.make_agent()
                await self.ask(text)
                self.assertEqual(self.forced, ["transfer_to_human"] * A.PERSON_REQUEST_ATTEMPTS)

    async def test_an_emergency_uses_the_emergency_line(self):
        self.call.emergency = True
        await self.ask()
        self.assertEqual(self.forced[0], "transfer_emergency")

    async def test_an_emergency_still_rings_after_hours(self):
        self.make_agent({**CFG, "afterHours": True})
        self.call.emergency = True
        await self.ask()
        self.assertEqual(self.forced[0], "transfer_emergency")

    async def test_nothing_is_forced_when_the_model_already_started_it(self):
        self.agent._honor_person_request("Transfer me.")
        self.agent._transferring = True
        await self.settle()
        self.assertEqual(self.forced, [])

    async def test_the_same_sentence_heard_twice_asks_once(self):
        self.agent._honor_person_request("Transfer me.")
        asked = self.agent._person_asked_at
        self.agent._honor_person_request("Transfer me.")
        self.assertEqual(self.agent._person_asked_at, asked)

    async def test_a_change_of_mind_stops_it(self):
        self.agent._honor_person_request("Transférez-moi.")
        self.agent._honor_person_request("Laissez faire.")
        await self.settle()
        self.assertEqual(self.forced, [])

    async def test_nothing_is_forced_when_no_line_can_ring(self):
        cfg = {k: v for k, v in CFG.items() if k != "transferE164"}
        cases = {
            "no number": dict(cfg={**cfg, "emergencyTransferE164": None, "departments": []}),
            "closed": dict(cfg={**CFG, "afterHours": True}),
            "off": dict(transfers=TransferSettings(mode="off")),
        }
        for name, kwargs in cases.items():
            with self.subTest(name):
                self.make_agent(**kwargs)
                await self.ask()
                self.assertEqual(self.forced, [])

    async def test_no_more_rings_once_the_rounds_are_spent(self):
        self.agent._transfer_rounds = A.MAX_TRANSFER_ROUNDS
        await self.ask()
        self.assertEqual(self.forced, [])


class AfterTransferTests(FlowCase):
    transfers = WARM

    async def asyncSetUp(self):
        await super().asyncSetUp()
        FakeScreened.script, FakeScreened.made, FakeScreened.hang = [], [], False
        self._real, A.ScreenedTransfer = A.ScreenedTransfer, FakeScreened
        self._pause, A.BETWEEN_ATTEMPTS_SECONDS = A.BETWEEN_ATTEMPTS_SECONDS, 0.0
        self.on_shutdown: list = []
        self.job.add_shutdown_callback = self.on_shutdown.append

    async def asyncTearDown(self):
        A.ScreenedTransfer, A.BETWEEN_ATTEMPTS_SECONDS = self._real, self._pause
        await super().asyncTearDown()

    async def test_each_attempt_is_reported_with_how_it_ended(self):
        FakeScreened.script = ["voicemail", "connected"]
        await self.agent.transfer_call(ctx_for(self.session), "emergency")
        attempts = self.call.payload()["transfer"]["attempts"]
        self.assertEqual([a["outcome"] for a in attempts], ["voicemail", "connected"])
        self.assertEqual({a["reason"] for a in attempts}, {"emergency"})
        self.assertTrue(all(a["seconds"] >= 0 for a in attempts))

    async def test_the_length_of_the_conversation_follows_the_call_report(self):
        FakeScreened.script = ["connected"]
        await self.agent.transfer_call(ctx_for(self.session), "caller_request")
        self.agent._on_close(SimpleNamespace(reason=A.CloseReason.USER_INITIATED, error=None))
        await self.settle()
        self.agent._connected_at -= 65
        await self.on_shutdown[0]()
        first, last = self.client.reports
        self.assertNotIn("talkSeconds", first["transfer"])
        self.assertEqual(last["transfer"]["talkSeconds"], 65)
        self.assertEqual(last["callId"], first["callId"])
        await self.on_shutdown[0]()  # a second shutdown signal adds nothing
        self.assertEqual(len(self.client.reports), 2)

    async def test_the_length_is_not_sent_before_the_call_itself(self):
        FakeScreened.script = ["connected"]
        await self.agent.transfer_call(ctx_for(self.session), "caller_request")
        wait, A.REPORT_WAIT_SECONDS = A.REPORT_WAIT_SECONDS, 0.02
        try:
            await self.agent._report_talk_time()
        finally:
            A.REPORT_WAIT_SECONDS = wait
        self.assertEqual(self.client.reports, [])

    async def test_a_callback_request_is_kept_and_asks_for_what_is_missing(self):
        reply = await self.agent.request_callback(
            ctx_for(self.session), preferred_time="demain matin", reason="soumission"
        )
        self.assertIn("the caller's name", reply)
        self.assertIn("number", reply)
        self.call.update(caller_name="Marie Tremblay", callback_number="+15145550142")
        reply = await self.agent.request_callback(ctx_for(self.session))
        self.assertNotIn("missing", reply)
        self.assertIn("do not promise an exact time", reply)
        body = self.call.payload()
        self.assertEqual(
            body["callback"], {"preferredTime": "demain matin", "reason": "soumission"}
        )


class LoopTests(unittest.TestCase):
    def test_our_own_transfer_coming_back_is_recognized(self):
        from routing import own_transfer_leg

        line = "+14382314700"
        self.assertTrue(own_transfer_leg(line, line))
        self.assertTrue(own_transfer_leg("+14385550100", line, "+14385550100"))
        self.assertFalse(own_transfer_leg("+15145550142", line, "+14385550100"))
        self.assertFalse(own_transfer_leg(None, line))


class BusinessSettingsTests(unittest.TestCase):
    def test_the_business_chooses_within_what_the_operator_allows(self):
        from transfer import with_business_settings as apply

        self.assertEqual(apply(WARM, {}).mode, "warm")
        self.assertEqual(apply(WARM, {"transferMode": "cold"}).mode, "bridge")
        self.assertEqual(apply(WARM, {"transferMode": "nonsense"}).mode, "warm")
        off = TransferSettings(mode="off")
        self.assertEqual(apply(off, {"transferMode": "cold"}).mode, "off")
        self.assertEqual(apply(WARM, {"transferConfirmSeconds": 500}).consult_seconds, 120)
        self.assertEqual(apply(WARM, {"transferConfirmSeconds": True}).consult_seconds, 45)
        long_ring = apply(WARM, {"transferRingSeconds": 60})
        self.assertGreaterEqual(long_ring.budget_seconds, 2 * 60)


if __name__ == "__main__":
    unittest.main()
