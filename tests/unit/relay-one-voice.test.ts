/**
 * Regression: on the relay backup, a call that switched to English could be
 * spoken by Twilio's default voice (another person) when only the French
 * voice was configured. One speaker for the whole call.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  relayVoicesFromEnv,
  renderConversationRelayTwiml,
} from "../../src/product/telephony/conversation-relay";

const FR = "AbCdEfGhIjKlMnOpQrSt";
const EN = "ZyXwVuTsRqPoNmLkJiHg";

describe("relay voices: one speaker for both languages", () => {
  it("a language without its own voice borrows the other's, never Twilio's default", () => {
    assert.deepEqual(relayVoicesFromEnv({ ELEVENLABS_RELAY_VOICE_FR: FR }), {
      fr: `${FR}-v4`,
      en: `${FR}-v4`,
    });
    assert.deepEqual(relayVoicesFromEnv({ ELEVENLABS_RELAY_VOICE_EN: EN }), {
      fr: `${EN}-v4`,
      en: `${EN}-v4`,
    });
  });

  it("one shared multilingual voice wins over the per-language ones", () => {
    assert.deepEqual(
      relayVoicesFromEnv({
        ELEVENLABS_RELAY_VOICE: FR,
        ELEVENLABS_RELAY_VOICE_EN: EN,
      }),
      { fr: `${FR}-v4`, en: `${FR}-v4` },
    );
  });

  it("keeps two configured voices as the owner set them, and nothing when none is set", () => {
    assert.deepEqual(
      relayVoicesFromEnv({ ELEVENLABS_RELAY_VOICE_FR: FR, ELEVENLABS_RELAY_VOICE_EN: EN }),
      { fr: `${FR}-v4`, en: `${EN}-v4` },
    );
    assert.deepEqual(relayVoicesFromEnv({}), { fr: null, en: null });
    assert.deepEqual(relayVoicesFromEnv({ ELEVENLABS_RELAY_VOICE_FR: "bad voice" }), {
      fr: null,
      en: null,
    });
  });

  it("the TwiML gives both languages the same voice", () => {
    const twiml = renderConversationRelayTwiml({
      websocketUrl: "wss://relay.example/ws",
      language: "fr",
      actionUrl: "https://example.test/relay-ended",
      sessionId: "rcs_1",
      voices: relayVoicesFromEnv({ ELEVENLABS_RELAY_VOICE_FR: FR }),
    });
    const voices = [...twiml.matchAll(/<Language [^>]*voice="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(voices.length, 2);
    assert.deepEqual(new Set(voices), new Set([`${FR}-v4`]));
  });
});
