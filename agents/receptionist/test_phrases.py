import unittest

import phrases

CFG = {
    "businessName": "Acme",
    "languageSelect": {
        "startLanguage": "fr",
        "languages": ["fr", "en"],
        # What the server also sends for the earlier, keypad-based agent: ignored now.
        "timeoutSeconds": 3,
        "keys": {"1": "en", "2": "fr"},
        "opening": {
            "statement": {"text": "Bonjour! Merci d'avoir appelé Acme.", "lang": "fr"},
            "menu": [
                {"text": "Pour continuer en français, restez en ligne.", "lang": "fr"},
                {"text": "For English, press 1.", "lang": "en"},
            ],
        },
        "detection": {
            "opening": [
                {"text": "Bonjour, ici Acme.", "lang": "fr"},
                {"text": "How can I help you?", "lang": "en"},
            ],
            "ask": [
                {"text": "Français ou anglais?", "lang": "fr"},
                {"text": "French or English?", "lang": "en"},
            ],
        },
    },
    "silence": {
        "checkInSeconds": 6,
        "maxCheckIns": 2,
        "checkIn": {"fr": "Vous êtes là?", "en": "Still with me?"},
        "goodbye": {"fr": "Au revoir!", "en": "Goodbye!"},
    },
}


class OpeningTests(unittest.TestCase):
    def test_a_bilingual_line_is_answered_in_french_only(self):
        # The server still sends a bilingual opening that ends in English: a French
        # caller then answered right after English, and the agent's own English came
        # back as echo and decided the call (2026-12-16). The pickup is French only.
        self.assertEqual(
            phrases.opening_lines(CFG),
            [("fr", "Bonjour, ici Acme."), ("fr", "Comment puis-je vous aider ?")],
        )
        text = phrases.opening_instruction(CFG)
        self.assertNotIn("How can I help you", text)
        self.assertNotIn("North American English", text)

    def test_the_owners_own_french_question_is_used(self):
        cfg = dict(CFG)
        cfg["languageSelect"] = dict(
            CFG["languageSelect"],
            afterChoice={"fr": {"question": "Qu'est-ce que je peux faire pour vous ?"}},
        )
        self.assertEqual(phrases.opening_lines(cfg)[-1], ("fr", "Qu'est-ce que je peux faire pour vous ?"))

    def test_a_bilingual_line_that_starts_in_english_opens_in_english(self):
        cfg = {"businessName": "Acme", "receptionistName": "Sophie", "languageSelect": dict(CFG["languageSelect"], startLanguage="en")}
        self.assertEqual(
            phrases.opening_lines(cfg),
            [("en", "Hello, this is Sophie from Acme."), ("en", "How can I help you?")],
        )

    def test_there_is_no_keypad_menu_in_the_opening(self):
        text = phrases.opening_instruction(CFG)
        self.assertNotIn("press", text.lower())
        self.assertNotIn("restez en ligne", text)
        self.assertNotIn("appuyez", text.lower())

    def test_an_older_server_gets_the_same_greeting_from_the_business_name(self):
        older = {"businessName": "Acme", "languageSelect": {"opening": CFG["languageSelect"]["opening"]}}
        text = phrases.opening_instruction(older)
        self.assertIn('"Bonjour, ici Lucie de Acme."', text)
        self.assertIn('"Comment puis-je vous aider ?"', text)
        self.assertNotIn("How can I help you", text)
        self.assertNotIn("press 1", text)

    def test_an_empty_config_greets_in_french(self):
        self.assertEqual(
            phrases.opening_lines({}),
            [("fr", "Bonjour, ici Lucie."), ("fr", "Comment puis-je vous aider ?")],
        )

    def test_a_single_language_line_greets_and_asks_in_that_language(self):
        cfg = {
            "businessName": "Acme",
            "languageSelect": {"startLanguage": "en", "languages": ["en"]},
        }
        lines = phrases.opening_lines(cfg)
        self.assertTrue(all(lang == "en" for lang, _ in lines))
        self.assertEqual(
            [text for _, text in lines],
            ["Hello, this is Lucie from Acme.", "How can I help you?"],
        )

    def test_a_french_line_greets_with_the_exact_french_words(self):
        cfg = {
            "businessName": "Acme Plomberie",
            "languageSelect": {"startLanguage": "fr", "languages": ["fr"]},
        }
        self.assertEqual(
            [text for _, text in phrases.opening_lines(cfg)],
            ["Bonjour, ici Lucie de Acme Plomberie.", "Comment puis-je vous aider ?"],
        )

    def test_the_name_is_the_one_the_business_chose(self):
        cfg = {"businessName": "Acme", "receptionistName": "Sophie", "languageSelect": {"languages": ["en"], "startLanguage": "en"}}
        self.assertEqual(phrases.opening_lines(cfg)[0][1], "Hello, this is Sophie from Acme.")

    def test_no_business_name_still_introduces_her(self):
        self.assertEqual(phrases.introduction("fr", "Lucie", ""), "Bonjour, ici Lucie.")
        self.assertEqual(phrases.introduction("en", "Lucie", ""), "Hello, this is Lucie.")

    def test_malformed_server_lines_are_ignored(self):
        cfg = {"businessName": "Acme", "languageSelect": {"detection": {"opening": [{"text": 5}, "x", {"text": " "}]}}}
        self.assertIn("Bonjour, ici Lucie de Acme.", phrases.opening_instruction(cfg))

    def test_the_model_is_told_to_add_nothing(self):
        self.assertIn("Add nothing else", phrases.opening_instruction(CFG))


class AskTests(unittest.TestCase):
    def test_asks_in_both_languages_in_their_own_voices(self):
        text = phrases.ask_instruction(CFG)
        self.assertIn('[Canadian French (Québec)] "Français ou anglais?"', text)
        self.assertIn('[North American English] "French or English?"', text)

    def test_falls_back_to_the_standard_question(self):
        text = phrases.ask_instruction({})
        self.assertIn("Français ou anglais?", text)
        self.assertIn("French or English?", text)

    def test_recognises_the_question_whoever_asked_it(self):
        self.assertTrue(phrases.spoken_ask("Français ou anglais? French or English?"))
        self.assertTrue(phrases.spoken_ask("Sorry, French or English?"))
        self.assertTrue(phrases.spoken_ask("francais ou anglais"))
        self.assertFalse(phrases.spoken_ask("Bonjour, ici Acme. How can I help you?"))
        self.assertFalse(phrases.spoken_ask(None))


class SettingsTests(unittest.TestCase):
    def test_reads_the_language_settings(self):
        self.assertEqual(phrases.start_language(CFG), "fr")
        self.assertEqual(phrases.enabled_languages(CFG), ["fr", "en"])

    def test_defaults_when_the_server_is_older(self):
        self.assertEqual(phrases.start_language(None), "fr")
        self.assertEqual(phrases.enabled_languages({}), ["fr", "en"])

    def test_the_keypad_settings_are_gone(self):
        self.assertFalse(hasattr(phrases, "menu_keys"))
        self.assertFalse(hasattr(phrases, "menu_timeout_seconds"))
        self.assertFalse(hasattr(phrases, "after_choice"))

    def test_silence_texts_follow_the_call_language(self):
        self.assertEqual(phrases.silence_texts(CFG, "fr"), ("Vous êtes là?", "Au revoir!"))
        self.assertEqual(phrases.silence_texts(CFG, "en"), ("Still with me?", "Goodbye!"))

    def test_silence_texts_have_fallbacks_in_both_languages(self):
        fr_check, fr_bye = phrases.silence_texts({}, "fr")
        en_check, en_bye = phrases.silence_texts({}, "en")
        self.assertIn("toujours là", fr_check)
        self.assertIn("Au revoir", fr_bye)
        self.assertIn("still there", en_check)
        self.assertIn("Goodbye", en_bye)

    def test_silence_settings(self):
        self.assertEqual(phrases.silence_settings(CFG), (6.0, 2))
        self.assertEqual(phrases.silence_settings({}), (8.0, 1))
        self.assertEqual(
            phrases.silence_settings({"silence": {"checkInSeconds": 5, "maxCheckIns": 0}}),
            (5.0, 0),
        )


class QuietTests(unittest.TestCase):
    def test_a_known_language_is_spoken_in_that_language_only(self):
        text = phrases.quiet_instruction(CFG, "en", "check_in")
        self.assertIn('[North American English] "Still with me?"', text)
        self.assertNotIn("Vous êtes là?", text)

    def test_an_unknown_language_is_spoken_in_both_start_language_first(self):
        text = phrases.quiet_instruction(CFG, None, "check_in")
        self.assertLess(text.index("Vous êtes là?"), text.index("Still with me?"))

    def test_the_goodbye_is_bilingual_too_before_the_language_is_known(self):
        text = phrases.quiet_instruction(CFG, None, "goodbye")
        self.assertIn("Au revoir!", text)
        self.assertIn("Goodbye!", text)


class SayTests(unittest.TestCase):
    def test_says_one_fixed_line_in_the_given_language(self):
        text = phrases.say_instruction("fr", "Êtes-vous toujours là?")
        self.assertIn('[Canadian French (Québec)] "Êtes-vous toujours là?"', text)
        self.assertIn("Add nothing else", text)


class DirectiveTests(unittest.TestCase):
    def test_a_known_language_is_locked_and_the_greeting_is_never_replayed(self):
        text = phrases.language_directive("en")
        self.assertIn("North American English", text)
        self.assertIn("Never repeat the greeting", text)
        self.assertNotIn("menu", text.lower())

    def test_french_directive_names_quebec_french(self):
        self.assertIn("Québec", phrases.language_directive("fr"))

    def test_before_the_caller_is_heard_the_call_is_french_and_follows_the_caller(self):
        for text in (phrases.language_directive("fr", confirmed=False), phrases.language_directive(None)):
            self.assertIn("The call starts in Canadian French (Québec)", text)
            self.assertIn("Reply in the language the caller speaks to you", text)
            self.assertIn("if they answer in English, reply in North American English", text)
            self.assertNotIn("Français ou anglais", text)

    def test_with_detection_the_model_still_switches_at_once_when_asked(self):
        text = phrases.language_directive("fr", detecting=True)
        self.assertIn("LANGUAGE UPDATE", text)
        self.assertIn("call set_language and answer in that language right away", text)

    def test_no_rule_ever_limits_the_model_to_one_language(self):
        # 2026-12-16: told "Speak only North American English", the voice model told a
        # French caller it could only help in English.
        texts = [
            phrases.language_directive(language, detecting=detecting, confirmed=confirmed)
            for language in ("fr", "en", None)
            for detecting in (True, False)
            for confirmed in (True, False)
        ]
        texts += [phrases.language_update(lang) for lang in ("fr", "en")]
        texts += [phrases.language_drift_update(lang) for lang in ("fr", "en")]
        texts += [phrases.switched_instruction(lang) for lang in ("fr", "en")]
        for text in texts:
            self.assertNotIn("speak only", text.lower())
        for text in texts[:-6]:
            self.assertIn("never tell a caller that you can only speak one language", text)
        for lang in ("fr", "en"):
            self.assertIn("you speak French and English", phrases.switched_instruction(lang))

    def test_every_switch_keeps_the_voice_and_the_conversation(self):
        for text in (phrases.language_directive("fr"), phrases.language_update("en")):
            self.assertTrue("same voice" in text or "everything the caller already told you" in text, text)

    def test_without_detection_the_model_switches_on_request(self):
        text = phrases.language_directive("fr", detecting=False)
        self.assertIn("by calling set_language, when the caller asks", text)
        self.assertNotIn("TradeCatch also listens", text)

    def test_never_switches_for_an_accent_a_borrowed_word_or_a_name(self):
        for detecting in (True, False):
            for language in ("fr", "en", None):
                text = phrases.language_directive(language, detecting=detecting)
                for cause in ("an accent", "a borrowed word", "a name"):
                    self.assertIn(cause, text)
        self.assertIn("Only the caller ASKING", phrases.language_directive("en"))

    def test_spelled_letters_and_digits_are_not_words(self):
        # 2026-12-17: a spelled family name was counted as a six-word English sentence.
        self.assertLessEqual(phrases.count_words("G H A H R A M A N Y A N"), 1)
        self.assertIsNone(phrases.speech_language("G H A H R A M A N Y A N"))
        self.assertIsNone(phrases.speech_language("A. I. A. I. A. I."))
        self.assertEqual(phrases.count_words("H2X 1Y4"), 0)
        self.assertEqual(phrases.count_words("I need a plumber today"), 5)

    def test_offers_french_or_english_for_any_other_language(self):
        self.assertIn("can help in either, and ask which they prefer", phrases.language_directive("en"))

    def test_the_update_rules_never_mention_a_menu(self):
        self.assertNotIn("menu", phrases.language_update("en").lower())
        self.assertIn("Automatic language detection is not available", phrases.detection_unavailable_update())
        self.assertIn("Français ou anglais? French or English?", phrases.detection_unavailable_update())


if __name__ == "__main__":
    unittest.main()


class ReplyLanguageTests(unittest.TestCase):
    def test_plain_french_and_english_replies_are_recognised(self):
        self.assertEqual(
            phrases.reply_language("Parfait, je note votre adresse. Quel jour vous conviendrait le mieux?"),
            "fr",
        )
        self.assertEqual(phrases.reply_language("Très bien, à mardi!"), "fr")
        self.assertEqual(
            phrases.reply_language("Perfect, I have your address. Which day works best for you?"),
            "en",
        )

    def test_short_mixed_or_name_only_lines_are_not_judged(self):
        for text in ("OK.", "123 rue Principale, Montréal.", "Merci!", "", None, "Merci, thank you."):
            self.assertIsNone(phrases.reply_language(text), text)

    def test_the_languages_a_caller_names_are_found(self):
        self.assertEqual(phrases.languages_named("Pouvez-vous me parler en anglais?"), {"en"})
        self.assertEqual(phrases.languages_named("Can you speak FRENCH please"), {"fr"})
        self.assertEqual(phrases.languages_named("En français, s'il vous plaît"), {"fr"})
        self.assertEqual(phrases.languages_named("J'ai un problème de chauffe-eau"), set())
        self.assertEqual(phrases.languages_named(None), set())

    def test_the_correction_names_only_the_calls_language(self):
        text = phrases.language_drift_update("fr")
        self.assertIn("LANGUAGE CORRECTION", text)
        self.assertIn("Speak Canadian French", text)
        self.assertNotIn("English", text)

    def test_the_directive_says_a_misrecognised_sentence_is_not_a_switch(self):
        for language in ("fr", "en"):
            text = phrases.language_directive(language)
            self.assertIn("without asking, ask them once", text)
            self.assertIn("after a tool result", text)

    def test_short_caller_speech_is_read_on_two_telltale_words(self):
        self.assertEqual(phrases.speech_language("oui je veux"), "fr")
        self.assertEqual(phrases.speech_language("Est-ce que vous parlez français?"), "fr")
        self.assertEqual(phrases.speech_language("can you speak French"), "en")
        self.assertEqual(phrases.speech_language("yes it is"), "en")
        for text in ("Tremblay", "1230 Saint-Denis", "OK", "", None):
            self.assertIsNone(phrases.speech_language(text), text)
        # The agent's own replies still need three.
        self.assertIsNone(phrases.reply_language("oui je"))

    def test_a_french_greeting_on_an_english_sentence_is_still_english(self):
        self.assertEqual(phrases.reply_language("Bonjour, how are you today?"), "en")
