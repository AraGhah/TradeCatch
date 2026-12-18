import unittest

from language import (
    CallLanguage,
    Heard,
    base_language,
    detection_enabled,
)
from policy import SilencePolicy


def clear(language, words=6, confidence=0.9):
    return Heard(language, words, confidence)


def short(language, words=1, confidence=0.9):
    return Heard(language, words, confidence)


def call(**kwargs):
    return CallLanguage(["fr", "en"], "fr", **kwargs)


class DecisionTests(unittest.TestCase):
    def test_a_call_starts_undecided_in_the_start_language(self):
        lang = call()
        self.assertEqual(lang.language, "fr")
        self.assertFalse(lang.decided)
        self.assertTrue(lang.detecting)

    def test_the_first_clear_sentence_decides_english(self):
        lang = call()
        verdict = lang.observe(clear("en"))
        self.assertEqual((verdict.action, verdict.language, verdict.reason), ("set", "en", "clear_speech"))
        self.assertEqual(lang.language, "en")
        self.assertTrue(lang.decided)

    def test_the_first_clear_sentence_decides_french_including_quebec_codes(self):
        for code in ("fr", "fr-CA", "FR_ca"):
            lang = call()
            verdict = lang.observe(clear(code))
            self.assertEqual((verdict.action, verdict.language), ("set", "fr"), code)

    def test_one_short_word_decides_nothing(self):
        lang = call()
        self.assertIsNone(lang.observe(short("en")))
        self.assertFalse(lang.decided)

    def test_short_english_never_moves_a_call_out_of_french(self):
        # "Hi", "hello?", "yeah ok": the call stays in French, still provisional, and the
        # voice model (told to follow the caller) answers what it hears.
        lang = call()
        for words in (1, 2, 1, 2):
            self.assertIsNone(lang.observe(short("en", words=words)))
        self.assertEqual(lang.language, "fr")
        self.assertFalse(lang.decided)

    def test_short_mixed_utterances_ask_nothing(self):
        # No more "Français ou anglais?": the call is in French until the caller is clear.
        lang = call()
        self.assertIsNone(lang.observe(short("en")))
        self.assertIsNone(lang.observe(short("fr")))
        self.assertFalse(lang.asked)
        self.assertEqual(lang.language, "fr")

    def test_a_three_word_english_tag_alone_does_not_leave_french(self):
        # 2026-12-16: "en (3 words, confidence 0.83)" decided a call in English.
        lang = call()
        self.assertIsNone(lang.observe(Heard("en", 3, 0.83)))
        self.assertEqual(lang.language, "fr")

    def test_three_english_words_that_read_as_english_do_decide(self):
        lang = call()
        verdict = lang.observe(Heard("en", 3, 0.9, text_language="en"))
        self.assertEqual((verdict.action, verdict.language), ("set", "en"))

    def test_a_short_clear_french_sentence_confirms_french(self):
        lang = call()
        verdict = lang.observe(Heard("fr", 3, 0.9))
        self.assertEqual((verdict.action, verdict.language), ("set", "fr"))
        self.assertTrue(lang.decided)

    def test_french_words_win_over_an_english_tag(self):
        # The recogniser wrote French words but tagged the utterance English.
        lang = call()
        verdict = lang.observe(Heard("en", 6, 0.95, text_language="fr"))
        self.assertEqual((verdict.action, verdict.language), ("set", "fr"))

    def test_a_low_confidence_sentence_is_not_clear(self):
        lang = call()
        self.assertIsNone(lang.observe(clear("en", confidence=0.3)))
        self.assertFalse(lang.decided)

    def test_a_recogniser_without_confidence_still_counts_long_enough_speech(self):
        lang = call()
        self.assertEqual(lang.observe(Heard("en", 5, None)).action, "set")

    def test_a_language_the_line_does_not_offer_does_not_decide(self):
        lang = call()
        self.assertIsNone(lang.observe(clear("es")))
        self.assertIsNone(lang.observe(clear("es")))
        self.assertEqual(lang.language, "fr")
        self.assertFalse(lang.decided)

    def test_an_unknown_label_counts_as_unclear(self):
        lang = call()
        self.assertIsNone(lang.observe(Heard(None, 6, 0.9)))
        self.assertIsNone(lang.observe(Heard("", 6, 0.9)))
        self.assertFalse(lang.decided)


class AnswerTests(unittest.TestCase):
    def asked(self):
        # The voice model asked "Français ou anglais?" itself.
        lang = call()
        lang.note_asked()
        return lang

    def test_a_one_word_answer_decides_after_the_question(self):
        lang = self.asked()
        verdict = lang.observe(short("en"))
        self.assertEqual((verdict.action, verdict.language, verdict.reason), ("set", "en", "answered_question"))

    def test_a_french_answer_decides_french(self):
        verdict = self.asked().observe(short("fr-CA"))
        self.assertEqual((verdict.action, verdict.language), ("set", "fr"))

    def test_two_unusable_answers_fall_back_to_the_start_language(self):
        lang = self.asked()
        self.assertIsNone(lang.observe(clear("es")))
        verdict = lang.observe(Heard(None, 2, 0.5))
        self.assertEqual((verdict.action, verdict.language, verdict.reason), ("fallback", "fr", "no_answer"))
        self.assertTrue(lang.decided)
        self.assertEqual(lang.language, "fr")

    def test_a_question_the_model_asked_itself_makes_the_next_words_the_answer(self):
        lang = call()
        lang.note_asked()
        verdict = lang.observe(short("en"))
        self.assertEqual((verdict.action, verdict.reason), ("set", "answered_question"))

    def test_note_asked_does_nothing_once_decided(self):
        lang = call()
        lang.observe(clear("en"))
        lang.note_asked()
        self.assertFalse(lang.asked)


class HysteresisTests(unittest.TestCase):
    def decided(self, language="fr"):
        lang = call()
        lang.observe(clear(language))
        return lang

    def test_the_same_language_changes_nothing(self):
        lang = self.decided("fr")
        self.assertIsNone(lang.observe(clear("fr")))
        self.assertEqual(lang.language, "fr")

    def test_one_clear_sentence_in_the_other_language_does_not_switch(self):
        lang = self.decided("fr")
        self.assertIsNone(lang.observe(clear("en", words=5)))
        self.assertEqual(lang.language, "fr")

    def test_two_clear_sentences_in_a_row_switch(self):
        lang = self.decided("fr")
        self.assertIsNone(lang.observe(clear("en", words=5)))
        verdict = lang.observe(clear("en", words=5))
        self.assertEqual((verdict.action, verdict.language, verdict.reason), ("switch", "en", "sustained_speech"))
        self.assertEqual(lang.language, "en")

    def test_a_sentence_in_the_current_language_resets_the_streak(self):
        lang = self.decided("fr")
        lang.observe(clear("en", words=5))
        self.assertIsNone(lang.observe(clear("fr", words=5)))
        self.assertIsNone(lang.observe(clear("en", words=5)))
        self.assertEqual(lang.language, "fr")

    def test_borrowed_words_and_short_replies_never_switch(self):
        lang = self.decided("fr")
        for _ in range(10):
            self.assertIsNone(lang.observe(short("en", words=1)))
            self.assertIsNone(lang.observe(short("en", words=2)))
        self.assertEqual(lang.language, "fr")

    def test_short_replies_do_not_break_a_streak_either(self):
        lang = self.decided("fr")
        lang.observe(clear("en", words=5))
        self.assertIsNone(lang.observe(short("fr", words=1)))
        self.assertEqual(lang.observe(clear("en", words=5)).action, "switch")

    def test_one_sentence_never_switches_on_its_own_however_long_and_confident(self):
        # A French sentence mislabelled as English on a phone line must not flip
        # the call: the caller would then be answered in English for two turns.
        lang = self.decided("fr")
        self.assertIsNone(lang.observe(Heard("en", 25, 0.99)))
        self.assertEqual(lang.language, "fr")
        self.assertIsNone(lang.observe(clear("fr")))
        self.assertIsNone(lang.observe(Heard("en", 25, 0.99)))
        self.assertEqual(lang.language, "fr")

    def test_unsure_sentences_do_not_count_towards_a_switch(self):
        lang = self.decided("fr")
        for _ in range(4):
            self.assertIsNone(lang.observe(Heard("en", 12, 0.7)))
        self.assertEqual(lang.language, "fr")

    def test_three_word_sentences_do_not_count_towards_a_switch(self):
        lang = self.decided("fr")
        for _ in range(4):
            self.assertIsNone(lang.observe(Heard("en", 3, 0.95)))
        self.assertEqual(lang.language, "fr")

    def test_thin_sentences_neither_count_nor_break_a_streak(self):
        lang = self.decided("fr")
        lang.observe(clear("en", words=5))
        self.assertIsNone(lang.observe(Heard("en", 3, 0.95)))
        self.assertEqual(lang.observe(clear("en", words=5)).action, "switch")

    def test_a_caller_who_really_changes_language_is_followed_on_the_second_sentence(self):
        lang = self.decided("fr")
        self.assertIsNone(lang.observe(Heard("en", 9, 0.92)))
        verdict = lang.observe(Heard("en", 7, 0.9))
        self.assertEqual((verdict.action, verdict.language), ("switch", "en"))

    def test_an_unoffered_language_never_switches_a_decided_call(self):
        lang = self.decided("fr")
        for _ in range(5):
            self.assertIsNone(lang.observe(clear("es", words=12)))
        self.assertEqual(lang.language, "fr")

    def test_one_sentence_whose_words_and_tag_agree_switches_at_once(self):
        lang = self.decided("fr")
        verdict = lang.observe(Heard("en", 6, 0.9, text_language="en"))
        self.assertEqual((verdict.action, verdict.language), ("switch", "en"))

    def test_a_short_plainly_french_sentence_brings_an_english_call_back(self):
        # 2026-12-16: the call was in English; the caller said three French words,
        # recognised at 0.99, and they did not count. Words and tag agreeing now do.
        lang = self.decided("en")
        verdict = lang.observe(Heard("fr", 3, 0.99, text_language="fr"))
        self.assertEqual((verdict.action, verdict.language), ("switch", "fr"))

    def test_words_against_the_tag_count_once_never_alone(self):
        lang = self.decided("fr")
        self.assertIsNone(lang.observe(Heard("fr", 6, 0.9, text_language="en")))
        self.assertEqual(lang.leaning, "en")
        self.assertEqual(lang.observe(Heard("fr", 6, 0.9, text_language="en")).action, "switch")

    def test_french_words_tagged_english_never_move_a_french_call(self):
        lang = self.decided("fr")
        for _ in range(4):
            self.assertIsNone(lang.observe(Heard("en", 12, 0.99, text_language="fr")))
        self.assertEqual(lang.language, "fr")

    def test_a_correction_is_final_until_the_caller_asks(self):
        lang = self.decided("fr")
        lang.observe(clear("en"))
        self.assertEqual(lang.observe(clear("en")).language, "en")
        self.assertTrue(lang.settled)
        for _ in range(5):
            self.assertIsNone(lang.observe(Heard("fr", 12, 0.99, text_language="fr")))
        self.assertEqual(lang.language, "en")
        self.assertTrue(lang.switch("fr"))


class SettledLanguageTests(unittest.TestCase):
    """2026-12-17: "switches to English, then reverts to French by itself"."""

    def settled(self, language):
        lang = call()
        lang.observe(clear(language))
        lang.observe(clear(language))
        self.assertTrue(lang.settled)
        return lang

    def test_nothing_the_caller_merely_says_moves_a_settled_call(self):
        for mine, other in (("en", "fr"), ("fr", "en")):
            lang = self.settled(mine)
            for _ in range(6):
                self.assertIsNone(lang.observe(Heard(other, 14, 0.99, text_language=other)), mine)
            self.assertFalse(lang.follow(other), "the model's own drift does not move it either")
            self.assertEqual(lang.language, mine)

    def test_asking_still_changes_it_at_once_both_ways_any_number_of_times(self):
        lang = self.settled("fr")
        for wanted in ("en", "fr", "en"):
            self.assertTrue(lang.switch(wanted))
            self.assertEqual(lang.language, wanted)
            self.assertTrue(lang.settled)


class ExplicitRequestTests(unittest.TestCase):
    def test_a_request_switches_at_once_and_decides_the_call(self):
        lang = call()
        self.assertTrue(lang.switch("en"))
        self.assertEqual(lang.language, "en")
        self.assertTrue(lang.decided)

    def test_asking_for_the_current_language_changes_nothing_but_decides(self):
        lang = call()
        self.assertFalse(lang.switch("fr"))
        self.assertTrue(lang.decided)

    def test_a_language_the_line_does_not_offer_is_refused(self):
        lang = call()
        self.assertFalse(lang.switch("es"))
        self.assertFalse(lang.decided)

    def test_sentences_never_overrule_a_request(self):
        lang = call()
        lang.switch("en")
        for _ in range(6):
            self.assertIsNone(lang.observe(clear("fr")))
        self.assertEqual(lang.language, "en")

    def test_a_long_confident_sentence_does_not_overrule_a_request(self):
        lang = call()
        lang.switch("en")
        self.assertIsNone(lang.observe(Heard("fr", 15, 0.99)))

    def test_even_plainly_french_sentences_do_not_overrule_a_request(self):
        lang = call()
        lang.switch("en")
        for _ in range(4):
            self.assertIsNone(lang.observe(Heard("fr", 8, 0.99, text_language="fr")))
        self.assertEqual(lang.language, "en")

    def test_following_the_caller_is_not_a_request(self):
        lang = call()
        self.assertTrue(lang.follow("en"))
        self.assertTrue(lang.decided)
        # A caller who then plainly speaks French again is followed on one sentence.
        self.assertEqual(lang.observe(Heard("fr", 6, 0.9, text_language="fr")).action, "switch")

    def test_a_request_settles_a_pending_question(self):
        lang = call()
        lang.observe(clear("es"))
        lang.observe(clear("es"))
        lang.switch("fr")
        self.assertIsNone(lang.observe(clear("fr")))


class FailureTests(unittest.TestCase):
    def test_a_failed_detector_keeps_the_language_and_stops_deciding(self):
        lang = call()
        lang.observe(clear("en"))
        verdict = lang.fail()
        self.assertEqual((verdict.action, verdict.language, verdict.reason), ("fallback", "en", "detector_unavailable"))
        self.assertFalse(lang.detecting)
        self.assertIsNone(lang.observe(clear("fr")))
        self.assertIsNone(lang.observe(clear("fr")))
        self.assertEqual(lang.language, "en")

    def test_failing_before_a_decision_keeps_the_start_language(self):
        lang = call()
        verdict = lang.fail()
        self.assertEqual(verdict.reason, "detector_unavailable_undecided")
        self.assertEqual(lang.language, "fr")

    def test_it_only_fails_once(self):
        lang = call()
        self.assertIsNotNone(lang.fail())
        self.assertIsNone(lang.fail())

    def test_an_explicit_request_still_works_after_a_failure(self):
        lang = call()
        lang.fail()
        self.assertTrue(lang.switch("en"))
        self.assertEqual(lang.language, "en")


class ConfigurationTests(unittest.TestCase):
    def test_a_single_language_line_has_nothing_to_decide(self):
        lang = CallLanguage(["en"], "en")
        self.assertTrue(lang.decided)
        self.assertFalse(lang.detecting)
        self.assertIsNone(lang.observe(clear("fr")))
        self.assertEqual(lang.language, "en")
        self.assertIsNone(lang.fail())

    def test_a_start_language_that_is_not_enabled_falls_back_to_an_enabled_one(self):
        self.assertEqual(CallLanguage(["en"], "fr").language, "en")

    def test_detection_can_be_turned_off(self):
        lang = call(detect=False)
        self.assertFalse(lang.detecting)
        self.assertIsNone(lang.observe(clear("en")))
        self.assertEqual(lang.language, "fr")
        self.assertTrue(lang.switch("en"))

    def test_the_kill_switch_reads_the_environment(self):
        self.assertTrue(detection_enabled({}))
        self.assertTrue(detection_enabled({"AGENT_LANGUAGE_DETECTION": "on"}))
        for off in ("off", "OFF", "0", "false", "no"):
            self.assertFalse(detection_enabled({"AGENT_LANGUAGE_DETECTION": off}), off)

    def test_language_codes_are_reduced_to_the_language(self):
        self.assertEqual(base_language("fr-CA"), "fr")
        self.assertEqual(base_language("EN_us"), "en")
        self.assertIsNone(base_language(None))
        self.assertIsNone(base_language(""))


class SilencePolicyTests(unittest.TestCase):
    def test_checks_in_once_then_says_goodbye(self):
        policy = SilencePolicy(max_check_ins=1)
        self.assertEqual(policy.on_quiet(), "check_in")
        self.assertEqual(policy.on_quiet(), "goodbye")

    def test_one_check_in_per_call_even_after_the_caller_answers(self):
        policy = SilencePolicy(max_check_ins=1)
        self.assertEqual(policy.on_quiet(), "check_in")
        policy.on_activity()
        self.assertEqual(policy.on_quiet(), "goodbye")

    def test_zero_check_ins_ends_on_the_first_silence(self):
        self.assertEqual(SilencePolicy(max_check_ins=0).on_quiet(), "goodbye")

    def test_goodbye_is_final(self):
        policy = SilencePolicy(max_check_ins=1)
        policy.on_quiet()
        policy.on_quiet()
        self.assertEqual(policy.on_quiet(), "goodbye")


if __name__ == "__main__":
    unittest.main()
