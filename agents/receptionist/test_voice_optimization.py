"""Regression tests for the behaviour the voice optimization skill guards: patient
silence, quiet lookups, nothing repeated, and appointments that are really booked."""

from __future__ import annotations

import asyncio
import unittest
from types import SimpleNamespace

import agent as A
from address import caller_agreed, caller_objected
from delivery import (
    BACKEND_INSTRUCTIONS,
    MAX_BOOKING_CORRECTIONS,
    PROGRESS_SECONDS,
    UNBOOKABLE_RULE,
    UNBOOKED_RULE,
    claims_booking,
    progress_line,
    progress_seconds,
)
from policy import (
    FINAL_SECONDS,
    HOLD_SECONDS,
    LOOKUP_SECONDS,
    SilencePolicy,
    asked_to_wait,
    check_in_seconds,
    lookup_question,
    only_filler,
)
from test_agent_flow import CFG, FlowCase, state
from test_reliability_flow import ReconnectHarness, _gpt_live, caller, receptionist


class PatienceTests(unittest.TestCase):
    def test_the_first_wait_is_never_the_old_eight_seconds(self):
        self.assertEqual(check_in_seconds(8.0, {}), 15.0)
        self.assertEqual(check_in_seconds(20.0, {}), 20.0)
        self.assertEqual(check_in_seconds(8.0, {"AGENT_CHECK_IN_SECONDS": "10"}), 10.0)
        self.assertEqual(check_in_seconds(8.0, {"AGENT_CHECK_IN_SECONDS": "1"}), 8.0)
        self.assertEqual(check_in_seconds(8.0, {"AGENT_CHECK_IN_SECONDS": "soon"}), 15.0)

    def test_a_request_for_a_moment_is_heard_in_both_languages(self):
        for said in (
            "Un instant", "Attendez une seconde", "Laissez-moi vérifier mon code postal",
            "Je vais aller voir", "Hold on", "Give me a second", "Let me check",
        ):
            self.assertTrue(asked_to_wait(said), said)
        for said in ("Oui", "Mon chauffe-eau coule", "Tuesday works"):
            self.assertFalse(asked_to_wait(said), said)

    def test_thinking_sounds_are_not_an_answer(self):
        self.assertTrue(only_filler("Euh... hmm"))
        self.assertFalse(only_filler("Euh, oui"))

    def test_the_wait_depends_on_what_the_caller_is_doing(self):
        policy = SilencePolicy()
        self.assertEqual(policy.wait_seconds(15.0, "Qu'est-ce qui se passe?"), 15.0)
        self.assertTrue(lookup_question("Quel est votre code postal?"))
        self.assertEqual(policy.wait_seconds(15.0, "Quel est votre code postal?"), LOOKUP_SECONDS)
        policy.on_caller_turn("Un petit instant")
        policy.on_caller_turn("euh...")
        self.assertEqual(policy.wait_seconds(15.0), HOLD_SECONDS)
        policy.on_caller_turn("C'est H2X 1Y4")
        policy.on_quiet()
        policy.on_activity()
        self.assertEqual(policy.wait_seconds(15.0), FINAL_SECONDS)


class QuietCallerTests(FlowCase):
    async def test_no_check_in_if_the_caller_makes_a_sound_during_the_longer_wait(self):
        self.agent.patience_scale = 0.03
        receptionist(self.agent, "Quel est votre code postal?")
        self.agent._on_user_state(state("away"))
        await asyncio.sleep(0.1)
        self.assertEqual(self.session.replies, [])
        self.agent._on_user_state(state("speaking"))
        await self.settle()
        self.assertEqual(self.session.replies, [])

    async def test_a_caller_who_asked_for_a_moment_is_not_prompted_for_an_answer(self):
        self.agent.reply_watchdog_seconds = 0.01
        caller(self.agent, "Un instant, je vais vérifier")
        await self.settle()
        self.assertEqual(self.session.replies, [])

    async def test_nothing_is_said_while_the_backend_model_is_working(self):
        self.agent._on_server_event({"type": "session.delegation.created"})
        self.agent._on_user_state(state("away"))
        await self.settle()
        self.assertEqual(self.session.replies, [])
        self.agent._on_server_event(
            {"type": "response.event", "event": {"type": "response.completed"}}
        )
        self.assertFalse(self.agent._operation_pending())

    async def test_the_sdk_keeps_its_own_activity_attribute(self):
        # Agent._activity belongs to LiveKit: overwriting it breaks the real session.
        self.agent._caller_activity()
        self.assertIsNone(self.agent._activity)


class SlowLookupTests(FlowCase):
    def make_agent(self, cfg=None, client="default", transfers=None):
        agent = _gpt_live(self, cfg, client, transfers)
        self.commentary: list[str] = []
        agent.live = SimpleNamespace(on=lambda *a: None, append_commentary=self.commentary.append)
        agent.progress_seconds = 0.02
        return agent

    def slow(self, seconds):
        original = self.client.availability

        async def availability(body):
            await asyncio.sleep(seconds)
            return await original(body)

        self.client.availability = availability

    async def test_a_slow_calendar_gets_exactly_one_update(self):
        self.slow(0.15)
        await self.agent.check_availability(None)
        self.assertEqual(len(self.commentary), 1)
        self.assertIn(progress_line("availability", "fr"), self.commentary[0])

    async def test_a_quick_calendar_gets_none(self):
        self.agent.progress_seconds = 5.0
        await self.agent.check_availability(None)
        await self.settle()
        self.assertEqual(self.commentary, [])

    async def test_the_same_lookup_is_not_run_twice_at_once(self):
        self.slow(0.1)
        first, second = await asyncio.gather(
            self.agent.check_availability(None), self.agent.check_availability(None)
        )
        self.assertEqual(len(self.client.availability_calls), 1)
        self.assertIn("already running", second)
        self.assertIn("1.", first)


class LookupReuseTests(FlowCase):
    async def test_asking_again_moments_later_reads_nothing_twice(self):
        await self.agent.check_availability(None, preferred_time="mardi matin")
        again = await self.agent.check_availability(None, preferred_time="mardi matin")
        self.assertEqual(len(self.client.availability_calls), 1)
        self.assertIn("Already looked up", again)

    async def test_a_different_time_is_looked_up(self):
        await self.agent.check_availability(None, preferred_time="mardi matin")
        await self.agent.check_availability(None, preferred_time="jeudi")
        self.assertEqual(len(self.client.availability_calls), 2)

    async def test_a_failed_lookup_may_be_tried_again(self):
        self.client.availability_result = None
        await self.agent.check_availability(None)
        await self.agent.check_availability(None)
        self.assertEqual(len(self.client.availability_calls), 2)


class AddressSaidOnceTests(FlowCase):
    async def give(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal, H2X 3K8")
        return await self.agent.record_details(
            None, street_number="1230", street_name="rue Saint-Denis", city="Montréal",
            postal_code="H2X 3K8",
        )

    def read_back(self):
        receptionist(self.agent, f"Donc {self.call.address.readback('fr')}, c'est bien ça?")

    async def test_saving_again_after_the_read_back_does_not_ask_for_another(self):
        await self.give()
        self.read_back()
        text = await self.agent.record_details(None, caller_name="Marie")
        self.assertIn("do NOT read it again", text)

    async def test_a_corrected_postal_code_is_the_only_thing_repeated(self):
        await self.give()
        self.read_back()
        caller(self.agent, "Non, le code postal c'est H2X 1Y4")
        text = await self.agent.record_details(None, postal_code="H2X 1Y4")
        self.assertIn("Repeat ONLY the corrected part", text)
        asked = text.split("as: ")[1].split(", and ask")[0]
        self.assertNotIn("Saint-Denis", asked)
        receptionist(self.agent, f"Alors {self.call.address.readback_of(('postal_code',), 'fr')}?")
        caller(self.agent, "Oui")
        self.assertTrue(self.call.address_confirmed)

    async def test_the_summary_before_booking_leaves_the_address_out(self):
        await self.give()
        self.read_back()
        caller(self.agent, "Oui")
        await self.agent.record_details(None, caller_name="Marie", callback_same_as_caller_id=True)
        await self.agent.check_availability(None)
        text = await self.agent.book_appointment(None, 1)
        self.assertIn("do not say it again", text)
        self.assertNotIn("the address (", text)


class BookingReallyHappensTests(FlowCase):
    async def ready(self):
        caller(self.agent, "Marie Tremblay, 1230 rue Saint-Denis à Montréal, mon chauffe-eau coule")
        await self.agent.record_details(
            None, caller_name="Marie Tremblay", callback_same_as_caller_id=True,
            street_number="1230", street_name="rue Saint-Denis", city="Montréal",
            reason="chauffe-eau qui coule",
        )
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est bien ça?")
        caller(self.agent, "Oui, non, c'est ça")
        await self.agent.check_availability(None)
        receptionist(self.agent, "J'ai mardi à 9 heures. Ça vous convient?")
        caller(self.agent, "Oui")

    async def test_a_whole_booking_with_quebec_answers(self):
        await self.ready()
        held = await self.agent.book_appointment(None, 1)
        self.assertIn("NOT booked yet", held)
        receptionist(self.agent, "Marie Tremblay, pour le chauffe-eau, mardi à 9 heures?")
        caller(self.agent, "Oui, pas de problème")
        with self.assertLogs(A.logger, level="INFO") as logs:
            done = await self.agent.book_appointment(None, 1, True)
        self.assertIn("BOOKED", done)
        self.assertEqual(len(self.client.book_calls), 1)
        self.assertTrue(any("booking result: confirmed" in line for line in logs.output))

    async def test_a_refused_booking_leaves_its_reason_in_the_log(self):
        await self.ready()
        self.client.book_result = {"status": "error", "reason": "reserve_failed"}
        with self.assertLogs(A.logger, level="WARNING") as logs:
            text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("NOT booked", text)
        self.assertTrue(any("booking result: error reserve_failed" in line for line in logs.output))

    async def test_the_call_does_not_end_quietly_with_a_booking_half_done(self):
        await self.ready()
        await self.agent.book_appointment(None, 1)
        self.assertIn("NOT booked", self.agent._incomplete_request())

    async def test_saying_it_is_booked_without_a_booking_is_corrected(self):
        await self.ready()
        self.session.replies.clear()
        receptionist(self.agent, "Parfait, c'est réservé pour mardi à 9 heures.")
        await self.settle()
        self.assertIn(UNBOOKED_RULE, self.session.replies)

    async def test_the_correction_stops_after_a_few_times(self):
        await self.ready()
        self.session.replies.clear()
        for _ in range(MAX_BOOKING_CORRECTIONS + 3):
            receptionist(self.agent, "Votre rendez-vous est confirmé.")
        await self.settle()
        self.assertEqual(self.session.replies.count(UNBOOKED_RULE), MAX_BOOKING_CORRECTIONS)

    async def test_a_real_booking_may_be_announced(self):
        await self.ready()
        await self.agent.book_appointment(None, 1, True)
        self.session.replies.clear()
        receptionist(self.agent, "C'est réservé, à mardi.")
        await self.settle()
        self.assertEqual(self.session.replies, [])

    async def test_a_line_that_cannot_book_never_claims_it_did(self):
        self.make_agent(cfg={**CFG, "bookingEnabled": False})
        receptionist(self.agent, "You're all booked for Tuesday.")
        await self.settle()
        self.assertIn(UNBOOKABLE_RULE, self.session.replies)


class SpokenYesTests(unittest.TestCase):
    def test_ways_callers_say_yes(self):
        for said in (
            "Oui, non, c'est ça", "Oui, c'est bien ça, pas d'erreur", "No problem, book it",
            "Je confirme", "Réservez-le", "Ouais, c'est beau",
        ):
            self.assertTrue(caller_agreed(said), said)
            self.assertFalse(caller_objected(said), said)

    def test_a_no_stays_a_no(self):
        for said in ("Non", "Non, pas mardi", "No, that's wrong", "Ne réservez pas"):
            self.assertFalse(caller_agreed(said), said)
            self.assertTrue(caller_objected(said), said)


class BookingClaimTests(unittest.TestCase):
    def test_claims(self):
        for said in (
            "C'est réservé!", "Parfait, votre rendez-vous est confirmé pour mardi.",
            "Je vous ai réservé jeudi à 10 h.", "You're all booked.",
            "Your appointment is confirmed for Tuesday.", "I've booked you for 9.",
            "Pas de problème, c'est réservé.",
        ):
            self.assertTrue(claims_booking(said), said)

    def test_not_claims(self):
        for said in (
            "Voulez-vous que je réserve mardi?", "Ce n'est pas réservé.",
            "Une fois que c'est confirmé, on vous rappelle.", "Is your appointment booked?",
            "Your appointment is not confirmed yet.", "Je vais vérifier les disponibilités.",
            "I can book that for you.", None,
        ):
            self.assertFalse(claims_booking(said), said)


class DeliveryTests(unittest.TestCase):
    def test_the_progress_delay_is_bounded(self):
        self.assertEqual(progress_seconds({}), PROGRESS_SECONDS)
        self.assertEqual(progress_seconds({"AGENT_PROGRESS_UPDATE_SECONDS": "0"}), 0.0)
        self.assertEqual(progress_seconds({"AGENT_PROGRESS_UPDATE_SECONDS": "1"}), 3.0)
        self.assertEqual(progress_seconds({"AGENT_PROGRESS_UPDATE_SECONDS": "nan"}), PROGRESS_SECONDS)

    def test_the_backend_model_is_told_to_finish_bookings(self):
        self.assertIn("book_appointment", BACKEND_INSTRUCTIONS)
        self.assertIn("NOT booked yet", BACKEND_INSTRUCTIONS)


if __name__ == "__main__":
    unittest.main()
