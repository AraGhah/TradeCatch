# Silence

Silence is usually normal. The agent has exactly one check-in per call.

## Decisions (`policy.py`, `agent._on_quiet`)

| Situation | How it is recognised | Behaviour |
|---|---|---|
| Normal pause, thinking | under the first wait | nothing |
| "Hmm", "euh" | `only_filler` | nothing; not treated as an answer owed |
| Asked to wait, talking to someone | `asked_to_wait` | wait `HOLD_SECONDS` (60) |
| Looking something up (code postal, courriel, date) | `lookup_question` on the agent's last question | wait `LOOKUP_SECONDS` (25) |
| Lookup, booking or backend model working | `_operation_pending` | never prompt |
| Slow lookup | `AGENT_PROGRESS_UPDATE_SECONDS` (6) | one "still checking" |
| Caller answered but got no reply | transcript | prompt the reply, not "are you there?" (limited) |
| Long real silence | `check_in_seconds` (at least 15) | one check-in |
| Still silent after it | `AFTER_CHECK_IN_SECONDS` (25) | polite goodbye, hang up |
| Quiet again after an answered check-in | `FINAL_SECONDS` (60) | polite goodbye, no second check-in |
| Caller left | LiveKit participant disconnect | end and report |
| Background noise | speech-to-text words and user state | noise without words does not answer anything |

The voice model is told never to ask on its own (`delivery.WAITING_POLICY`,
`system-prompt.ts`): two sources of check-ins is how callers heard it again and again.

## Settings

`silence.checkInSeconds` comes from the web app (`agent-config.ts`, 15) and is never used
below 15 unless `AGENT_CHECK_IN_SECONDS` (8-60) says so.

## Not covered

Telling "talking to someone else" from "talking to us" without a spoken cue, and detecting
a dead line before the carrier does. gpt-live decides its own turns: the LiveKit
endpointing and interruption settings only shape the ElevenLabs path. Cutting the voice
off faster on barge-in with a local voice-activity detector on the speech-to-speech path
is an untested experiment, not a setting to switch on blind.
