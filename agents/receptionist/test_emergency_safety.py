"""A caller in danger gets the 911 advice and the emergency line, whatever the model does."""

import asyncio
import copy
import unittest
from types import SimpleNamespace

try:
    import agent as A
    from test_agent_flow import CFG, FakeHandle, FakeScreened, FlowCase, ctx_for, said
    from transfer import safety_line, says_911
    from transfer_testing import WarmCase
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

EMERGENCY_LINE = "+14385550001"
GENERAL_LINE = "+14389957350"

# One line per kind of danger the receptionist must act on.
CATEGORIES = {
    "gas": "Ça sent le gaz dans la cuisine",
    "carbon_monoxide": "My carbon monoxide detector is going off",
    "fire": "Mon panneau électrique fume",
    "electrical": "Sparks are coming out of the outlet",
    "medical": "My dad collapsed, I think it's a heart attack",
    "intrusion": "Someone is breaking into my house",
    "collapse": "The ceiling just collapsed",
    "water": "J'ai un tuyau qui a pété, l'eau coule partout",
    "cold": "On a pas de chauffage, y fait moins vingt-cinq pis j'ai un bébé",
    "stated": "C'est une urgence",
}


class DangerCase(WarmCase):
    def make_agent(self, *args, **kwargs):
        agent = super().make_agent(*args, **kwargs)
        agent.danger_grace = 0.05
        agent.reply_watchdog_seconds = 30  # the lost-reply prompt is tested elsewhere
        return agent

    async def settle(self):
        """Past the grace period and one 0.25 s poll; the lost-reply timer is left running."""
        await asyncio.sleep(0.4)

    def config(self, **changes):
        cfg = copy.deepcopy(CFG)
        for key, value in changes.items():
            if value is None:
                cfg.pop(key, None)
            else:
                cfg[key] = value
        return cfg

    @property
    def rang(self):
        return [made.target.number for made in FakeScreened.made]

    def spoken_911(self):
        return [r for r in self.session.replies if says_911(r)]


class SilentModelTests(DangerCase):
    """The model neither answers nor calls a tool."""

    async def test_every_kind_of_danger_gets_the_advice_and_the_emergency_line(self):
        for kind, words in CATEGORIES.items():
            with self.subTest(kind):
                FakeScreened.script, FakeScreened.made = ["connected"], []
                self.call = A.CallRecord(call_id=f"c-{kind}", number="+14382314700", from_e164="+15145550142")
                self.make_agent(self.config(afterHours=True))
                said(self.agent, "user", words)
                await self.settle()
                self.assertEqual(self.call.urgency.kind, kind)
                self.assertEqual(self.rang, [EMERGENCY_LINE])
                self.assertTrue(FakeScreened.made[0].emergency)
                # Said before the line rings, in the same breath as "please hold".
                self.assertTrue(says_911(self.session.replies[0]), self.session.replies)
                self.assertTrue(self.call.payload()["emergency"])

    async def test_gas_and_fire_are_told_to_get_out_first(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["gas"])
        await self.settle()
        self.assertIn("sortez du bâtiment", self.session.replies[0])

    async def test_a_separate_voice_says_the_fixed_words_itself(self):
        lines = []
        self.session.tts = object()
        self.session.say = lambda text, **_: lines.append(text) or FakeHandle()
        FakeScreened.script = ["connected"]
        said(self.agent, "user", "I smell gas in my basement")
        await self.settle()
        self.assertEqual(len(lines), 1)
        self.assertTrue(lines[0].startswith(safety_line(self.call.language, leave=True)))

    async def test_both_transcripts_of_one_sentence_ring_once(self):
        FakeScreened.script = ["no_answer", "no_answer"]
        words = CATEGORIES["fire"]
        self.agent._on_transcribed(SimpleNamespace(transcript=words, is_final=True, language="fr"))
        said(self.agent, "user", words)
        said(self.agent, "user", words + ", vite!")
        await self.settle()
        # Emergency line, then the general line (business hours): one round, not two.
        self.assertEqual(self.rang, [EMERGENCY_LINE, GENERAL_LINE])
        self.assertIn("911", self.session.replies[-1])

    async def test_without_a_line_the_advice_is_said_and_a_callback_is_taken(self):
        cfg = self.config(transferE164=None, emergencyTransferE164=None, departments=None)
        self.make_agent(cfg)
        said(self.agent, "user", CATEGORIES["gas"])
        await self.settle()
        self.assertEqual(self.rang, [])
        self.assertIn(safety_line(self.call.language, leave=True), self.session.replies[0])
        self.assertIn("urgent callback", self.session.replies[-1])
        self.assertEqual(len(self.session.replies), 2)

    async def test_a_plan_without_transfers_never_rings(self):
        self.make_agent(self.config(transferAllowed=False))
        said(self.agent, "user", CATEGORIES["fire"])
        await self.settle()
        self.assertEqual(self.rang, [])
        self.assertTrue(says_911(self.session.replies[0]))
        self.assertIn("does not offer live transfers", self.session.replies[-1])

    async def test_an_ordinary_request_starts_nothing(self):
        for words in ("Mon robinet coule un peu", "I want a quote for a gas leak detector", "Y a pas de feu ni de fumée"):
            said(self.agent, "user", words)
        await self.settle()
        self.assertEqual(self.rang, [])
        self.assertEqual(self.spoken_911(), [])

    async def test_a_caller_who_hung_up_is_not_dialed_for(self):
        self.job.room.remote_participants = {}
        said(self.agent, "user", CATEGORIES["gas"])
        await self.settle()
        self.assertEqual(self.rang, [])


class ModelActsTests(DangerCase):
    async def test_a_model_that_does_its_job_is_left_alone(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["gas"])
        said(self.agent, "assistant", "Sortez tout de suite et appelez le 911.")
        await self.agent.transfer_emergency(ctx_for(self.session))
        await self.settle()
        self.assertEqual(self.rang, [EMERGENCY_LINE])
        # It already gave the advice: the hold line does not repeat it.
        self.assertEqual(self.spoken_911(), [])

    async def test_advice_still_being_spoken_is_not_said_twice(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["gas"])

        async def words():
            for part in ("Sortez ", "et appelez le ", "9-1-1", " tout de suite."):
                yield part

        async for _ in self.agent._watch_reply_language(words()):
            pass
        await self.agent.transfer_emergency(ctx_for(self.session))
        self.assertEqual(self.spoken_911(), [])

    async def test_a_tool_call_without_the_advice_gets_it_added(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["gas"])
        await self.agent.transfer_emergency(ctx_for(self.session))
        self.assertTrue(says_911(self.session.replies[0]))

    async def test_advice_without_the_call_still_rings_the_line(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["gas"])
        said(self.agent, "assistant", "Sortez tout de suite et appelez le 911.")
        await self.settle()
        self.assertEqual(self.rang, [EMERGENCY_LINE])

    async def test_advice_given_and_no_line_to_ring_leaves_the_model_alone(self):
        self.make_agent(self.config(transferAllowed=False))
        said(self.agent, "user", CATEGORIES["gas"])
        said(self.agent, "assistant", "Sortez tout de suite et appelez le 911.")
        await self.settle()
        self.assertEqual(self.session.replies, [])

    async def test_it_waits_for_the_model_to_finish_speaking(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["gas"])
        self.agent._agent_state = "speaking"
        await asyncio.sleep(0.4)
        self.assertEqual(self.rang, [])
        self.agent._agent_state = "listening"
        await self.settle()
        self.assertEqual(self.rang, [EMERGENCY_LINE])

    async def test_a_leak_the_model_is_handling_is_the_models_to_judge(self):
        said(self.agent, "user", CATEGORIES["water"])
        said(self.agent, "assistant", "Pouvez-vous fermer la valve d'eau principale?")
        said(self.agent, "user", "Oui, j'ai fermé l'eau.")
        await self.settle()
        self.assertEqual(self.rang, [])

    async def test_saying_what_the_emergency_is_does_not_count_as_repeating_it(self):
        said(self.agent, "user", CATEGORIES["stated"])
        said(self.agent, "assistant", "Qu'est-ce qui se passe?")
        said(self.agent, "user", CATEGORIES["water"])
        said(self.agent, "assistant", "Pouvez-vous fermer la valve d'eau principale?")
        await self.settle()
        self.assertEqual(self.rang, [])

    async def test_a_leak_that_will_not_stop_rings_the_line(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["water"])
        said(self.agent, "assistant", "Pouvez-vous fermer la valve d'eau principale?")
        said(self.agent, "user", "Non, je suis pas capable, l'eau coule partout!")
        await self.settle()
        self.assertEqual(self.rang, [EMERGENCY_LINE])

    async def test_a_leak_that_becomes_a_danger_to_people_rings_the_line(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", CATEGORIES["water"])
        said(self.agent, "assistant", "Pouvez-vous fermer la valve d'eau principale?")
        said(self.agent, "user", "L'eau coule dans le panneau électrique pis ça fait des étincelles!")
        await self.settle()
        self.assertEqual(self.rang, [EMERGENCY_LINE])
        self.assertTrue(self.spoken_911())


class RoutingTests(DangerCase):
    """The caller's words choose the emergency line, not only a tool the model called."""

    async def test_asking_for_someone_after_hours_in_an_emergency_rings_the_emergency_line(self):
        FakeScreened.script = ["connected"]
        self.make_agent(self.config(afterHours=True))
        said(self.agent, "user", "There's a gas leak, transfer me to someone!")
        await self.settle()
        self.assertEqual(self.rang, [EMERGENCY_LINE])
        self.assertTrue(says_911(self.session.replies[0]))

    async def test_the_ordinary_transfer_tool_uses_it_too(self):
        FakeScreened.script = ["connected"]
        self.make_agent(self.config(afterHours=True))
        self.call.add_turn("caller", "There's a gas leak in my kitchen")
        await self.agent.transfer_to_human(ctx_for(self.session))
        self.assertEqual(self.rang, [EMERGENCY_LINE])

    async def test_a_department_asked_for_by_name_is_kept(self):
        FakeScreened.script = ["connected"]
        self.call.add_turn("caller", "The basement flooded, I want billing")
        await self.agent.transfer_to_human(ctx_for(self.session), "Billing")
        self.assertEqual(self.rang, ["+14385550002"])

    async def test_an_ordinary_request_still_uses_the_general_line(self):
        FakeScreened.script = ["connected"]
        said(self.agent, "user", "Can I speak to someone?")
        await self.settle()
        self.assertEqual(self.rang, [GENERAL_LINE])

    async def test_a_dead_voice_in_an_emergency_connects_the_emergency_line(self):
        self.make_agent(transfers=A.TransferSettings(mode="blind", ring_seconds=25, budget_seconds=100))
        self.call.add_turn("caller", "There's a fire in my kitchen")
        await self.agent._recover()
        self.assertEqual(self.job.transfers, [f"tel:{EMERGENCY_LINE}"])


class RoundTests(DangerCase):
    async def test_an_emergency_rings_after_two_failed_ordinary_transfers(self):
        FakeScreened.script = ["busy", "busy"]
        for _ in range(A.MAX_TRANSFER_ROUNDS):
            await self.agent.transfer_call(ctx_for(self.session), "caller_request")
        rung = len(self.rang)
        FakeScreened.script = ["connected"]
        await self.agent.transfer_call(ctx_for(self.session), "emergency")
        self.assertEqual(self.rang[rung:], [EMERGENCY_LINE])

    async def test_the_extra_round_is_given_once(self):
        self.agent._transfer_rounds = A.MAX_TRANSFER_ROUNDS
        FakeScreened.script = ["busy"] * 8
        await self.agent.transfer_call(ctx_for(self.session), "emergency")
        rung = len(self.rang)
        reply = await self.agent.transfer_call(ctx_for(self.session), "emergency")
        self.assertEqual(len(self.rang), rung)
        self.assertIn("911", reply)

    async def test_nothing_dialed_is_never_told_as_nobody_answered(self):
        self.agent._transfer_rounds = A.MAX_TRANSFER_ROUNDS
        reply = await self.agent.transfer_call(ctx_for(self.session), "caller_request")
        self.assertEqual(self.rang, [])
        self.assertIn("NO line was rung", reply)
        self.assertNotIn("nobody answered (", reply)
        self.assertIn("request_callback", reply)


if __name__ == "__main__":
    unittest.main()
