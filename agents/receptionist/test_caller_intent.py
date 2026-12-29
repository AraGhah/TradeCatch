"""A technician at the house, or a person on the phone? French and English."""

import unittest
from types import SimpleNamespace

from transfer_request import asks_visit_or_person, caller_intent, offers_transfer

try:
    import phrases
    from test_agent_flow import FlowCase, ctx_for
    from transfer_testing import FR_NORMAL
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

QUESTION_FR = "Voulez-vous qu'un spécialiste se déplace chez vous, ou parler à quelqu'un maintenant?"
QUESTION_EN = "Would you like someone to come to you, or to speak with someone now?"

SPEAK = [
    "Je veux parler à un technicien.",
    "Est-ce que je peux parler à un spécialiste?",
    "Passez-moi un technicien.",
    "Transférez-moi à un spécialiste.",
    "Bonjour, transfert-moi une vraie personne.",  # live call, 2026-12-27
    "Je veux parler à quelqu'un maintenant.",
    "Can I speak to a technician?",
    "I'd like to talk with a specialist, please.",
    "Put me through to a technician.",
    "I want to speak to someone about my appointment.",
]
VISIT = [
    "Non, prends rendez-vous pour un spécialiste.",  # live call, 2026-12-28
    "Je prends quelqu'un vient et regarde mon, mon robinet pour le fixer",  # same call
    "Envoyez-moi un technicien.",
    "J'ai besoin d'un technicien demain.",
    "Je voudrais qu'un plombier vienne chez nous.",
    "J'ai besoin de quelqu'un pour réparer ma toilette.",
    "Je voudrais un rendez-vous.",
    "Can you send a technician?",
    "I need a plumber to fix my sink.",
    "I need someone to come take a look at my furnace.",
    "I'd like to book a specialist for Thursday.",
    "I need an appointment.",
]
UNCLEAR = [
    "Je voudrais avoir un spécialiste s'il vous plaît.",  # live call, 2026-12-28
    "J'ai besoin d'un technicien.",
    "Je veux un plombier.",
    "Donnez-moi un technicien.",
    "Un spécialiste, s'il vous plaît.",
    "I'd like a specialist, please.",
    "I need a technician.",
    "Can I get a plumber?",
    "Technician, please.",
]
NEITHER = [
    None,
    "",
    "Mon robinet coule.",
    "My sink is leaking.",
    "Your technician was very polite last week and I just wanted to say thank you.",
    "I don't need a technician.",
    "Je n'ai pas besoin de technicien.",
    "Quels sont vos prix?",
    "Laissez faire.",
]


class CallerIntentTests(unittest.TestCase):
    def check(self, cases, expected):
        for text in cases:
            with self.subTest(text):
                self.assertEqual(caller_intent(text), expected)

    def test_speak_with_someone(self):
        self.check(SPEAK, "speak")

    def test_someone_to_come(self):
        self.check(VISIT, "visit")

    def test_not_said_which(self):
        self.check(UNCLEAR, "unclear")

    def test_neither(self):
        self.check(NEITHER, None)

    def test_the_question_itself_is_not_an_offer(self):
        for text in (QUESTION_FR, QUESTION_EN):
            with self.subTest(text):
                self.assertTrue(asks_visit_or_person(text))
                self.assertFalse(offers_transfer(text))
        self.assertTrue(offers_transfer("Voulez-vous que je vous transfère à quelqu'un?"))


class TransferGateTests(FlowCase):
    """What happens when the model reaches for transfer_to_human."""

    def caller(self, text):
        self.call.add_turn("caller", text)

    async def model_transfers(self):
        return await self.agent.transfer_to_human(ctx_for(self.session))

    def assertNotRung(self, reply):
        self.assertIn("NOT transferred", reply)
        self.assertEqual(self.job.transfers, [])
        self.assertEqual(self.session.replies, [], "nothing about a transfer is said")
        self.assertFalse(self.agent._transferring)

    def assertRung(self):
        self.assertEqual(self.job.transfers, ["tel:+14389957350"])

    async def test_unclear_asks_one_short_question_in_french(self):
        self.caller("Je voudrais avoir un spécialiste s'il vous plaît.")
        reply = await self.model_transfers()
        self.assertNotRung(reply)
        self.assertIn(QUESTION_FR, reply)

    async def test_unclear_asks_in_english(self):
        self.agent._lang.switch("en")
        self.call.language = "en"
        self.caller("I'd like a specialist, please.")
        reply = await self.model_transfers()
        self.assertNotRung(reply)
        self.assertIn(QUESTION_EN, reply)

    async def test_a_visit_is_never_transferred(self):
        for text in ("Envoyez-moi un technicien.", "I need a plumber to fix my sink."):
            with self.subTest(text):
                self.call.transcript.clear()
                self.caller(text)
                reply = await self.model_transfers()
                self.assertNotRung(reply)
                self.assertIn("carry on with the visit", reply)

    async def test_a_real_request_rings_at_once(self):
        self.caller("Je veux parler à un technicien.")
        await self.model_transfers()
        self.assertRung()

    async def test_the_answer_on_the_phone_transfers(self):
        self.caller("Je voudrais un spécialiste.")
        self.assertNotRung(await self.model_transfers())
        self.call.add_turn("agent", QUESTION_FR)
        self.caller("Au téléphone, maintenant.")
        await self.model_transfers()
        self.assertRung()

    async def test_the_answer_a_visit_does_not(self):
        self.caller("I'd like a technician.")
        await self.model_transfers()
        self.call.add_turn("agent", QUESTION_EN)
        self.caller("I want someone to come to my house.")
        self.assertNotRung(await self.model_transfers())

    async def test_a_bare_yes_to_the_question_is_asked_again_once_only(self):
        self.caller("Je voudrais un spécialiste.")
        await self.model_transfers()
        self.call.add_turn("agent", QUESTION_FR)
        self.caller("Oui.")
        self.assertNotRung(await self.model_transfers())
        await self.model_transfers()  # never a wall between a caller and a person
        self.assertRung()

    async def test_an_older_visit_leads_to_the_question_not_a_refusal(self):
        self.caller("Envoyez-moi un technicien.")
        self.call.add_turn("agent", "D'accord. C'est à quelle adresse?")
        self.caller("Finalement, j'aimerais mieux en direct.")
        reply = await self.model_transfers()
        self.assertNotRung(reply)
        self.assertIn(QUESTION_FR, reply)

    async def test_details_given_after_the_request_do_not_hide_it(self):
        self.caller("Je veux parler au gérant.")
        self.call.add_turn("agent", "C'est à quel nom?")
        self.caller("Marc Tremblay.")
        await self.model_transfers()
        self.assertRung()

    async def test_nothing_transcribed_trusts_the_voice_model(self):
        await self.model_transfers()
        self.assertRung()

    async def test_an_emergency_is_never_questioned(self):
        self.caller("Envoyez un plombier, c'est inondé!")
        reply = await self.agent.transfer_emergency(ctx_for(self.session))
        self.assertNotIn("NOT transferred", reply)
        self.assertEqual(len(self.job.transfers), 1)

    async def test_an_announcement_nobody_asked_for_is_not_carried_out(self):
        self.caller("Je voudrais un spécialiste.")
        self.agent._honor_transfer_announcement(FR_NORMAL)
        self.assertIsNone(self.agent._person_asked_at)
        self.assertIn("NOT transferred", self.session.replies[-1])
        self.assertEqual(self.job.transfers, [])

    async def test_without_live_transfer_the_question_offers_a_callback(self):
        self.assertIn(
            "l'équipe vous rappelle", phrases.visit_or_person_instruction("fr", can_transfer=False)
        )


class MissedWordsTests(FlowCase):
    """2026-12-28 16:40: pinned to English, a whole French sentence never came back."""

    def pinned_to_english(self):
        self.agent._stt_pinned = "en"
        self.agent._agent_state = "listening"
        self.agent._on_user_state(SimpleNamespace(old_state="listening", new_state="speaking"))
        self.agent._on_user_state(SimpleNamespace(old_state="speaking", new_state="listening"))

    async def test_lost_words_are_asked_again_at_once(self):
        self.pinned_to_english()
        await self.agent._answer_missed("fr")
        self.assertIn("did not catch it", self.session.replies[-1])
        self.assertIn("Canadian French", self.session.replies[-1])

    async def test_words_that_came_back_are_simply_answered(self):
        self.pinned_to_english()
        self.agent._on_transcribed(SimpleNamespace(transcript="Bonjour", is_final=True, language="fr"))
        self.assertFalse(self.agent._missed_words("fr", True))
        await self.agent._answer_missed("fr")
        self.assertEqual(self.session.replies, [])

    async def test_only_clear_speech_in_another_language_than_the_pinned_one(self):
        self.pinned_to_english()
        self.assertTrue(self.agent._missed_words("fr", True))
        self.assertFalse(self.agent._missed_words("en", True))
        self.assertFalse(self.agent._missed_words("fr", False))
        self.agent._agent_state = "speaking"
        self.assertFalse(self.agent._missed_words("fr", True))


if __name__ == "__main__":
    unittest.main()
