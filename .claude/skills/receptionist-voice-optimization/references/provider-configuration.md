# Provider configuration

Verified against livekit-agents 1.8.10. After any upgrade run
`scripts/verify_provider_params.py` and read the current LiveKit docs.

## What is running

Do not trust this file: ask.

```powershell
lk agent status
```

```powershell
lk agent secrets
```

(names only). At the 2026-12-05 audit: speech-to-speech `openai/gpt-live-1`, voice
`marin`, and no ElevenLabs key on the agent.

## gpt-live facts that decide designs

- Instructions cannot change once the session runs; add a system message to the chat
  context for a standing rule.
- The model takes its own turns. Endpointing and interruption options do nothing here.
- `generate_reply(instructions=...)` is queued commentary. During a tool,
  `agent.duplex_session.append_commentary` is what gets spoken before the result.
- The voice model sees no tools. A backend model runs them and gets no voice
  instructions unless `responses_options["instructions"]` is set.
- Every tool result is followed by speech: write results for the ear.
- Supported `responses_options`: model, instructions, tool_choice, parallel_tool_calls,
  reasoning, text, max_output_tokens.
- `RunContext.with_filler` fills a slow tool on the speech-to-text path.

## SDK trap

`Agent` has private attributes of its own (for example `_activity`). A same-named
attribute on `ReceptionistAgent` silently breaks the live session. The verify script and a
test check for this.

## Settings

| Variable | Effect | Path |
|---|---|---|
| `AGENT_VOICE`, `AGENT_VOICE_FEMALE`/`MALE`, `AGENT_VOICE_MATCH_NAME` | voice | gpt-live |
| `AGENT_REALTIME_MODEL` | model | gpt-live |
| `AGENT_DELEGATION_REASONING`, `_VERBOSITY`, `_INSTRUCTIONS` | tool model | gpt-live |
| `AGENT_CHECK_IN_SECONDS` | first silence wait, 8-60 | both |
| `AGENT_PROGRESS_UPDATE_SECONDS` | "still checking", 0 off, 3-30 | both |
| `AGENT_HANG_UP_TAIL_SECONDS` | line kept open after goodbye | both |
| `AGENT_ENDPOINTING_*`, `AGENT_INTERRUPTION_*`, `AGENT_PREEMPTIVE_GENERATION` | turn-taking | ElevenLabs path |
| `AGENT_VAD_*` | voice activity detection | see `vad_settings.py` |
| `AGENT_STANDARD_VOICE`, `ELEVENLABS_API_KEY`, `AGENT_ELEVENLABS_*` | ElevenLabs voice | ElevenLabs path |
| `AGENT_LANGUAGE_DETECTION` | opening language listener | both |
| `AGENT_CONFIG_TIMEOUT_SECONDS`, `AGENT_AVAILABILITY_TIMEOUT_SECONDS`, `AGENT_BOOK_TIMEOUT_SECONDS` | web app calls | both |
| `AGENT_TRANSFER_*`, `LIVEKIT_SIP_*` | human transfer | telephony |

Secrets are set by the owner with `lk agent update-secrets`. Never print them.

## Latency

Log lines: `reply gap <s> (<n> backend runs)` and `reply latency summary`. Large gaps with
no backend run usually mean nothing was generated (turn-taking or a lost reply), not a
slow tool. A slow `agent-config` delays the greeting; that is the web app, not the agent.
