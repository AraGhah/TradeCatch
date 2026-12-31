"""How long a doubtful end of turn waits. French and English, as callers really say it."""

import unittest
from types import SimpleNamespace

from turn_patience import (
    DICTATING_SECONDS,
    DICTATING_PAUSE,
    FINISHED_SECONDS,
    UNFINISHED_SECONDS,
    patience_enabled,
    turn_state,
    wait_for,
)

try:
    from test_agent_flow import FlowCase
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

ADDRESS_FR = "Quelle est l'adresse des travaux?"
ADDRESS_EN = "What's the address there?"
PHONE_FR = "À quel numéro peut-on vous rappeler?"

FINISHED = [
    # The live call of 2026-12-28 16:40: each of these waited 2.5 s.
    ("Yeah. Hello. How are you?", None),
    ("Allô", None),
    ("Non, prends rendez-vous pour un spécialiste.", None),
    ("My sink is leaking.", "How can I help?"),
    ("Mon robinet coule depuis hier.", None),
    ("Ça coule partout, là.", None),
    ("Oui.", ADDRESS_FR),
    ("Oui, c'est ça.", ADDRESS_FR),
    ("Yes, that's right.", ADDRESS_EN),
    ("514 555 0199", PHONE_FR),
    ("C'est le 1 514 555 0199.", PHONE_FR),
    ("1230 rue Saint-Denis, Montréal, H2X 1Y4", ADDRESS_FR),
    ("Jeudi matin.", "C'est pour quand, idéalement?"),
    ("Who is it for?", None),
]
DICTATING = [
    ("1230 rue Saint-Denis", ADDRESS_FR),
    ("It's 45 Main Street", ADDRESS_EN),
    ("514 555", PHONE_FR),
    ("C'est au 1230", None),
    ("G H A R", "Pouvez-vous l'épeler?"),
    ("H 2 X", None),
]
UNFINISHED = [
    ("My address is", ADDRESS_EN),
    ("I need someone to", None),
    ("The problem is that the", None),
    ("Mon adresse, c'est le", ADDRESS_FR),
    ("Je voudrais un rendez-vous pour", None),
    ("J'appelle parce que", None),
    ("Euh", None),
    ("Um...", None),
    ("Well, my kitchen,", None),
    ("", None),
    (None, None),
]


class TurnStateTests(unittest.TestCase):
    def check(self, cases, expected):
        for text, question in cases:
            with self.subTest(text=text, question=question):
                self.assertEqual(turn_state(text, question), expected)

    def test_complete_sentences(self):
        self.check(FINISHED, "finished")

    def test_addresses_and_numbers_under_way(self):
        self.check(DICTATING, "dictating")

    def test_sentences_left_open(self):
        self.check(UNFINISHED, "unfinished")

    def test_waits_are_ordered_and_leave_room_for_the_answer(self):
        self.assertLess(wait_for("finished"), wait_for("dictating"))
        self.assertLess(wait_for("dictating"), wait_for("unfinished"))
        self.assertLessEqual(DICTATING_SECONDS, 1.6)  # + about 0.4 s of voice: 2 s
        self.assertEqual(wait_for("unfinished"), UNFINISHED_SECONDS)

    def test_the_operators_longest_wait_is_a_ceiling(self):
        self.assertEqual(wait_for("unfinished", 0.8), 0.8)
        self.assertEqual(wait_for("finished", 0.8), 0.8)
        self.assertEqual(wait_for("unfinished", 4.0), 4.0)

    def test_switch(self):
        self.assertTrue(patience_enabled({}))
        self.assertFalse(patience_enabled({"AGENT_TURN_PATIENCE": "off"}))


class TurnWaitWiringTests(FlowCase):
    def pipeline(self, **endpointing):
        self.waits = []
        self.session.stt = object()
        self.session.options = SimpleNamespace(
            endpointing={"mode": "fixed", "min_delay": 0.3, "max_delay": 2.5, **endpointing}
        )
        self.session.update_options = lambda *, endpointing_opts: self.waits.append(
            (endpointing_opts["min_delay"], endpointing_opts["max_delay"])
        )

    def hears(self, text, final=True):
        self.agent._on_transcribed(SimpleNamespace(transcript=text, is_final=final, language="fr"))

    async def test_each_utterance_chooses_its_own_wait(self):
        self.pipeline()
        self.hears("Mon robinet coule.")
        self.hears("Mon adresse, c'est le")
        self.hears("C'est au 1230")
        self.assertEqual(self.waits, [
            (0.3, FINISHED_SECONDS), (0.3, UNFINISHED_SECONDS), (DICTATING_PAUSE, DICTATING_SECONDS)
        ])

    async def test_interim_words_and_an_unchanged_wait_send_nothing(self):
        self.pipeline()
        self.hears("Mon robinet", final=False)
        self.hears("Mon robinet coule.")
        self.hears("Depuis hier matin.")
        self.assertEqual(self.waits, [(0.3, FINISHED_SECONDS)])

    async def test_a_learned_delay_is_left_alone(self):
        self.pipeline(mode="dynamic")
        self.hears("Mon robinet coule.")
        self.assertEqual(self.waits, [])

    async def test_never_shorter_than_the_minimum(self):
        self.pipeline(min_delay=1.4)
        self.hears("Mon robinet coule.")
        self.assertEqual(self.waits, [(1.4, 1.4)])

    async def test_the_short_wait_comes_back_after_an_address(self):
        self.pipeline()
        self.hears("C'est au 1230 rue Saint-Denis")
        self.hears("Oui, c'est ça.")
        self.assertEqual(self.waits[-1], (0.3, FINISHED_SECONDS))

    async def test_the_realtime_voice_is_untouched(self):
        self.pipeline()
        self.session.stt = None
        self.hears("Mon robinet coule.")
        self.assertEqual(self.waits, [])


if __name__ == "__main__":
    unittest.main()
