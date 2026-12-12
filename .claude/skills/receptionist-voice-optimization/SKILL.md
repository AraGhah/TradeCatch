---
name: receptionist-voice-optimization
description: Improve, debug and test the TradeCatch phone receptionist (LiveKit agent, Quebec French and North American English). Use for anything about how it sounds or behaves on a call - voice quality, pronunciation, silence and "are you still there?", repetitions, talking over calendar lookups, interruptions, latency, or appointments that are not booked - and whenever its voice, prompts, settings or integrations change.
---

# TradeCatch receptionist: voice, behaviour and booking

Work as a conversational AI, voice and telephony engineer. Find the layer that causes a
problem (voice model, backend model, speech-to-text, agent logic, telephony, TradeCatch
server, database) before changing anything. The prompt is only one of those layers.

## Ground truth (check it again, it moves)

| Part | Where |
|---|---|
| Phone path | Twilio SIP trunk -> LiveKit Cloud -> Python agent `agents/receptionist/` |
| Standard voice | speech-to-speech `openai/gpt-live-1` with a separate backend model that runs the tools |
| Backup voice / cloned voice | speech-to-text -> LLM -> ElevenLabs (needs `ELEVENLABS_API_KEY` on the agent) |
| Business rules, calendar, booking | TradeCatch web app, `src/product/receptionist/`, `src/product/scheduling/` |
| Bland AI | removed from the repository; it is not in the call path |

The agent and the web app deploy separately: `lk agent deploy` (from `agents/receptionist`)
and the web release. A change to the repository reaches no caller until both are out.

## Rules that always apply

1. Do not deploy, commit, push or change secrets unless the user asks.
2. `.env.local` is production. Read production data only with the user's permission.
3. Do not run `live_eval/`, speech benchmarks or the audio debugger without asking: they
   spend LiveKit Inference credits on the production project and can leave real calls
   without a voice.
4. Keep security, business rules and each business's settings: transfers only to its own
   lines, 911 advice for danger, no invented prices or facts, "booked" only when the server
   answers `confirmed`, honest answer when asked if it is an AI.
5. Verify every provider parameter against the installed SDK (`scripts/verify_provider_params.py`)
   and the current docs before using it.
6. A quality score is a target until people have listened to calls. Report what was
   measured, how, and what was not.

## Workflow, every time

1. **Inspect** the current code and configuration ([provider configuration](references/provider-configuration.md)).
   Find out which version is actually deployed.
2. **Collect evidence**: agent logs of a real call (`lk agent logs`, it only shows from the
   moment you start it), the call's transcript in the dashboard, a recording if there is one.
   - `python scripts/analyze_call_log.py call.log`
   - `python scripts/check_transcript.py transcript.txt`
3. **Name the symptom** against [voice quality](references/voice-quality-standards.md),
   [conversation rules](references/conversational-rules.md),
   [silence](references/silence-management.md),
   [pronunciation](references/bilingual-pronunciation.md).
4. **Find the root cause** and the layer. For "it does not book", follow
   [booking reliability](references/booking-reliability.md) in order.
5. **Change** the smallest thing that removes the cause: logic before prompt where a rule
   must never fail.
6. **Test**: add a regression test that fails without the fix, then run everything
   ([regression tests](tests/regression-tests.md)).
7. **Compare** with the previous baseline (test counts, log analysis of a comparable call).
8. **List what is still weak or unverified** ([quality evaluation](tests/quality-evaluation.md)).
9. Repeat while a measurable improvement is left.
10. **Record** the change and the numbers in `tests/quality-evaluation.md`.

## Quick commands

From `agents/receptionist`, in a Python environment with `requirements.txt` installed:

```powershell
python -m unittest discover -p "test_*.py"
```

```powershell
python ../../.claude/skills/receptionist-voice-optimization/scripts/verify_provider_params.py
```

From the repository root:

```powershell
npm run test:unit
```

Is phone booking on for a number? Read-only, needs `TRADECATCH_BASE_URL` and
`TRADECATCH_OPS_SECRET` in the environment:

```powershell
python .claude/skills/receptionist-voice-optimization/scripts/check_booking_config.py +15145550100
```

Is the production database behind the code? Read-only:

```powershell
node --env-file=.env.local scripts/schema-targeted.js --check
```

## Files

- `references/` - standards, rules, silence, pronunciation, provider settings, examples, booking
- `scripts/` - log analyzer, transcript checker, SDK parameter check, booking configuration check
- `tests/` - call scenarios, regression map, quality evaluation and history
