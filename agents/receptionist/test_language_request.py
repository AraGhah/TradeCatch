"""Regression: a caller asked for English and Sophie kept answering in French.

On the 2026-12-14 call the switch waited for 32 detected utterances, and twice after it
the model answered in French: it never called set_language. A spoken request now
switches the call in code, at once, and a reply already under way in the old language
is replaced by one in the new language. Same voice, same conversation.
"""

from __future__ import annotations

import unittest
from types import SimpleNamespace

import phrases
from test_agent_flow import FlowCase, GptLiveLanguageTests, heard, said


class LanguageRequestPhraseTests(unittest.TestCase):
    def test_requests_for_english(self):
        for text in (
            "Can we continue in English please?",
            "In English, please.",
            "Parlez-vous anglais?",
            "Est-ce qu'on peut parler en anglais?",
            "Do you speak English?",
            "English please",
            "Uh, English.",
            "Je ne parle pas français",
            "Sorry, I don't speak French",
            "Could you switch to English?",
            "Can we switch from French to English?",
        ):
            self.assertEqual(phrases.language_request(text), "en", text)

    def test_requests_for_french(self):
        for text in (
            "En français s'il vous plaît",
            "Can you speak French?",
            "I'd rather talk in French",
            "Je préfère parler français",
            "Vous parlez le français?",
            "I don't speak English very well",
            "Je comprends pas l'anglais",
        ):
            self.assertEqual(phrases.language_request(text), "fr", text)

    def test_naming_a_language_is_not_a_request(self):
        for text in (
            "My French doors are stuck",
            "Il a un accent anglais",
            "I need someone to talk to about my French drain",
            "Je parle français et anglais",
            "J'ai un problème de chauffe-eau",
            "",
            None,
        ):
            self.assertIsNone(phrases.language_request(text), text)


class ImmediateSwitchTests(FlowCase):
    make_agent = GptLiveLanguageTests.make_agent

    async def french_call(self):
        await self.agent.on_enter()
        said(self.agent, "user", "Bonjour, j'ai une fuite sous l'évier de la cuisine")
        self.agent._on_heard(heard("fr"))
        await self.settle()
        self.assertEqual(self.call.language, "fr")
        return len(self.agent.rules), len(self.session.replies)

    async def test_a_spoken_request_switches_the_call_at_once(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "listening"
        said(self.agent, "user", "Sorry, can we continue in English please?")
        await self.settle()
        self.assertEqual(self.call.language, "en")
        self.assertEqual(len(self.agent.rules), rules + 1)
        self.assertIn("speak only North American English", self.agent.rules[-1])
        # Nothing was under way: the model's own answer follows the new rule, no extra reply.
        self.assertEqual(self.session.interrupts, 0)
        self.assertEqual(len(self.session.replies), replies)

    async def test_a_reply_already_under_way_in_french_is_replaced_in_english(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "speaking"
        said(self.agent, "user", "Do you speak English?")
        await self.settle()
        self.assertEqual(self.session.interrupts, 1, "the French reply is cut, never doubled")
        self.assertEqual(len(self.session.replies), replies + 1)
        self.assertIn("speak only North American English", self.session.replies[-1])
        self.assertIn("Do not greet again", self.session.replies[-1])
        # The conversation is kept: same record, details intact.
        self.assertIn("fuite", self.call.transcript[0]["text"])

    async def test_one_request_heard_twice_switches_once(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "thinking"
        self.agent._on_transcribed(SimpleNamespace(transcript="English please", is_final=True))
        said(self.agent, "user", "English please")
        await self.settle()
        self.assertEqual(self.session.interrupts, 1)
        self.assertEqual(len(self.session.replies), replies + 1)
        self.assertEqual(len(self.agent.rules), rules + 1)

    async def test_and_back_to_french(self):
        await self.french_call()
        said(self.agent, "user", "In English please")
        await self.settle()
        self.agent._language_asked = None
        said(self.agent, "user", "Finalement, en français s'il vous plaît")
        await self.settle()
        self.assertEqual(self.call.language, "fr")
        self.assertIn("speak only Canadian French", self.agent.rules[-1])

    async def test_naming_a_language_changes_nothing(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "speaking"
        said(self.agent, "user", "C'est pour ma porte française qui coince, my French doors")
        await self.settle()
        self.assertEqual(self.call.language, "fr")
        self.assertEqual(len(self.agent.rules), rules)
        self.assertEqual(self.session.interrupts, 0)

    async def test_a_language_the_line_does_not_offer_is_not_switched_to(self):
        select = {**(self.cfg.get("languageSelect") or {}), "languages": ["fr"]}
        self.make_agent(cfg={**self.cfg, "languageSelect": select})
        self.assertEqual(phrases.enabled_languages(self.agent._cfg or None), ["fr"])
        await self.agent.on_enter()
        said(self.agent, "user", "In English please")
        await self.settle()
        self.assertEqual(self.call.language, "fr")


if __name__ == "__main__":
    unittest.main()
