# Voice quality standards

Goal: sounds like an experienced receptionist on the phone, and says it is a virtual
receptionist when asked.

## What to listen for

| Area | Good | Bad |
|---|---|---|
| Articulation | every word clear on a phone line | swallowed endings, blurred names |
| Rhythm | linked sentences, short natural pauses | word-by-word, even pace, long gaps |
| Intonation | follows the meaning; questions rise | flat, or the same melody on every sentence |
| Sentence ends | finished and settled | clipped, or trailing upward |
| Tone | calm, competent, reassuring | salesy, over-polite, cheerful about a leak |
| Identity | same voice, accent and energy all call | the accent or energy changes mid-call |
| Wording | short spoken sentences | read-aloud lists, form fields, stock phrases |

No artificial "euh", no added fillers, no scripted breathing: hesitation added on purpose
sounds worse than none.

## Which layer controls the sound

| Symptom | Where to change it |
|---|---|
| Timbre, accent, realism | the voice itself: `AGENT_VOICE`, `AGENT_VOICE_FEMALE`/`MALE` (gpt-live), or an ElevenLabs voice (`AGENT_STANDARD_VOICE=elevenlabs`) |
| Expressiveness, steadiness, speed (ElevenLabs only) | `AGENT_ELEVENLABS_STABILITY`, `_SIMILARITY`, `_STYLE`, `_SPEED`, `_MODEL` |
| Pace and wording (gpt-live) | instructions: `delivery.DELIVERY_POLICY`, the business's speaking speed |
| Clipped last words | `AGENT_HANG_UP_TAIL_SECONDS` |
| Sentences cut off | interruption settings (ElevenLabs path), line noise |

gpt-live offers no numeric prosody settings. If a better voice is needed than its voices
give, compare the ElevenLabs path on real calls; it also changes latency and turn-taking.

## How to judge

Automated tests cannot hear. Use the listening sheet in
[quality evaluation](../tests/quality-evaluation.md): at least two listeners, one of them a
Quebec French speaker, on recordings of real phone calls, not browser audio.
