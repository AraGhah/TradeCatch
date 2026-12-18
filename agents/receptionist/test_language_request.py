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
from language import Heard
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
            "Sorry, English again please",
            "Can we go back to English?",
            # Debugger call 2026-12-16: both languages named, the second one declined.
            "Excusez-moi. Can we continue in English, please? My French is not great",
            "My French is rusty",
        ):
            self.assertEqual(phrases.language_request(text), "en", text)

    def test_requests_for_french(self):
        for text in (
            "On peut revenir au français?",
            "Can you speak French?",
            "En français s'il vous plaît",
            "Can you speak French?",
            "I'd rather talk in French",
            "Je préfère parler français",
            "Vous parlez le français?",
            "I don't speak English very well",
            "Je comprends pas l'anglais",
            "Mon anglais n'est pas très bon, on peut parler français?",
        ):
            self.assertEqual(phrases.language_request(text), "fr", text)

    def test_naming_a_language_is_not_a_request(self):
        for text in (
            "My French doors are stuck",
            "The label on the water heater is in French",
            "Le manuel est écrit en anglais, je ne trouve pas le numéro",
            "My French doors are not closing",
            "My French is great",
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
        self.assertIn("From now on reply in North American English", self.agent.rules[-1])
        # Nothing was under way: the model's own answer follows the new rule, no extra reply.
        self.assertEqual(self.session.interrupts, 0)
        self.assertEqual(len(self.session.replies), replies)

    async def speak(self, *chunks):
        """The voice model says a reply: its text streams through transcription_node."""

        async def stream():
            for chunk in chunks:
                yield chunk

        return [chunk async for chunk in self.agent._watch_reply_language(stream())]

    async def test_a_reply_started_in_french_after_the_request_is_redone_in_english(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "speaking"
        said(self.agent, "user", "Do you speak English?")
        await self.settle()
        self.assertEqual(self.session.interrupts, 0, "nothing is cut before it is heard")
        spoken = await self.speak("Oui, bien sûr, je ", "peux vous aider avec ça.")
        await self.settle()
        self.assertEqual("".join(spoken), "Oui, bien sûr, je peux vous aider avec ça.")
        self.assertEqual(self.session.interrupts, 1, "the French reply is cut, never doubled")
        self.assertEqual(len(self.session.replies), replies + 1)
        self.assertIn("Answer them now in North American English", self.session.replies[-1])
        self.assertIn("you speak French and English", self.session.replies[-1])
        self.assertIn("Do not greet again", self.session.replies[-1])
        # The conversation is kept: same record, details intact.
        self.assertIn("fuite", self.call.transcript[0]["text"])

    async def test_a_reply_already_in_the_new_language_is_never_cut(self):
        # Debugger call, 2026-12-16: the voice model answered "Oui, bien sûr," to a request
        # for French, and the old code cut it to say the same thing again.
        await self.agent.on_enter()
        said(self.agent, "user", "Hello, I need a plumber, my toilet keeps running.")
        self.agent._on_heard(heard("en"))
        await self.settle()
        self.agent._agent_state = "speaking"
        said(self.agent, "user", "Est-ce que vous parlez français? J'aimerais continuer en français s'il vous plaît.")
        await self.settle()
        replies = len(self.session.replies)
        await self.speak("Oui, bien sûr, ", "on continue en français.")
        await self.settle()
        self.assertEqual(self.session.interrupts, 0)
        self.assertEqual(len(self.session.replies), replies)
        self.assertEqual(self.call.language, "fr")
        self.assertIsNone(self.agent._switch_watch)

    async def test_one_request_heard_twice_switches_once(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "thinking"
        self.agent._on_transcribed(SimpleNamespace(transcript="English please", is_final=True))
        said(self.agent, "user", "English please")
        await self.settle()
        self.assertEqual(len(self.agent.rules), rules + 1)
        await self.speak("D'accord, je vous écoute, ", "quelle est votre adresse?")
        await self.speak("Parfait, je vous écoute toujours.")
        await self.settle()
        self.assertEqual(self.session.interrupts, 1)
        self.assertEqual(len(self.session.replies), replies + 1)
        updates = [r for r in self.agent.rules if r.startswith("# LANGUAGE UPDATE")]
        self.assertEqual(len(updates), 1)

    async def test_and_back_to_french(self):
        await self.french_call()
        said(self.agent, "user", "In English please")
        await self.settle()
        self.agent._language_asked = None
        said(self.agent, "user", "Finalement, en français s'il vous plaît")
        await self.settle()
        self.assertEqual(self.call.language, "fr")
        self.assertIn("From now on reply in Canadian French", self.agent.rules[-1])

    async def test_the_listener_hears_the_request_before_the_voice_models_transcript(self):
        rules, replies = await self.french_call()
        self.agent._agent_state = "thinking"
        self.agent._on_listener_request("en")
        await self.settle()
        self.assertEqual(self.call.language, "en")
        self.assertEqual(len(self.agent.rules), rules + 1)
        # The voice model's transcript of the same words arrives later: nothing more happens.
        said(self.agent, "user", "Can we continue in English please?")
        await self.settle()
        self.assertEqual(len(self.agent.rules), rules + 1)
        await self.speak("Sure, no problem. What is the address?")
        await self.settle()
        self.assertEqual(self.session.interrupts, 0)
        self.assertEqual(len(self.session.replies), replies)

    async def test_a_request_asked_in_english_is_not_the_caller_choosing_english(self):
        await self.agent.on_enter()
        self.agent._on_heard(heard("en"))
        await self.settle()
        self.agent._on_listener_request("fr")  # "Can we speak French please?"
        self.agent._on_heard(Heard("en", 5, 0.95, text_language="en"))  # the same words
        await self.settle()
        self.assertEqual(self.call.language, "fr")
        self.assertNotEqual(self.agent._recent_caller_language(), "en")
        # So an English reply now is drift, corrected, not the caller being followed.
        said(self.agent, "assistant", "Sure, what is the address of the house?")
        await self.settle()
        self.assertEqual(self.call.language, "fr")

    async def test_asking_for_the_language_already_spoken_cuts_nothing(self):
        await self.agent.on_enter()
        rules, replies = len(self.agent.rules), len(self.session.replies)
        self.agent._agent_state = "speaking"
        self.agent._on_listener_request("fr")
        await self.settle()
        self.assertTrue(self.agent._lang.decided)
        self.assertEqual(self.call.language, "fr")
        self.assertEqual(self.session.interrupts, 0)
        # One standing rule ("stay in French"), after the reply; nothing extra is said.
        self.agent._on_agent_state(SimpleNamespace(new_state="listening"))
        await self.settle()
        self.assertEqual((len(self.agent.rules), len(self.session.replies)), (rules + 1, replies))
        self.assertIn("Stay in Canadian French", self.agent.rules[-1])

    async def test_switching_several_times_keeps_one_conversation(self):
        await self.french_call()
        for wanted, text in (
            ("en", "In English please"),
            ("fr", "Finalement, en français s'il vous plaît"),
            ("en", "Sorry, English again please"),
        ):
            self.agent._language_asked = None
            said(self.agent, "user", text)
            await self.settle()
            self.assertEqual(self.call.language, wanted)
        # Every turn is still on the one call record, in order.
        self.assertIn("fuite", self.call.transcript[0]["text"])
        self.assertEqual(self.call.transcript[-1]["text"], "Sorry, English again please")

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
