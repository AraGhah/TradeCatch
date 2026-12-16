"""Regression: callers heard Sophie's voice and another speaker's voice in one call.

The backup voice (used when the realtime voice dies, or a cloned voice fails mid-call)
was "cartesia/sonic-3" with no voice: LiveKit Inference then speaks with the model's
default voice, whatever the receptionist's name. It now always carries a voice of the
persona's sex, and the call's language.
"""

from __future__ import annotations

import unittest

import agent as A
from voice import CARTESIA_VOICE_FEMALE, CARTESIA_VOICE_MALE, backup_tts


class BackupVoiceChoiceTests(unittest.TestCase):
    def test_sophie_gets_a_female_voice_never_the_default(self):
        self.assertEqual(backup_tts({}, "Sophie"), f"cartesia/sonic-3:{CARTESIA_VOICE_FEMALE}")

    def test_a_male_name_gets_a_male_voice(self):
        self.assertEqual(backup_tts({}, "Marc"), f"cartesia/sonic-3:{CARTESIA_VOICE_MALE}")

    def test_an_unknown_name_gets_the_female_voice_like_the_realtime_default(self):
        self.assertEqual(backup_tts({}, "Alex"), f"cartesia/sonic-3:{CARTESIA_VOICE_FEMALE}")
        self.assertEqual(backup_tts({}, None), f"cartesia/sonic-3:{CARTESIA_VOICE_FEMALE}")

    def test_the_operator_can_choose(self):
        self.assertEqual(
            backup_tts({"AGENT_FALLBACK_VOICE_FEMALE": "abc123-voice"}, "Sophie"),
            "cartesia/sonic-3:abc123-voice",
        )
        chosen = "cartesia/sonic-3:11111111-2222-3333-4444-555555555555"
        self.assertEqual(backup_tts({"AGENT_FALLBACK_TTS": chosen}, "Marc"), chosen)
        self.assertEqual(
            backup_tts({"AGENT_FALLBACK_TTS": "cartesia/sonic-3.6"}, "Sophie"),
            f"cartesia/sonic-3.6:{CARTESIA_VOICE_FEMALE}",
        )

    def test_a_malformed_override_keeps_the_persona_voice(self):
        self.assertEqual(
            backup_tts({"AGENT_FALLBACK_VOICE_FEMALE": "bad id; rm"}, "Sophie"),
            f"cartesia/sonic-3:{CARTESIA_VOICE_FEMALE}",
        )

    def test_name_matching_off_still_never_leaves_the_voice_unset(self):
        self.assertEqual(
            backup_tts({"AGENT_VOICE_MATCH_NAME": "off"}, "Marc"),
            f"cartesia/sonic-3:{CARTESIA_VOICE_FEMALE}",
        )


class BackupVoiceObjectTests(unittest.TestCase):
    def setUp(self):
        self._env = dict(A.os.environ)
        A.os.environ.update(
            {"LIVEKIT_API_KEY": "k", "LIVEKIT_API_SECRET": "s", "LIVEKIT_URL": "wss://example.invalid"}
        )

    def tearDown(self):
        A.os.environ.clear()
        A.os.environ.update(self._env)

    def test_the_stand_in_voice_has_the_voice_and_the_language(self):
        tts = A._backup_voice("Sophie", "fr")
        self.assertEqual(tts._opts.voice, CARTESIA_VOICE_FEMALE)
        self.assertEqual(tts._opts.language, "fr")

    def test_a_language_switch_reaches_the_stand_in_voice_too(self):
        from livekit.agents import tts as lk_tts

        chain = lk_tts.FallbackAdapter([A._backup_voice("Sophie", "fr")])
        self.assertTrue(A.pin_voice_language(chain, "en"))
        self.assertEqual(chain._tts_instances[0]._opts.language, "en")
        self.assertEqual(chain._tts_instances[0]._opts.voice, CARTESIA_VOICE_FEMALE, "same speaker")


if __name__ == "__main__":
    unittest.main()
