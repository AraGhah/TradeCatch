"""Listening, memory, address confirmation, silence and recovery, through the real agent.

Each test plays a piece of a real call: what the caller says (transcript turns, as the
voice model reports them), what the model saves and books (tool calls), and what the
agent then allows. Fakes stand in for LiveKit and TradeCatch, as in test_agent_flow.
"""

import asyncio
import copy
import unittest
from types import SimpleNamespace

try:
    import agent as A
    from test_agent_flow import CFG, FakeSession, FlowCase, GptLiveHarness, said, state
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")


def caller(agent, text):
    said(agent, "user", text)


def receptionist(agent, text):
    said(agent, "assistant", text)


class AddressTakingTests(FlowCase):
    async def test_several_details_in_one_sentence_are_saved_at_once(self):
        caller(
            self.agent,
            "Oui bonjour, Marie Tremblay, j'ai un dégât d'eau sous l'évier, c'est au douze trente "
            "rue Saint-Denis à Montréal",
        )
        text = await self.agent.record_details(
            None,
            caller_name="Marie Tremblay",
            reason="Fuite d'eau sous l'évier de la cuisine, le plancher est mouillé.",
            street_number="douze trente",
            street_name="rue St-Denis",
            city="Montréal",
        )
        self.assertEqual(self.call.address.formatted(), "1230 rue Saint-Denis, Montréal, QC")
        self.assertIn("name: Marie Tremblay", text)
        self.assertIn('read the address back once, naturally, as: "1230, rue Saint-Denis, à Montréal"', text)
        # Nothing already given is listed as still to ask.
        self.assertNotIn("the caller's name", text.split("Still to ask")[-1] if "Still to ask" in text else "")
        self.assertNotIn("street address", text)

    async def test_an_assumed_city_is_caught_and_asked_for(self):
        caller(self.agent, "C'est au 12 rue des Pins")
        text = await self.agent.record_details(
            None, street_number="12", street_name="rue des Pins", city="Montréal"
        )
        self.assertIn("does not seem to have said the city (Montréal)", text)
        self.assertIn("Never assume or fill in an address", text)
        self.assertEqual(self.call.address_unheard, ["city"])

    async def test_only_the_bad_part_is_asked_again(self):
        caller(self.agent, "1230 rue Saint-Denis, Montréal, H2X 1O4")
        text = await self.agent.record_details(
            None, street_number="1230", street_name="rue Saint-Denis", city="Montréal", postal_code="H2X 1O4"
        )
        self.assertIn("NOT saved: the postal code", text)
        self.assertIn("repeat only the postal code, letter by letter", text)
        # The rest is kept: the address is usable without a postal code.
        self.assertEqual(self.call.slots["serviceAddress"], "1230 rue Saint-Denis, Montréal, QC")

    async def test_a_missing_part_is_asked_for_alone(self):
        caller(self.agent, "C'est rue Saint-Denis à Montréal")
        text = await self.agent.record_details(None, street_name="rue Saint-Denis", city="Montréal")
        self.assertIn("Ask only for the civic (street) number; keep what you already have.", text)
        self.assertNotIn("serviceAddress", self.call.slots)

    async def test_a_correction_changes_one_part_and_needs_a_new_read_back(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(None, street_number="1230", street_name="rue Saint-Denis", city="Montréal")
        receptionist(self.agent, "Parfait, donc 1230, rue Saint-Denis, à Montréal, c'est bien ça?")
        caller(self.agent, "Oui")
        self.assertTrue(self.call.address_confirmed)

        caller(self.agent, "Ah non pardon, c'est 1320")
        text = await self.agent.record_details(None, street_number="1320")
        self.assertEqual(self.call.address.formatted(), "1320 rue Saint-Denis, Montréal, QC")
        self.assertFalse(self.call.address_confirmed)
        # Only the corrected part is said again, never the whole address.
        self.assertIn('as: "1320, rue Saint-Denis"', text)
        self.assertNotIn('as: "1320, rue Saint-Denis, à Montréal"', text)
        receptionist(self.agent, "Donc 1320, rue Saint-Denis, c'est ça?")
        caller(self.agent, "Oui")
        self.assertTrue(self.call.address_confirmed)

    async def test_a_no_after_the_read_back_does_not_confirm(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(None, street_number="1230", street_name="rue Saint-Denis", city="Montréal")
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal?")
        caller(self.agent, "Non, c'est à Laval")
        self.assertFalse(self.call.address_confirmed)
        text = await self.agent.record_details(None, address_confirmed=True)
        self.assertIn("not right", text)

    async def test_confirming_without_a_read_back_is_refused(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(None, street_number="1230", street_name="rue Saint-Denis", city="Montréal")
        text = await self.agent.record_details(None, address_confirmed=True)
        self.assertIn("NOT confirmed yet. Before booking, read the address back once", text)
        self.assertFalse(self.call.address_confirmed)

    async def test_the_model_can_confirm_after_its_read_back(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(None, street_number="1230", street_name="rue Saint-Denis", city="Montréal")
        receptionist(self.agent, "Je confirme : 1230, rue Saint-Denis, à Montréal.")
        caller(self.agent, "Mm-hm.")  # not a clear yes, but not a no
        self.assertFalse(self.call.address_confirmed)
        self.assertEqual(await self.agent.record_details(None, address_confirmed=True), "Saved. Address confirmed. " + self.call.on_file("fr"))
        self.assertTrue(self.call.address_confirmed)

    async def test_an_english_caller_gets_an_english_read_back(self):
        await self.agent.set_language(None, "en")
        caller(self.agent, "It's 55 Main Street in Ottawa, K1A 0B1")
        text = await self.agent.record_details(
            None, street_number="55", street_name="Main St", city="Ottawa", postal_code="K1A 0B1"
        )
        self.assertIn('"55, Main Street, in Ottawa, postal code K 1 A 0 B 1"', text)


class ConfirmedBookingTests(FlowCase):
    async def ready(self, confirm=True, summary=True):
        await self._ready(confirm)
        if summary and confirm:
            receptionist(self.agent, "Parfait. Donc mardi à 9 h, pour le chauffe-eau, c'est bien ça?")
            caller(self.agent, "Oui")

    async def _ready(self, confirm):
        caller(self.agent, "Marie Tremblay, 1230 rue Saint-Denis à Montréal, mon chauffe-eau fuit")
        await self.agent.record_details(
            None,
            caller_name="Marie Tremblay",
            callback_same_as_caller_id=True,
            street_number="1230",
            street_name="rue Saint-Denis",
            city="Montréal",
            reason="Le chauffe-eau du sous-sol fuit depuis ce matin.",
        )
        if confirm:
            receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est ça?")
            caller(self.agent, "Oui exactement")
        await self.agent.check_availability(None, preferred_time="mardi matin")

    async def test_no_booking_at_an_address_never_read_back(self):
        await self.ready(confirm=False)
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("NOT booked yet: the caller has not confirmed the address", text)
        self.assertIn('"1230, rue Saint-Denis, à Montréal"', text)
        self.assertEqual(self.client.book_calls, [])

    async def test_no_booking_before_the_summary_is_accepted(self):
        await self.ready()
        text = await self.agent.book_appointment(None, 1)
        self.assertIn("NOT booked yet. First sum up", text)
        self.assertIn("Marie Tremblay", text)
        self.assertIn("mardi à 9 h", text)
        self.assertEqual(self.client.book_calls, [])

    async def test_a_confirmed_booking_sends_the_checked_address_and_the_problem(self):
        await self.ready()
        text = await self.agent.book_appointment(None, 1, True)
        self.assertTrue(text.startswith("BOOKED."))
        body = self.client.book_calls[0]
        self.assertEqual(body["serviceAddress"], "1230 rue Saint-Denis, Montréal, QC")
        self.assertIs(body["strictAddress"], True)
        self.assertEqual(body["issue"], "Le chauffe-eau du sous-sol fuit depuis ce matin.")
        self.assertEqual(body["callbackE164"], "+15145550142")
        # The report says the address was confirmed (no "not confirmed" note).
        self.assertEqual(self.call.payload()["slots"]["serviceAddress"], "1230 rue Saint-Denis, Montréal, QC")

    async def test_a_denied_address_blocks_the_booking(self):
        await self.ready(confirm=False)
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal?")
        caller(self.agent, "Non, pas tout à fait")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("NOT booked: the caller said the address is not right", text)
        self.assertEqual(self.client.book_calls, [])

    async def test_missing_details_are_saved_not_asked_again(self):
        caller(self.agent, "C'est Marie Tremblay")
        await self.agent.check_availability(None)
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("If the caller already told you any of it, save it with record_details now WITHOUT asking again", text)

    async def test_the_servers_own_address_check_is_relayed_part_by_part(self):
        await self.ready()
        self.client.book_result = {
            "status": "missing_details",
            "missing": ["service address"],
            "address": {"status": "incomplete", "missing": ["postal_code"]},
        }
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("only postal code of the address", text)
        self.assertFalse(self.call.booked)

    async def test_the_caller_id_is_the_callback_number_when_none_was_saved(self):
        # Production call 2026-12-05: "on peut vous rappeler à ce numéro?" "Ouais", but
        # the backend model never saved callback_same_as_caller_id, so every booking
        # was held for a missing callback number and the call ended as a request.
        caller(self.agent, "Marie Tremblay, 1230 rue Saint-Denis à Montréal, mon chauffe-eau fuit")
        await self.agent.record_details(
            None,
            caller_name="Marie Tremblay",
            street_number="1230",
            street_name="rue Saint-Denis",
            city="Montréal",
            reason="Le chauffe-eau du sous-sol fuit depuis ce matin.",
        )
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est ça?")
        caller(self.agent, "Oui exactement")
        await self.agent.check_availability(None, preferred_time="mardi matin")
        held = await self.agent.book_appointment(None, 1)
        self.assertIn("NOT booked yet. First sum up", held)
        self.assertIn("the number they are calling from", held)
        receptionist(self.agent, "Alors Marie, mardi à 9 h, et on vous rappelle à ce numéro. C'est bien ça?")
        caller(self.agent, "Oui")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertTrue(text.startswith("BOOKED."), text)
        self.assertEqual(self.client.book_calls[0]["callbackE164"], "+15145550142")

    async def test_a_number_the_caller_gave_is_never_replaced_by_the_caller_id(self):
        await self.ready()
        await self.agent.record_details(None, callback_number="514 555 0199")
        await self.agent.book_appointment(None, 1, True)
        self.assertEqual(self.client.book_calls[0]["callbackE164"], "+15145550199")

    async def test_an_unusable_number_is_asked_again_not_swapped_for_the_caller_id(self):
        await self.ready()
        self.call.slots.pop("callbackE164")
        await self.agent.record_details(None, callback_number="514 55")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("callback number", text)
        self.assertEqual(self.client.book_calls, [])

    async def test_without_a_caller_id_the_number_is_still_asked(self):
        self.call.from_e164 = None
        caller(self.agent, "Marie Tremblay, 1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(
            None, caller_name="Marie Tremblay", street_number="1230",
            street_name="rue Saint-Denis", city="Montréal",
            reason="Le chauffe-eau du sous-sol fuit depuis ce matin.",
        )
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est ça?")
        caller(self.agent, "Oui")
        await self.agent.check_availability(None)
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("callback number", text)
        self.assertEqual(self.client.book_calls, [])

    async def test_no_booking_until_the_day_and_time_are_read_back(self):
        await self.ready(summary=False)
        receptionist(self.agent, "Parfait, je vous réserve ça?")
        caller(self.agent, "Oui")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("NOT booked yet: the caller has not heard the day and time", text)
        self.assertIn('"mardi à 9 h"', text)
        self.assertEqual(self.client.book_calls, [])

        receptionist(self.agent, "Je confirme : mardi à 9 h, au 1230, rue Saint-Denis. C'est bien ça?")
        caller(self.agent, "Oui, c'est ça")
        self.assertTrue((await self.agent.book_appointment(None, 1, True)).startswith("BOOKED."))
        self.assertEqual(len(self.client.book_calls), 1)

    async def test_tomorrow_alone_is_not_a_date_check(self):
        await self.ready(summary=False)
        receptionist(self.agent, "Donc demain à 9 h, c'est bien ça?")
        caller(self.agent, "Oui")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("the weekday and the time", text)
        self.assertEqual(self.client.book_calls, [])

    async def test_the_wrong_time_read_back_is_not_a_date_check(self):
        await self.ready(summary=False)
        receptionist(self.agent, "Donc mardi à 13 h 30, c'est bien ça?")
        caller(self.agent, "Oui")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn('"mardi à 9 h"', text)
        self.assertEqual(self.client.book_calls, [])

    async def test_the_date_hold_never_strands_a_booking(self):
        # Held once; if the read-back still is not heard (a transcript that lost it), the
        # second attempt books rather than looping on the caller.
        await self.ready(summary=False)
        self.assertIn("NOT booked yet", await self.agent.book_appointment(None, 1, True))
        self.assertTrue((await self.agent.book_appointment(None, 1, True)).startswith("BOOKED."))

    async def test_one_booking_per_call_even_after_a_retry(self):
        await self.ready()
        await self.agent.book_appointment(None, 1, True)
        again = await self.agent.book_appointment(None, 2, True)
        self.assertIn("Already booked", again)
        self.assertEqual(len(self.client.book_calls), 1)


class SilenceAfterAnAnswerTests(FlowCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        await self.agent.on_enter()
        await self.settle()
        self.session.replies.clear()

    async def test_an_unanswered_caller_is_answered_not_asked_if_still_there(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        caller(self.agent, "1230 rue Saint-Denis")
        self.agent._on_user_state(state("away"))
        await self.settle()
        self.assertEqual(len(self.session.replies), 1)
        self.assertIn("The caller already answered you", self.session.replies[0])
        self.assertNotIn("toujours là", self.session.replies[0])
        self.assertEqual(self.job.deleted, 0)

    async def test_the_nudge_is_limited_then_the_normal_check_in_comes_back(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        caller(self.agent, "1230 rue Saint-Denis")
        for _ in range(2):
            self.agent._on_user_state(state("away"))
            await self.settle()
        # The next "away" comes a full check-in window later: now it is real silence.
        self.agent._caller_active_at -= 60
        self.agent._on_user_state(state("away"))
        await self.settle()
        self.assertIn("toujours là", self.session.replies[-1])
        self.assertEqual(sum("already answered" in r for r in self.session.replies), 2)

    async def test_interim_words_keep_the_check_in_away(self):
        self.agent._on_transcribed(SimpleNamespace(transcript="douze trente", is_final=False))
        self.agent._on_user_state(state("away"))
        await self.settle()
        self.assertEqual(self.session.replies, [])
        self.assertGreaterEqual(self.session.away_resets, 1)
        # What the caller is saying counts as heard for the address check.
        self.assertEqual(self.call.pending_caller_text, "douze trente")

    async def test_a_caller_who_starts_talking_during_the_grace_gets_no_check_in(self):
        self.agent.quiet_grace = 0.05
        self.session.user_state = "speaking"
        self.agent._on_user_state(state("away"))
        await self.settle()
        self.assertEqual(self.session.replies, [])

    async def test_real_silence_still_gets_a_check_in(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        self.agent._on_user_state(state("away"))
        await self.settle()
        self.assertIn("Êtes-vous toujours là?", self.session.replies[0])


class ReconnectHarness(GptLiveHarness):
    """gpt-live with the duplex session the agent listens to for reconnects."""

    live = None
    duplex_session = property(lambda self: self.live)


class MemoryTests(FlowCase):
    def make_agent(self, cfg=None, client="default", transfers=None):
        return _gpt_live(self, cfg, client, transfers)

    async def test_a_reconnect_restates_what_the_caller_already_gave(self):
        handlers = {}
        live = SimpleNamespace(on=lambda name, fn: handlers.setdefault(name, fn))
        self.agent.live = live
        await self.agent.on_enter()
        caller(self.agent, "Marie Tremblay, 1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(
            None, caller_name="Marie Tremblay", street_number="1230", street_name="rue Saint-Denis", city="Montréal"
        )
        before = len(self.agent.rules)
        handlers["session_reconnected"](SimpleNamespace())
        await self.settle()
        self.assertEqual(len(self.agent.rules), before + 1)
        memo = self.agent.rules[-1]
        self.assertIn("WHAT THE CALLER ALREADY GAVE YOU", memo)
        self.assertIn("Marie Tremblay", memo)
        self.assertIn("1230, rue Saint-Denis", memo)
        self.assertIn("never ask again", memo)

    async def test_a_long_call_restates_the_details_now_and_then(self):
        await self.agent.on_enter()
        await self.agent.record_details(None, caller_name="Marie Tremblay")
        before = len(self.agent.rules)
        for i in range(A.MEMO_EVERY_TURNS):
            said(self.agent, "user" if i % 2 else "assistant", f"tour {i}")
        await self.settle()
        self.assertEqual(sum("ALREADY GAVE" in r for r in self.agent.rules[before:]), 1)


def _gpt_live(case, cfg=None, client="default", transfers=None):
    case.agent = ReconnectHarness(
        cfg=copy.deepcopy(case.cfg if cfg is None else cfg),
        call=case.call,
        client=case.client if client == "default" else client,
        sip_identity="sip_1",
        transfers=transfers or case.transfers,
    )
    case.agent.fake_session = FakeSession()
    case.agent._ctx = case.job
    case.agent.quiet_grace = 0
    case.agent.start_voice_model()
    case.session = case.agent.fake_session
    return case.agent


class ResumeTests(FlowCase):
    """The voice session died: the same call goes on with a backup voice."""

    def die(self):
        self.agent._on_close(
            SimpleNamespace(reason=A.CloseReason.ERROR, error=RuntimeError("model down"))
        )

    async def test_the_call_continues_and_only_the_backup_reports_it(self):
        resumed = []

        async def resume(failed):
            resumed.append(failed)
            return True

        self.agent.resume = resume
        await self.agent.record_details(None, caller_name="Marie Tremblay")
        self.die()
        await self.settle()
        self.assertEqual(resumed, [self.agent])
        self.assertEqual(self.job.deleted, 0)  # nobody hung up on the caller
        self.assertEqual(self.job.transfers, [])
        self.assertEqual(self.client.reports, [])  # the backup agent reports at the end
        self.assertTrue(self.call.resumed)
        await self.agent.finish()
        self.assertEqual(self.client.reports, [])

    async def test_a_backup_that_cannot_start_falls_back_to_the_old_recovery(self):
        async def resume(failed):
            raise RuntimeError("no backup voice")

        self.agent.resume = resume
        self.make_agent(transfers=A.TransferSettings(mode="off"))
        self.agent.resume = resume
        self.die()
        await self.settle()
        self.assertEqual(self.job.deleted, 1)
        self.assertEqual(len(self.client.reports), 1)

    async def test_the_backup_agent_keeps_the_language_and_greets_no_one(self):
        await self.agent.set_language(None, "en")
        await self.agent.record_details(None, caller_name="Marie Tremblay")
        backup = A.ReceptionistAgent(
            cfg=copy.deepcopy(CFG),
            call=self.call,
            client=self.client,
            sip_identity="sip_1",
            transfers=self.transfers,
            resumed_from=self.agent,
        )
        self.assertIs(backup._lang, self.agent._lang)
        # What the caller was last heard speaking and asking for carries over too.
        self.assertEqual(backup._language_asked, self.agent._language_asked)
        self.assertEqual(backup._heard_language, self.agent._heard_language)
        backup_session = FakeSession()
        type(backup).session = property(lambda self: backup_session)
        try:
            await backup.on_enter()
        finally:
            del type(backup).session
        self.assertEqual(len(backup_session.replies), 1)
        reply = backup_session.replies[0]
        self.assertIn("small problem on the line", reply)
        self.assertIn("North American English", reply)
        self.assertIn("Marie Tremblay", reply)
        self.assertNotIn("Bonjour, ici Acme", reply)


class BudgetTests(unittest.IsolatedAsyncioTestCase):
    """A slow server costs the caller one wait, never two back to back."""

    async def test_no_retry_after_a_slow_first_attempt(self):
        import tradecatch_api as T

        client = T.TradeCatchClient("https://example.test", "secret", retry_pause=0)
        calls = []

        async def slow(method, path, *, timeout, json=None, params=None):
            calls.append(timeout)
            await asyncio.sleep(0.05)
            return (503, {})

        client._request = slow
        old_budget, old_min = T.LIVE_TOOL_BUDGET_SECONDS, T.MIN_RETRY_SECONDS
        T.LIVE_TOOL_BUDGET_SECONDS, T.MIN_RETRY_SECONDS = 0.06, 0.03
        try:
            self.assertIsNone(await client.book({"x": 1}))
        finally:
            T.LIVE_TOOL_BUDGET_SECONDS, T.MIN_RETRY_SECONDS = old_budget, old_min
        self.assertEqual(len(calls), 1)

    async def test_a_quick_failure_is_retried(self):
        import tradecatch_api as T

        client = T.TradeCatchClient("https://example.test", "secret", retry_pause=0)
        answers = [None, (200, {"ok": True, "booking": {"status": "confirmed"}})]

        async def flaky(method, path, *, timeout, json=None, params=None):
            return answers.pop(0)

        client._request = flaky
        self.assertEqual(await client.book({"x": 1}), {"status": "confirmed"})


if __name__ == "__main__":
    unittest.main()
