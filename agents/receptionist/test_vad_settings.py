import unittest

from vad_settings import describe, vad_load_options


class VadSettingsTests(unittest.TestCase):
    def test_nothing_set_keeps_livekit_defaults(self):
        self.assertEqual(vad_load_options({}), {})
        self.assertEqual(describe({}), "voice-activity detection: LiveKit Silero defaults")

    def test_operator_values_are_passed_with_silero_keyword_names(self):
        options = vad_load_options(
            {
                "AGENT_VAD_ACTIVATION_THRESHOLD": "0.6",
                "AGENT_VAD_MIN_SPEECH_SECONDS": "0.08",
                "AGENT_VAD_MIN_SILENCE_SECONDS": "0.7",
                "AGENT_VAD_PREFIX_PADDING_SECONDS": "0.45",
            }
        )
        self.assertEqual(
            options,
            {
                "activation_threshold": 0.6,
                "min_speech_duration": 0.08,
                "min_silence_duration": 0.7,
                "prefix_padding_duration": 0.45,
            },
        )

    def test_values_are_clamped_so_a_typo_cannot_make_the_line_deaf_or_jumpy(self):
        options = vad_load_options(
            {"AGENT_VAD_ACTIVATION_THRESHOLD": "1", "AGENT_VAD_MIN_SILENCE_SECONDS": "30"}
        )
        self.assertEqual(options["activation_threshold"], 0.9)
        self.assertEqual(options["min_silence_duration"], 2.0)
        self.assertEqual(vad_load_options({"AGENT_VAD_ACTIVATION_THRESHOLD": "0"})["activation_threshold"], 0.2)

    def test_garbage_is_ignored_not_guessed(self):
        self.assertEqual(
            vad_load_options({"AGENT_VAD_ACTIVATION_THRESHOLD": "high", "AGENT_VAD_MIN_SPEECH_SECONDS": "nan"}),
            {},
        )

    def test_describe_lists_what_runs(self):
        self.assertEqual(
            describe({"min_silence_duration": 0.7, "activation_threshold": 0.6}),
            "voice-activity detection: activation_threshold=0.6, min_silence_duration=0.7",
        )


if __name__ == "__main__":
    unittest.main()
