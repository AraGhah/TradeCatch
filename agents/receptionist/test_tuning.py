import unittest

from routing import call_id_from_room, caller_number
from delivery import BACKEND_INSTRUCTIONS
from tuning import (
    DEFAULT_HANG_UP_TAIL,
    PHONE_LINE_INTERRUPTION,
    cascade_turn_handling,
    hang_up_tail_seconds,
    DEFAULT_MODEL,
    DEFAULT_VOICE,
    DEFAULT_VOICE_FEMALE,
    DEFAULT_VOICE_MALE,
    delegation_options,
    persona_voice_settings,
    turn_handling_from_env,
    voice_settings,
)


class PhoneLineTests(unittest.TestCase):
    def test_the_cascade_waits_for_two_real_words_before_yielding(self):
        options = cascade_turn_handling({})
        self.assertEqual(options["interruption"]["min_words"], 2)
        self.assertGreaterEqual(options["interruption"]["min_duration"], 0.5)
        self.assertTrue(options["interruption"]["resume_false_interruption"])
        self.assertEqual(options["interruption"], PHONE_LINE_INTERRUPTION)
        self.assertEqual(cascade_turn_handling(None), options)

    def test_operator_settings_win_and_the_rest_is_kept(self):
        env = {"AGENT_INTERRUPTION_MIN_WORDS": "0", "AGENT_MIN_ENDPOINTING_DELAY": "0.4"}
        options = cascade_turn_handling(turn_handling_from_env(env))
        self.assertEqual(options["interruption"]["min_words"], 0)
        self.assertEqual(options["interruption"]["min_duration"], 0.6)
        self.assertEqual(options["endpointing"], {"min_delay": 0.4})

    def test_interruptions_switched_off_stay_off(self):
        options = cascade_turn_handling(turn_handling_from_env({"AGENT_INTERRUPTIONS": "false"}))
        self.assertEqual(options["interruption"], {"enabled": False})

    def test_the_input_is_not_modified(self):
        given = {"interruption": {"min_duration": 0.3}}
        cascade_turn_handling(given)
        self.assertEqual(given, {"interruption": {"min_duration": 0.3}})

    def test_the_line_stays_open_briefly_after_the_goodbye(self):
        self.assertEqual(hang_up_tail_seconds({}), DEFAULT_HANG_UP_TAIL)
        self.assertGreater(DEFAULT_HANG_UP_TAIL, 0.5)
        self.assertEqual(hang_up_tail_seconds({"AGENT_HANG_UP_TAIL_SECONDS": "0"}), 0.0)
        self.assertEqual(hang_up_tail_seconds({"AGENT_HANG_UP_TAIL_SECONDS": "30"}), 3.0)
        self.assertEqual(hang_up_tail_seconds({"AGENT_HANG_UP_TAIL_SECONDS": "soon"}), DEFAULT_HANG_UP_TAIL)


class TurnHandlingTests(unittest.TestCase):
    def test_nothing_set_changes_nothing(self):
        self.assertEqual(turn_handling_from_env({}), {})

    def test_reads_every_setting(self):
        options = turn_handling_from_env(
            {
                "AGENT_ENDPOINTING_MODE": "Dynamic",
                "AGENT_MIN_ENDPOINTING_DELAY": "0.4",
                "AGENT_MAX_ENDPOINTING_DELAY": "2.5",
                "AGENT_INTERRUPTIONS": "true",
                "AGENT_INTERRUPTION_MIN_DURATION": "0.6",
                "AGENT_INTERRUPTION_MIN_WORDS": "2",
                "AGENT_PREEMPTIVE_GENERATION": "off",
            }
        )
        self.assertEqual(
            options,
            {
                "endpointing": {"mode": "dynamic", "min_delay": 0.4, "max_delay": 2.5},
                "interruption": {"enabled": True, "min_duration": 0.6, "min_words": 2},
                "preemptive_generation": {"enabled": False},
            },
        )

    def test_values_are_clamped_so_a_typo_cannot_break_the_line(self):
        options = turn_handling_from_env(
            {
                "AGENT_MIN_ENDPOINTING_DELAY": "30",
                "AGENT_INTERRUPTION_MIN_DURATION": "0",
                "AGENT_INTERRUPTION_MIN_WORDS": "99",
            }
        )
        self.assertEqual(options["endpointing"]["min_delay"], 3.0)
        self.assertEqual(options["interruption"]["min_duration"], 0.1)
        self.assertEqual(options["interruption"]["min_words"], 5)

    def test_max_delay_is_never_below_min_delay(self):
        options = turn_handling_from_env(
            {"AGENT_MIN_ENDPOINTING_DELAY": "1.5", "AGENT_MAX_ENDPOINTING_DELAY": "0.5"}
        )
        self.assertEqual(options["endpointing"], {"min_delay": 1.5, "max_delay": 1.5})

    def test_garbage_is_ignored(self):
        options = turn_handling_from_env(
            {
                "AGENT_ENDPOINTING_MODE": "turbo",
                "AGENT_MIN_ENDPOINTING_DELAY": "soon",
                "AGENT_INTERRUPTIONS": "maybe",
            }
        )
        self.assertEqual(options, {})


class DelegationOptionsTests(unittest.TestCase):
    QUICK = {
        "responses_options": {
            "reasoning": {"effort": "low"},
            "text": {"verbosity": "low"},
            "instructions": BACKEND_INSTRUCTIONS,
        }
    }

    def test_the_backend_instructions_can_be_switched_off(self):
        options = delegation_options({"AGENT_DELEGATION_INSTRUCTIONS": "off"})
        self.assertNotIn("instructions", options["responses_options"])

    def test_nothing_set_asks_the_backend_for_quick_answers(self):
        self.assertEqual(delegation_options({}), self.QUICK)

    def test_reads_effort_and_verbosity(self):
        env = {"AGENT_DELEGATION_REASONING": " MINIMAL ", "AGENT_DELEGATION_VERBOSITY": "Medium"}
        self.assertEqual(
            delegation_options(env),
            {
                "responses_options": {
                    "reasoning": {"effort": "minimal"},
                    "text": {"verbosity": "medium"},
                    "instructions": BACKEND_INSTRUCTIONS,
                }
            },
        )

    def test_unknown_values_fall_back_to_the_quick_defaults_so_tools_keep_working(self):
        env = {"AGENT_DELEGATION_REASONING": "turbo", "AGENT_DELEGATION_VERBOSITY": "none"}
        self.assertEqual(delegation_options(env), self.QUICK)

    def test_default_gives_one_setting_back_to_the_service(self):
        self.assertEqual(
            delegation_options({"AGENT_DELEGATION_REASONING": "default"}),
            {"responses_options": {"text": {"verbosity": "low"}, "instructions": BACKEND_INSTRUCTIONS}},
        )
        self.assertEqual(
            delegation_options({"AGENT_DELEGATION_VERBOSITY": " Default "}),
            {"responses_options": {"reasoning": {"effort": "low"}, "instructions": BACKEND_INSTRUCTIONS}},
        )

    def test_default_for_both_sends_nothing(self):
        env = {
            "AGENT_DELEGATION_REASONING": "default",
            "AGENT_DELEGATION_VERBOSITY": "default",
            "AGENT_DELEGATION_INSTRUCTIONS": "off",
        }
        self.assertEqual(delegation_options(env), {})


class VoiceSettingsTests(unittest.TestCase):
    def test_defaults(self):
        self.assertEqual(voice_settings({}), (DEFAULT_MODEL, DEFAULT_VOICE))

    def test_overrides(self):
        env = {"AGENT_REALTIME_MODEL": " openai/other ", "AGENT_VOICE": "cedar"}
        self.assertEqual(voice_settings(env), ("openai/other", "cedar"))


class PersonaVoiceTests(unittest.TestCase):
    def test_a_female_name_never_gets_the_global_male_voice(self):
        # The reported bug: AGENT_VOICE is one voice for the whole deployment.
        env = {"AGENT_VOICE": "cedar"}
        self.assertEqual(persona_voice_settings(env, "Sophie"), (DEFAULT_MODEL, DEFAULT_VOICE_FEMALE))

    def test_a_male_name_gets_the_male_voice(self):
        self.assertEqual(persona_voice_settings({}, "Marc"), (DEFAULT_MODEL, DEFAULT_VOICE_MALE))

    def test_the_operator_picks_each_voice(self):
        env = {"AGENT_VOICE_FEMALE": " vesper ", "AGENT_VOICE_MALE": "stone"}
        self.assertEqual(persona_voice_settings(env, "Sophie")[1], "vesper")
        self.assertEqual(persona_voice_settings(env, "Marc")[1], "stone")

    def test_an_unknown_or_unisex_name_keeps_the_global_voice(self):
        self.assertEqual(persona_voice_settings({}, "Alex"), voice_settings({}))
        self.assertEqual(persona_voice_settings({"AGENT_VOICE": "stone"}, "Alex")[1], "stone")
        self.assertEqual(persona_voice_settings({"AGENT_VOICE": "stone"}, None)[1], "stone")

    def test_the_model_override_is_kept(self):
        env = {"AGENT_REALTIME_MODEL": "openai/other"}
        self.assertEqual(persona_voice_settings(env, "Sophie")[0], "openai/other")

    def test_matching_can_be_turned_off(self):
        env = {"AGENT_VOICE": "cedar", "AGENT_VOICE_MATCH_NAME": "off"}
        self.assertEqual(persona_voice_settings(env, "Sophie"), (DEFAULT_MODEL, "cedar"))

    def test_the_default_voices_differ(self):
        self.assertNotEqual(DEFAULT_VOICE_FEMALE, DEFAULT_VOICE_MALE)
        self.assertEqual(DEFAULT_VOICE, DEFAULT_VOICE_FEMALE)


class CallerNumberTests(unittest.TestCase):
    def test_reads_the_sip_caller_id(self):
        self.assertEqual(caller_number({"sip.phoneNumber": "+15145550142"}), "+15145550142")
        self.assertEqual(caller_number({"sip.phoneNumber": "5145550142"}), "+15145550142")
        self.assertEqual(caller_number({"sip.phoneNumber": "15145550142"}), "+15145550142")

    def test_withheld_or_missing_caller_ids_are_none(self):
        for attrs in ({}, {"sip.phoneNumber": ""}, {"sip.phoneNumber": "anonymous"}, {"sip.phoneNumber": "123"}):
            self.assertIsNone(caller_number(attrs), attrs)


class CallIdTests(unittest.TestCase):
    def test_sip_room_names_are_made_safe(self):
        call_id = call_id_from_room("call-_+15145550142_Xy12AbCd", "AJ_job")
        self.assertEqual(call_id, "call-_15145550142_Xy12AbCd")

    def test_same_room_gives_the_same_id_so_retries_cannot_double_record(self):
        self.assertEqual(
            call_id_from_room("call-_+1514_abc", "AJ_1"), call_id_from_room("call-_+1514_abc", "AJ_2")
        )

    def test_a_useless_room_name_falls_back_to_the_job_id(self):
        self.assertEqual(call_id_from_room("+++", "AJ_abc123"), "AJ_abc123")
        self.assertEqual(call_id_from_room("", ""), "call-unknown")

    def test_ids_are_bounded(self):
        self.assertEqual(len(call_id_from_room("a" * 500, "x")), 128)


if __name__ == "__main__":
    unittest.main()
