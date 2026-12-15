"""Urgency: indirect expressions in French and English, emergency kept apart, the level
kept for the whole call and sent with the caller's reason."""

from __future__ import annotations

import unittest

from call_record import CallRecord
from test_agent_flow import FlowCase
from urgency import EMERGENCY, NOT_URGENT, URGENT, CallUrgency, classify


def level(text: str) -> str | None:
    heard = classify(text)
    return heard.level if heard else None


class ClassifyTests(unittest.TestCase):
    def test_indirect_urgency_in_english(self):
        for said in (
            "It's sort of urgent.",
            "It's somewhat urgent.",
            "it's kind of urgent actually",
            "It's a bit urgent",
            "I need someone as soon as possible.",
            "Can you send someone ASAP?",
            "I need someone today if possible",
            "We need a plumber quickly",
            "It's pretty pressing",
        ):
            self.assertEqual(level(said), URGENT, said)

    def test_indirect_urgency_in_french(self):
        for said in (
            "C'est quand même urgent.",
            "J'aurais besoin de quelqu'un rapidement.",
            "c'est un peu urgent",
            "Le plus vite possible s'il vous plaît",
            "J'aimerais que quelqu'un passe au plus vite",
            "Dès que possible",
            "C'est assez pressant",
            "Ça presse un peu",
            "Il me faut un technicien aujourd'hui",
            "Pouvez-vous venir rapidement?",
        ):
            self.assertEqual(level(said), URGENT, said)

    def test_it_can_wait(self):
        for said in (
            "It's not urgent",
            "It's not that urgent, no rush",
            "No hurry, whenever you can",
            "Ce n'est pas urgent",
            "C'est pas pressé",
            "Rien de pressé",
            "Ça peut attendre la semaine prochaine",
            "Ce n'est pas une urgence",
            "It's not an emergency",
        ):
            self.assertEqual(level(said), NOT_URGENT, said)

    def test_not_an_emergency_but_urgent_is_urgent(self):
        self.assertEqual(level("It's not an emergency but I need someone today"), URGENT)
        self.assertEqual(level("Ce n'est pas une urgence mais j'ai besoin de quelqu'un rapidement"), URGENT)

    def test_danger_is_an_emergency_not_just_urgent(self):
        for said in (
            "I smell gas in the kitchen",
            "Ça sent le gaz",
            "There's smoke coming from the panel",
            "Il y a des étincelles dans la prise",
            "L'eau coule partout au sous-sol",
            "The basement is flooding",
            "My CO alarm is going off",
        ):
            self.assertEqual(level(said), EMERGENCY, said)

    def test_ordinary_words_are_not_urgency(self):
        for said in (
            "My fireplace needs cleaning",
            "Parlez moins rapidement s'il vous plaît",
            "I'd like a quote for a gas stove",
            "Mon chauffe-eau fait du bruit",
            "Tuesday works",
            "",
        ):
            self.assertIsNone(level(said), said)

    def test_the_reason_is_the_callers_own_words(self):
        heard = classify("  C'est quand même   urgent, le sous-sol est humide ")
        self.assertEqual(heard.reason, "C'est quand même urgent, le sous-sol est humide")


class CallUrgencyTests(unittest.TestCase):
    def test_the_level_is_kept_for_the_whole_call(self):
        u = CallUrgency()
        self.assertTrue(u.hear("It's sort of urgent"))
        for said in ("My name is Marie", "Tuesday works", "Yes", "Merci"):
            self.assertFalse(u.hear(said))
        self.assertEqual(u.level, URGENT)
        self.assertEqual(u.reason, "It's sort of urgent")

    def test_the_first_justification_is_kept(self):
        u = CallUrgency()
        u.hear("J'aurais besoin de quelqu'un rapidement")
        u.hear("Oui c'est urgent")
        self.assertEqual(u.reason, "J'aurais besoin de quelqu'un rapidement")

    def test_an_explicit_later_statement_wins_but_never_over_an_emergency(self):
        u = CallUrgency()
        u.hear("C'est urgent")
        u.hear("Finalement ce n'est pas urgent, ça peut attendre")
        self.assertEqual(u.level, NOT_URGENT)
        u.hear("Ah non attendez, ça sent le gaz")
        self.assertEqual(u.level, EMERGENCY)
        u.hear("Bon, c'est pas urgent")
        self.assertEqual(u.level, EMERGENCY, "danger is never talked down")

    def test_unknown_until_the_caller_says_something(self):
        u = CallUrgency()
        u.hear("Bonjour, j'ai un robinet qui fuit")
        self.assertIsNone(u.level)
        self.assertIsNone(u.describe())


class ReportTests(unittest.TestCase):
    def test_the_report_carries_the_level_and_the_reason(self):
        call = CallRecord(call_id="c1", number="+15145550000")
        call.add_turn("caller", "J'ai une fuite sous l'évier")
        self.assertNotIn("urgency", call.payload(), "never guessed")
        call.add_turn("caller", "C'est quand même urgent")
        call.add_turn("agent", "Je comprends.")
        call.add_turn("caller", "Mardi ça marche")
        body = call.payload()
        self.assertEqual(body["urgency"], {"level": "urgent", "reason": "C'est quand même urgent"})

    def test_an_emergency_flag_reports_an_emergency(self):
        call = CallRecord(call_id="c1", number="+15145550000")
        call.emergency = True
        self.assertEqual(call.payload()["urgency"]["level"], "emergency")

    def test_the_memo_to_the_model_keeps_the_urgency(self):
        call = CallRecord(call_id="c1", number="+15145550000")
        call.update(caller_name="Marie")
        call.add_turn("caller", "I need someone as soon as possible")
        self.assertIn('urgency: urgent (caller said: "I need someone as soon as possible")', call.on_file("en"))


class RecordDetailsUrgencyTests(FlowCase):
    async def test_the_model_can_record_urgency_from_the_callers_words(self):
        self.agent._call.add_turn("caller", "Faudrait que ça soit fait cette semaine idéalement")
        await self.agent.record_details(None, reason="Robinet qui fuit", urgency="urgent")
        self.assertEqual(self.agent._call.urgency.level, URGENT)
        self.assertEqual(
            self.agent._call.urgency.reason, "Faudrait que ça soit fait cette semaine idéalement"
        )

    async def test_an_emergency_from_the_model_is_an_emergency(self):
        self.agent._call.add_turn("caller", "Il y a de l'eau qui sort du plafond")
        await self.agent.record_details(None, emergency=True)
        self.assertEqual(self.agent._call.urgency.level, EMERGENCY)


if __name__ == "__main__":
    unittest.main()
