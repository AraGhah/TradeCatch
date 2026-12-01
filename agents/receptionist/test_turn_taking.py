"""Turn-taking and booking guards found on spoken test calls (lk agent debugger --audio,
production voice openai/gpt-live-1, 2026-12-01).

Reproduced there:
* The caller answered while a check-in ("Êtes-vous toujours là?") was being said. The
  realtime voice finished the check-in over them, left the answer unanswered for 10 s,
  then asked "toujours là?" again: a queued instruction is said whenever the model can,
  and it cannot be taken back.
* The realtime voice reports the caller's words only after it has started answering, so
  "no reply yet" must not be judged from transcripts alone.
* A read-back answered "yes" was asked a second time because the model saved the
  address and the confirmation in one call, after the read-back.
"""

import asyncio
import unittest
import unittest.mock
from types import SimpleNamespace

try:
    import agent as A
    from test_agent_flow import FlowCase, state
    from test_reliability_flow import caller, receptionist
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

import phrases


class CheckInTests(FlowCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        await self.agent.on_enter()
        await self.settle()
        self.session.replies.clear()
        self.agent.reply_watchdog_seconds = 30  # out of the way unless a test needs it

    async def check_in(self):
        self.agent._caller_active_at = None
        self.agent._on_user_state(state("away"))
        await self.settle()
        return self.session.replies[-1]

    async def test_a_check_in_is_said_only_if_the_caller_is_still_silent(self):
        receptionist(self.agent, "Pour le retour d'appel, puis-je utiliser ce numéro?")
        line = await self.check_in()
        self.assertIn("ONLY IF the caller has said nothing", line)
        self.assertIn("Êtes-vous toujours là?", line)

    async def test_a_check_in_said_after_the_caller_answered_is_followed_by_an_answer(self):
        receptionist(self.agent, "Pour le retour d'appel, puis-je utiliser ce numéro?")
        await self.check_in()
        caller(self.agent, "Oui, ce numéro-là, c'est correct")
        # The voice still says the queued check-in, after the caller's answer.
        receptionist(self.agent, "Êtes-vous toujours là? Are you still there?")
        await self.settle()
        self.assertIn("The caller already answered you", self.session.replies[-1])
        self.assertNotIn("toujours là", self.session.replies[-1])

    async def test_a_check_in_is_not_an_answer(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        caller(self.agent, "1230 rue Saint-Denis")
        receptionist(self.agent, "Êtes-vous toujours là?")
        self.assertTrue(self.agent._caller_waiting())

    async def test_an_undecided_call_checks_in_in_the_language_the_caller_speaks(self):
        self.assertFalse(self.agent._lang.decided)
        caller(self.agent, "Bonjour, mon drain de cuisine est bouché depuis hier, l'eau descend plus")
        receptionist(self.agent, "D'accord. Est-ce que l'eau déborde?")
        line = await self.check_in()
        self.assertIn("Êtes-vous toujours là?", line)
        self.assertNotIn("Are you still there?", line)


class ReplyWatchdogTests(FlowCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        await self.agent.on_enter()
        await self.settle()
        self.session.replies.clear()
        self.agent.reply_watchdog_seconds = 0.05

    async def test_an_answer_that_gets_no_reply_is_prompted(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        self.agent._on_agent_state(state("listening"))
        with self.assertLogs("agent-tradecatch-receptionist", level="WARNING") as logs:
            caller(self.agent, "1230 rue Saint-Denis")
            await asyncio.sleep(0.15)
        self.assertIn("no reply", "\n".join(logs.output))
        self.assertIn("The caller already answered you", self.session.replies[-1])

    async def test_no_prompt_when_the_voice_answered_before_the_transcript_came(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        # gpt-live: the answer starts, then the caller's words are reported.
        self.agent._on_agent_state(state("speaking"))
        caller(self.agent, "1230 rue Saint-Denis")
        self.agent._on_agent_state(state("listening"))
        await asyncio.sleep(0.15)
        self.assertEqual(self.session.replies, [])

    async def test_no_prompt_while_the_agent_is_thinking(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        caller(self.agent, "1230 rue Saint-Denis")
        self.agent._on_agent_state(state("thinking"))
        await asyncio.sleep(0.15)
        self.assertEqual(self.session.replies, [])

    async def test_no_prompt_once_the_agent_has_answered(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        caller(self.agent, "1230 rue Saint-Denis")
        receptionist(self.agent, "Parfait, et dans quelle ville?")
        await asyncio.sleep(0.15)
        self.assertEqual(self.session.replies, [])

    async def test_one_unanswered_turn_is_prompted_once_by_the_watchdog(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        self.agent._on_agent_state(state("listening"))
        caller(self.agent, "1230 rue Saint-Denis")
        await asyncio.sleep(0.3)
        self.assertEqual(sum("already answered" in r for r in self.session.replies), 1)

    async def test_prompts_for_one_turn_are_limited(self):
        receptionist(self.agent, "Quelle est votre adresse?")
        caller(self.agent, "1230 rue Saint-Denis")
        await asyncio.sleep(0.12)  # the watchdog's prompt
        for _ in range(3):  # then silence: "away" again and again, still no reply
            self.agent._on_user_state(state("away"))
            await self.settle()
        self.assertEqual(sum("already answered" in r for r in self.session.replies), A.MAX_UNANSWERED_NUDGES)


class ReadBackOnceTests(FlowCase):
    async def test_a_full_read_back_just_before_saving_confirms_without_asking_twice(self):
        caller(self.agent, "C'est au 4250 boulevard Saint-Laurent à Montréal")
        receptionist(self.agent, "C'est bien le 4250 boulevard Saint-Laurent à Montréal?")
        caller(self.agent, "Oui, c'est ça")
        text = await self.agent.record_details(
            None,
            street_number="4250",
            street_name="boulevard Saint-Laurent",
            city="Montréal",
            address_confirmed=True,
        )
        self.assertIn("Address confirmed.", text)
        self.assertTrue(self.call.address_confirmed)

    async def test_a_partial_read_back_does_not_confirm_a_part_never_read(self):
        caller(self.agent, "C'est au 2100 rue Sainte-Catherine Est, appartement 5, à Montréal")
        receptionist(self.agent, "C'est bien le 2100 rue Sainte-Catherine Est à Montréal?")
        caller(self.agent, "Oui")
        text = await self.agent.record_details(
            None,
            street_number="2100",
            street_name="rue Sainte-Catherine Est",
            unit="5",
            city="Montréal",
            address_confirmed=True,
        )
        self.assertIn("NOT confirmed", text)
        self.assertFalse(self.call.address_confirmed)

    async def test_yes_but_with_a_correction_is_not_a_confirmation(self):
        caller(self.agent, "2100 rue Sainte-Catherine Est, appartement 3, à Montréal")
        await self.agent.record_details(
            None, street_number="2100", street_name="rue Sainte-Catherine Est", unit="3", city="Montréal"
        )
        receptionist(self.agent, "Donc 2100, rue Sainte-Catherine Est, appartement 3, à Montréal?")
        caller(self.agent, "Oui, mais c'est l'appartement 5, pas 3")
        self.assertFalse(self.call.address_confirmed)
        text = await self.agent.record_details(None, address_confirmed=True)
        self.assertIn("not a clear yes", text)
        self.assertFalse(self.call.address_confirmed)

    async def test_confirming_before_the_caller_answers_waits_for_the_answer(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(None, street_number="1230", street_name="rue Saint-Denis", city="Montréal")
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est bien ça?")

        async def answer_late():
            await asyncio.sleep(0.3)
            caller(self.agent, "Oui")

        late = asyncio.create_task(answer_late())
        text = await self.agent.record_details(None, address_confirmed=True)
        await late
        self.assertIn("Address confirmed.", text)

    async def test_no_answer_at_all_is_not_a_confirmation(self):
        caller(self.agent, "1230 rue Saint-Denis à Montréal")
        await self.agent.record_details(None, street_number="1230", street_name="rue Saint-Denis", city="Montréal")
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est bien ça?")
        text = await self.agent.record_details(None, address_confirmed=True)
        self.assertIn("has not answered your read-back", text)
        self.assertFalse(self.call.address_confirmed)


class BookingGuardTests(FlowCase):
    async def ready(self):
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
        receptionist(self.agent, "Donc 1230, rue Saint-Denis, à Montréal, c'est ça?")
        caller(self.agent, "Oui exactement")
        await self.agent.check_availability(None, preferred_time="mardi matin")

    async def test_no_booking_when_the_callers_answer_to_the_summary_is_a_no(self):
        await self.ready()
        receptionist(self.agent, "Marie Tremblay, au 1230 rue Saint-Denis, mardi à 9 h. C'est bien ça?")
        caller(self.agent, "Attendez, non, mardi ça marche pas finalement")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertIn("NOT booked: the caller's last words were not a yes", text)
        self.assertEqual(self.client.book_calls, [])

    async def test_a_yes_to_the_summary_books_even_after_a_one_moment(self):
        await self.ready()
        receptionist(self.agent, "Marie Tremblay, au 1230 rue Saint-Denis, mardi à 9 h. C'est bien ça?")
        caller(self.agent, "Oui, parfait")
        receptionist(self.agent, "Un instant, je réserve.")
        text = await self.agent.book_appointment(None, 1, True)
        self.assertTrue(text.startswith("BOOKED."))

    async def test_after_a_booking_with_no_answer_no_other_time_is_booked(self):
        await self.ready()
        self.client.book_result = None  # a timeout: it may have been made anyway
        receptionist(self.agent, "Marie Tremblay, au 1230 rue Saint-Denis, mardi à 9 h. C'est bien ça?")
        caller(self.agent, "Oui")
        first = await self.agent.book_appointment(None, 1, True)
        self.assertIn("did not respond", first)
        caller(self.agent, "Oui, essayez l'autre heure")
        other = await self.agent.book_appointment(None, 2, True)
        self.assertIn("no other time can be booked", other)
        self.assertEqual(len(self.client.book_calls), 1)
        # The same time can be retried: the server never books it twice.
        self.client.book_result = {"status": "confirmed", "appointmentId": "apt_1",
                                   "startAt": self.call.offer(1).start_at, "label": "mardi à 9 h"}
        caller(self.agent, "Oui, réessayez")
        again = await self.agent.book_appointment(None, 1, True)
        self.assertTrue(again.startswith("BOOKED."))
        self.assertIsNone(self.call.uncertain_booking_at)


class FakeSTT:
    def __init__(self):
        self.languages = []

    def update_options(self, *, language):
        self.languages.append(language)


class EarlyRecogniserPinTests(FlowCase):
    """Speech-to-text pipeline: "multi" mode lost French postal codes and most facts on
    phone audio with noise (live_eval/stt_bench.py), so the recogniser is pinned as soon
    as a sentence is plainly French or English, before the call's language is decided."""

    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.tuned, self.plain = FakeSTT(), FakeSTT()
        self.session.stt = SimpleNamespace(_stt_instances=[self.tuned, self.plain])

    def heard(self, text, language):
        self.agent._on_transcribed(SimpleNamespace(transcript=text, is_final=True, language=language))

    async def test_a_plain_french_sentence_pins_both_recognisers_to_quebec_french(self):
        self.heard("Bonjour, mon chauffe-eau fuit au sous-sol depuis ce matin", "fr")
        self.assertEqual(self.tuned.languages, ["fr-CA"])
        self.assertEqual(self.plain.languages, ["fr-CA"])
        self.assertEqual(self.agent.heard_language(), "fr")
        self.heard("C'est au 3450 boulevard René-Lévesque Ouest", "fr")
        self.assertEqual(self.tuned.languages, ["fr-CA"])  # once

    async def test_a_mislabelled_or_short_turn_pins_nothing(self):
        self.heard("Wei seisah?", "id")  # "Oui, c'est ça" heard as Indonesian
        self.heard("Oui", "fr")
        self.heard("Hi, my kitchen sink is clogged since this morning", "fr")  # tag and words disagree
        self.assertEqual(self.tuned.languages, [])
        self.assertIsNone(self.agent.heard_language())

    async def test_an_english_caller_is_pinned_to_english(self):
        self.heard("Hi, my kitchen sink is clogged and the water is not going down", "en-US")
        self.assertEqual(self.tuned.languages, ["en"])

    async def test_the_realtime_voice_has_no_recogniser_to_pin(self):
        self.session.stt = None
        self.heard("Bonjour, mon chauffe-eau fuit au sous-sol depuis ce matin", "fr")
        self.assertIsNone(self.agent._stt_pinned)

    async def test_the_pin_can_be_turned_off(self):
        with unittest.mock.patch.dict("os.environ", {"AGENT_STT_PIN_LANGUAGE": "off"}):
            self.heard("Bonjour, mon chauffe-eau fuit au sous-sol depuis ce matin", "fr")
        self.assertEqual(self.tuned.languages, [])


class PhraseTests(unittest.TestCase):
    def test_check_in_detection(self):
        self.assertTrue(phrases.is_check_in("Êtes-vous toujours là? Are you still there?"))
        self.assertTrue(phrases.is_check_in("Allô? Est-ce que vous m'entendez?"))
        self.assertFalse(phrases.is_check_in("Parfait, je note le 1230 rue Saint-Denis."))

    def test_caller_language_needs_agreeing_turns(self):
        self.assertEqual(phrases.caller_language(["Bonjour, mon drain est bouché depuis hier"]), "fr")
        self.assertIsNone(phrases.caller_language(["Oui"]))
        # Switching: the last turns disagree, so it is not decided from them.
        self.assertIsNone(
            phrases.caller_language(["Bonjour, mon drain est bouché depuis hier", "Hi, can we do this in English please"])
        )
        self.assertEqual(
            phrases.caller_language(["Hi, my kitchen sink is clogged", "Yes, it is at the back of the house"]),
            "en",
        )


if __name__ == "__main__":
    unittest.main()
