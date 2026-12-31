# TradeCatch receptionist — LiveKit voice agent

Answers calls that arrive from the Twilio SIP trunk, using each business's own
settings from TradeCatch, books appointments against the real calendar, and can
**really transfer** the call.

```
caller → Twilio number → SIP trunk → LiveKit → this agent
                                          │
   GET  /api/receptionist/agent-config?number=<dialed number>   rendered prompt, bilingual opening,
                                                                 silence wording, transfer lines
   POST /api/receptionist/agent/availability                    real open times
   POST /api/receptionist/agent/book                            reserves one (idempotent)
   POST /api/receptionist/agent/appointments                    the caller's own appointments (find, move,
                                                                cancel) and texts to the caller
   POST /api/receptionist/agent/report                          saves the finished call
                              (all with the ops bearer; see "Safety")
```

Companies, prompts, hours, greeting wording and transfer numbers are edited in
TradeCatch (`/app/receptionist`, or `/admin/businesses/<id>`), not in this folder.

## How a call goes

1. **Bilingual opening, no keypad.** Every call opens the same way, in two voices:
   "Bonjour, ici *Lucie* de *Business*." (French) and "How can I help you?" (English). The
   wording comes from the business config (`languageSelect.detection`); this agent only reads
   it out. A single-language line greets in its own language instead, with the full greeting:
   French "Bonjour, ici Lucie de *Business*. Comment puis-je vous aider ?", English "Hello,
   this is Lucie from *Business*. How can I help you?". A greeting the owner wrote is used
   as written. There is no keypad on this path: the keypad menu (`languageSelect.keys`) belongs
   to the older TwiML `<Gather>` receptionist, not to this agent.
2. **Language, from the caller's speech.** A text-only speech-to-text stream
   (`language_listener.py`, Deepgram nova-3 in `multi` mode through LiveKit Inference)
   listens to the caller beside the voice model and reports, per utterance, the language
   it heard, a word count and a confidence. Only those three values are kept: the words are
   counted and dropped, never stored or logged. `language.py` turns them into one decision:
   * the first clear sentence (3+ words, confidence 0.6+) sets the language, in French
     (`fr`, `fr-CA`) or English; one or two short words ("allô", "hello") only count if
     two of them agree;
   * once set, the other language must be spoken in two substantial sentences in a row
     (4+ words, confidence 0.75+; three right after the caller asked for a language out
     loud). One sentence never flips the call, however long: on a phone line the
     recogniser sometimes labels a whole French sentence as English. A borrowed word, a
     name or a short reply never counts;
   * the voice model may call `set_language` only when the caller named that language in
     their last two turns or is already speaking it; otherwise the tool refuses and tells
     it to keep the current language;
   * every reply is checked: an English reply on a French call (or the reverse) adds a
     standing `LANGUAGE CORRECTION` rule at once (at most every 15 s), unless the caller
     just asked for that language, in which case the call switches;
   * if two utterances do not settle it, the agent asks once, in both languages:
     "Français ou anglais? French or English?". The caller's next answer decides, however
     short. If that does not settle it either, the call stays in the line's start language;
   * an explicit request ("in English please", the `set_language` tool) always wins.
   The greeting is never repeated. When the language is set, the voice model gets one
   standing `LANGUAGE UPDATE` rule; nothing extra is spoken. Every decision is logged
   without any words: `language decision: set en [clear_speech] after 1 utterances, 0.84s
   after the caller stopped`.
   *If the listener cannot start or keeps failing*, the call carries on in the language it
   has, the model is told to follow the caller itself and to ask when unsure, and a warning
   is logged. `AGENT_LANGUAGE_DETECTION=off` does the same on purpose.
3. **Conversation.** One question at a time, no re-asking of anything already said.
   Details are written to a per-call record as the caller gives them (`record_details`),
   not at the end, so a dropped call still leaves a usable lead.
4. **Booking.** `check_availability` reads real openings; `book_appointment` can only
   book one of the options just offered. The agent says "booked" **only** when the
   server answers `confirmed`. Any other outcome (taken, calendar down, timeout) is
   described honestly and the request is passed to the team.
5. **Transfers.** Two tools: `transfer_to_human` (optional department) and
   `transfer_emergency`. Both pick one of the business's configured lines; the model
   never supplies a number. Closed office → normal transfers are refused;
   emergencies still go through.
6. **Silence.** One "are you still there?" per call, never one per pause. It comes after at
   least 15 s (25 s after a question the caller may have to look up, 60 s after "one
   moment"), never while a lookup, a booking or gpt-live's backend model is working. A
   later long silence ends the call politely. A lookup that drags gets one "still checking".
   Nothing already confirmed is read back again; after a correction only the changed part
   is. If the voice says something is booked when no booking was made, it is corrected.
   Booking outcomes are logged as `availability: ...`, `booking held: ...` and
   `booking result: ...` (status codes only, none of the caller's words). To find out why a
   call did not book, see `.claude/skills/receptionist-voice-optimization/`.
7. **End.** `report` is sent once (retried on network errors), whether the call ended
   normally, the caller hung up, or the model errored.

If TradeCatch cannot be reached when the call starts, the agent uses a minimal,
bilingual instruction set with **no** transfer and no promises.

## Transfers

The model has two transfer tools, `transfer_to_human(department?)` and
`transfer_emergency()`. Neither takes a phone number. Both run the same internal
`transfer_call`, which never claims a transfer worked because it was *started*.

* **Announcement.** Before ringing, the caller hears one fixed sentence in the call's
  current language (the call's language state), spoken word for word:
  FR "Bien sûr, je vais vous transférer à un membre de notre équipe." / emergency
  "Je comprends, c'est urgent. Je vais vous transférer immédiatement à notre contact
  d'urgence."; EN "Of course. I'll connect you with someone from our team." /
  emergency "I understand this is urgent. I'll connect you with our emergency contact
  now." (`transfer.TRANSFER_ANNOUNCEMENTS`).
* **Destinations.** Only the tenant's own configured lines, and each must pass
  `routing.destination_problem`: never 911 or another N11/emergency code, never a
  premium-rate (900) number, never the business number itself (a loop back into this
  agent), never the caller's own number, and only well-formed E.164.
* **Caller still there.** No transfer starts if the caller's SIP participant has
  already left the room.
* **Accepted vs answered.** `completed: true` means the call left the agent for a
  person's line. Only a screened (`warm`) transfer, where the contractor said yes or
  pressed 1, sets `answerConfirmed: true`. A SIP REFER that LiveKit reports successful
  is logged `TRANSFER REQUEST ACCEPTED ... human answer not confirmed`; a screened yes
  is logged `HUMAN ANSWER CONFIRMED`.
* **Failures.** Anything else is a named failure; the caller stays on the line with
  the agent, who offers a callback (emergency: tells them to call 911 if anyone is in
  danger and takes an urgent callback). The report says `completed: false`, and
  TradeCatch sends the owner the `transfer_failed` alert (and, for an emergency, marks
  the call critical).
* **Danger is not left to the model.** `urgency.py` recognises danger in the caller's own
  words. If the model has not given the 911 advice and called `transfer_emergency` within
  about 6 seconds, code says the fixed 9-1-1 sentence and rings the emergency line. For
  water or no heat, the model's answer stands unless the caller says again that it is not
  stopping. No line or no transfers in the plan: the 911 advice and an urgent callback
  only. New wordings are still missed: add them to `test_danger_phrases.py`.
* **An emergency always gets its own try**, even after two failed ordinary transfers.
* **Logs.** Structured events `transfer_requested`, `transfer_accepted`,
  `transfer_failed`, `transfer_timeout`, `transfer_fallback_started`,
  `transfer_fallback_completed`, `transfer_ended`, `callback_requested`, with an allow-list of fields (call id, reason,
  mechanism, line label, failure kind, SIP code, attempt, `answer_confirmed`). No
  phone numbers, keys or caller speech.
* **Prompt.** The agent appends its own `TRANSFER_POLICY` to the business's
  instructions, so the tool names and rules are right even if the backend prompt is
  older than the agent.

* **A request is never left hanging.** The model is told to call the tool at once. Behind
  it, `transfer_request.py` recognizes a request for a person in the caller's own words
  (French and English); when no transfer has started 1.5 s later the agent makes the model
  call the tool. "Laissez faire" / "never mind" cancels it.
* **Loops.** A transfer leg shows the business's number. If an employee's phone forwards
  it back to the business, the agent recognizes its own number as the caller
  (`routing.own_transfer_leg`), hangs up and the transfer moves on.
* **Callback.** After a failed transfer, or whenever the caller asks, `request_callback`
  keeps when it suits them and why. It is sent with the call report.
* **Record.** The report lists every line rung (`transfer.attempts`: outcome, SIP code,
  seconds). When the two people hang up, a second report adds how long they talked
  (`talkSeconds`, event `transfer_ended`).

### What each business chooses

The owner's dashboard settings arrive with the call's config and can only narrow what the
operator allows below:

| Config field | Meaning |
| --- | --- |
| `transferMode` | `warm` (default): summary, then the person accepts. `cold`: their phone rings straight into the caller's room (`cold_transfer.py`), with hold music, no summary and no screening. A voicemail that answers a cold transfer counts as connected, so it is never reported as `answerConfirmed`. |
| `backupTransferE164s` | Up to three further numbers, rung in order. |
| `transferHours` | `always` or `business_hours`. |
| `transferRingSeconds` | Ring time per number, kept within 10 to 60 s. |
| `transferConfirmSeconds` | Warm only: time to accept after picking up, 15 to 120 s. |

`AGENT_TRANSFER_MODE` picks the mechanism (default `auto`):

| Mode | How it works | Needs |
| --- | --- | --- |
| `warm` | The agent rings the contractor on a **second leg** while the caller stays connected and hears hold music. A short screening call tells the contractor who is waiting (and that it is an emergency). The calls are merged only when the contractor says yes or **presses 1**; then the agent leaves **without hanging up**. Busy, no answer, voicemail, wrong number, a refusal, a hang-up, a provider error or a missed deadline all return the caller to the agent. | A LiveKit **outbound** SIP trunk (`LIVEKIT_SIP_OUTBOUND_TRUNK`) |
| `blind` | SIP REFER hands the caller to the contractor. LiveKit reports the REFER's final status and **that status is what counts** (the old code ignored it). A voicemail greeting still counts as an answer, and there is no screening. | Twilio trunk: **General → Call Transfer (SIP REFER) = "Enabled for all calls"** |
| `auto` | `warm` when a trunk id is configured, otherwise `blind`. | |
| `off` | No transfers; the agent takes a message. | |

If the first line fails and the owner configured another one, the next is tried
(emergency: emergency line, then the general line; a department: its line, then the
general line; then the owner's backup numbers in order, sent as `backupTransferE164s`
(an older backend sends one, `backupTransferE164`).
The general and backup lines ring only when the owner's hours rule lets them). A phone-system failure (bad credentials, geographic
permission, provider outage) stops after the first attempt, because a second number
would fail the same way. A whole attempt is bounded: ring time + confirmation time,
and the total is capped by `AGENT_TRANSFER_BUDGET_SECONDS`. A business that rings longer
than the default gets enough total time for one backup line.

Why a keypress: for the SIP layer a voicemail greeting is an *answered* call
(`wait_until_answered` returns), so the contractor has to do something a recording
cannot. The screening assistant also calls `voicemail_detected` when it hears one.

When the model session itself dies, there is nobody to screen the answer, so the
contractor is dialed straight into the caller's room (`warm`) or handed off with a
checked REFER (`blind`). A voicemail would look like success on that path only.

### Setting up warm transfers

The destination comes from the business profile served by
`/api/receptionist/agent-config`. The agent ignores `CALL_TRANSFER_PHONE_NUMBER`
and `CALL_TRANSFER_BACKUP_PHONE_NUMBER` in the web app's local environment.
Check the effective `transferE164`, `emergencyTransferE164` and backups before
testing. Call from a different number because the agent skips any destination
that matches the caller. A backup must be a separate approved line.

On realtime models that cannot resume a tool call, the caller's session stays
open and muted during screening. The recipient hears a separate voice using
the standard speech recognition, language model and fallback voice settings.
The recipient can say yes or press 1. A carrier pickup alone does not connect
the caller. Look for `transfer_accepted` with `answer_confirmed=True` in the logs.

1. **Twilio** (Elastic SIP Trunking → the trunk → *Termination*): a Termination SIP URI
   (`<name>.pstn.twilio.com`) and a Credential List (or IP ACL) for it. Under *Voice →
   Geographic Permissions* enable **Canada** (and the US if contractors dial there):
   a 403 on every transfer attempt is almost always this.
2. **LiveKit**: create the outbound trunk and note its id.

   ```bash
   # outbound-trunk.json
   # {"trunk": {"name": "TradeCatch transfers", "address": "<name>.pstn.twilio.com", "numbers": ["*"]}}
   lk sip outbound create outbound-trunk.json --auth-user "$TWILIO_TERMINATION_USER" --auth-pass "$TWILIO_TERMINATION_PASS"
   ```

   `numbers: ["*"]` lets each call show the business's own number to the contractor.
   Set `LIVEKIT_SIP_NUMBER` to one fixed caller ID instead if you prefer; either must
   be a Twilio number or a verified caller ID on the same account.
3. **Agent secrets** (never in git):

   ```bash
   lk agent update-secrets --secrets "LIVEKIT_SIP_OUTBOUND_TRUNK=<ST_...>"
   lk agent deploy
   ```

At the start of every call the agent logs a warning if transfers are degraded
(`transfers: ... (mode ...)`), so a missing trunk shows up before a caller needs it.

### Plan rules still apply

The numbers come from the TradeCatch profile. A plan without `AI_CALL_TRANSFER` /
`AI_EMERGENCY_ROUTING` (e.g. Growth) is sent to the agent with **no** transfer numbers,
so the agent never offers one. That is intentional and unchanged: the fix for such a
business is a plan change or an owner decision, not agent configuration.

## Safety

- The model never provides a phone number. `routing.pick_transfer` chooses one of the
  lines configured for that business (validated server-side as Canadian geographic
  numbers).
- Phone numbers (Canadian/US rules) and emails are validated before they are saved;
  a rejected value is reported back to the model so it asks the caller again. Every
  saved field has a length limit, and only whitelisted fields can be written.
- The server re-validates everything (zod, exact dialed-number match, 256 KB limit),
  returns field names but never echoes caller text in errors, and logs no PII.
- Call ids must match `^[A-Za-z0-9_.:-]{6,128}$`; the booking idempotency key is
  `rca:<callId>:<startAt>`, so a retried booking cannot reserve twice.

## Files

| File | Job |
| --- | --- |
| `agent.py` | LiveKit entrypoint, tools, silence and error handling |
| `language.py` | The call's language: decision rules, hysteresis, the "which language?" question (pure) |
| `language_listener.py` | The text-only speech-to-text stream that reports the language of each caller utterance |
| `phrases.py` | Exact greeting / language / silence instructions from config |
| `persona.py` | Who answers: the name (Lucie unless the business set one) and how she presents herself |
| `latency.py` | Reply-gap timing per caller turn, the end-of-call summary, and the log comparison tool |
| `policy.py` | Silence policy (patient waits, one check-in per call, then goodbye) |
| `delivery.py` | Speech and waiting rules, backend-model rules, progress line, booking-claim check |
| `call_record.py` | Per-call record, phone normalisation, report payload |
| `tool_results.py` | What each tool tells the model (never "booked" unless confirmed) |
| `tradecatch_api.py` | HTTP client: timeouts, retries, no PII in logs |
| `tuning.py` | Env-driven voice, endpointing and interruption settings |
| `voice.py` | Validates the per-call voice (`cfg["voice"]`) and the cloned-voice pipeline settings |
| `routing.py` | Choosing the transfer lines (primary + fallback); caller number and call id from SIP |
| `transfer.py` | Transfer settings, failure classification and wording (pure, no LiveKit) |
| `warm_transfer.py` | The screened warm transfer on LiveKit's `WarmTransferTask`, the checked REFER, the direct bridge |

## Configuration

Secrets (never in git): `TRADECATCH_BASE_URL`, `TRADECATCH_OPS_SECRET`.
Everything else is optional tuning — see `.env.example` for the full list with
ranges: `AGENT_VOICE`, `AGENT_REALTIME_MODEL`, `AGENT_ENDPOINTING_MODE`,
`AGENT_MIN_ENDPOINTING_DELAY`, `AGENT_MAX_ENDPOINTING_DELAY`, `AGENT_INTERRUPTIONS`,
`AGENT_INTERRUPTION_MIN_DURATION`, `AGENT_INTERRUPTION_MIN_WORDS`,
`AGENT_PREEMPTIVE_GENERATION`, `AGENT_HANG_UP_TAIL_SECONDS` (default 0.9: the line stays
open that long after the goodbye has left the agent, so its last words reach the phone),
and `AGENT_{CONFIG,AVAILABILITY,BOOK}_TIMEOUT_SECONDS`.

Response time (ElevenLabs-voice calls; target 2 s from the caller's last word, explained in
`turn_patience.py` and `tuning.py`): `AGENT_TURN_PATIENCE=off` restores the fixed 2.5 s wait on
a doubtful end of turn, `AGENT_LLM_REASONING` (default `none`, raised to `low` by itself in an
emergency; `default` sends nothing) and `AGENT_LLM_PRIORITY` (default off; may cost more).
Measure with `live_eval/latency_bench.py`; check conversations with `live_eval/run_live_eval.py`.
ElevenLabs-voice calls default to phone-line interruption settings (two words and 0.6 s of
speech before the voice yields, quick resume after a false interruption); any
`AGENT_INTERRUPTION_*` variable overrides them. The voice streams 24 kHz PCM and is told the
call's language once it is known, so the owner's clone pronounces French as French.
The standard gpt-live voice takes its own turns, so the endpointing, interruption and
preemptive settings only affect ElevenLabs-voice calls (cloned, or `AGENT_STANDARD_VOICE=elevenlabs`).
For gpt-live, `AGENT_DELEGATION_REASONING` and `AGENT_DELEGATION_VERBOSITY` set how hard the
backend model behind every tool call thinks and how much it writes. They default to `low`
(`default` hands one back to the service; `minimal` is the fastest where the model accepts it).
`AGENT_STANDARD_VOICE=elevenlabs` with `AGENT_ELEVENLABS_VOICE_ID` answers every business
that has no cloned voice with that ElevenLabs voice (speech-to-text -> LLM -> ElevenLabs),
and `AGENT_ELEVENLABS_{SPEED,STABILITY,SIMILARITY,STYLE}` tune its delivery. Every call logs
`voice for this call: ...`, which is the way to confirm the voice production loaded.
Language: `AGENT_LANGUAGE_DETECTION=off` is the kill switch, `AGENT_LANGUAGE_STT` the model
(it adds one speech-to-text stream per call to the LiveKit Inference bill).
Transfers: `AGENT_TRANSFER_MODE`, `LIVEKIT_SIP_OUTBOUND_TRUNK`, `LIVEKIT_SIP_NUMBER`,
`AGENT_TRANSFER_{RING,CONSULT,BUDGET}_SECONDS`.
Out-of-range values are ignored (a typo cannot make the line cut callers off).

The speech-to-speech model has no speaking-rate setting, so pacing (calm, slower for
numbers and addresses) is requested in the instructions. Treat it as something to
listen to on real calls, not as a guarantee.

## Lucie: name, voice and manner

The receptionist is **Lucie** unless the business set another `receptionistName` in
TradeCatch (no new setting was added; the existing name field is the override). The name
reaches the call three ways: the greeting wording from TradeCatch, `{ReceptionistName}`
in the business prompt, and `persona.py`, which appends the identity rules to every
call's instructions (so an owner who rewrote the whole prompt still gets them): introduce
herself once, never keep calling herself an AI, but never claim to be a person and answer
truthfully in one sentence if asked. Calm, warm and professional; Québec French, North
American English.

The voice follows the receptionist's first name (`persona.name_gender`), so a receptionist
called Sophie does not answer with a man's voice. A clearly female name uses
`AGENT_VOICE_FEMALE` (`marin` by default), a clearly male one `AGENT_VOICE_MALE` (`cedar`);
any other name (Alex, Camille, a name not in the list) uses `AGENT_VOICE`, then `marin`.
`AGENT_VOICE_MATCH_NAME=off` restores one voice for every call. Which voice
sounds natural in French and English is something to decide by
**listening to a call**: it cannot be judged from the code. Ways to change it, none
needing a code change:

* other realtime voices: `AGENT_VOICE_FEMALE`, `AGENT_VOICE_MALE`, `AGENT_VOICE`
  (`beacon`, `cedar`, `cinder`, `marin`, `stone`, `vesper`);
* ElevenLabs voices: `AGENT_STANDARD_VOICE=elevenlabs` plus
  `AGENT_ELEVENLABS_VOICE_ID` (and optionally `AGENT_ELEVENLABS_VOICE_ID_FEMALE` /
  `_MALE`, picked by name) and the `ELEVENLABS_API_KEY` secret (tune with
  `AGENT_ELEVENLABS_{SPEED,STABILITY,SIMILARITY,STYLE}`). This path is
  speech-to-text → LLM → ElevenLabs, so it adds latency; compare before adopting it.

No voice cloning is involved: a cloned voice is still only used for a business that
uploaded its own (Receptionist Plus), as before.

## Measuring how long callers wait

Every caller turn logs one line, with no caller words in it:

```
reply gap 1.42s (2 backend runs) [end of turn 0.50s, model first token 0.40s, model total 0.90s]
```

`gap` is the time from the caller going quiet to the first sound of the answer, `backend
runs` is how many tool calls ran on the backend model in between (each one is a pause), and the
bracketed stages are whatever LiveKit reported for the turn (a stage the pipeline in use does
not report is left out, never guessed). The end of each call logs
`reply latency summary: N turns, avg …, p50 …, p95 …, max …`.

To compare two settings, collect the agent logs of real calls with each (`lk agent logs`,
saved to a file) and run:

```bash
python latency.py before.log after.log     # turns, avg, p50, p95, max per file
```

Nothing in this repository claims a measured improvement: the changes to the defaults
(`low` backend reasoning and verbosity, saving details in batches) are expected to shorten
tool-call pauses and still have to be confirmed with this tool on real calls. The agent
can show "Sleeping" in `lk agent status` when idle, so the first call after a quiet period may also pay
a cold start; check the agent's scaling settings in the LiveKit Cloud dashboard (the `lk agent`
commands do not expose a minimum-replica option) and keep one worker running if that matters.
Environment overrides such as `AGENT_VOICE` are set as agent secrets
(`lk agent update --secrets "AGENT_VOICE=cedar"`), which restarts the agent.

## Custom voice (Receptionist Plus)

When TradeCatch says a business uses its owner's cloned voice (`cfg["voice"]` is
`{"mode": "custom", ...}`), the call runs on **speech-to-text → LLM → ElevenLabs**
instead of the speech-to-speech model, because that model cannot speak with a custom
voice. Everything else (language detection, tools, booking, transfer, silence, report) is
the same code. The ElevenLabs voice is wrapped in a fallback chain
(`AGENT_FALLBACK_TTS`), and anything that stops the pipeline being built (missing
key, missing plugin, kill switch, a voice id that does not validate) means the call
is answered with the standard voice. Needs `ELEVENLABS_API_KEY` as a LiveKit secret:

```bash
lk agent update-secrets --secrets "ELEVENLABS_API_KEY=<key>"
```

`AGENT_CUSTOM_VOICE=false` turns it off for every call without a redeploy of
TradeCatch. Expect somewhat higher response latency than the speech-to-speech voice:
listen to real calls (in French and English) before relying on it.

## Deploy (LiveKit Cloud)

Follow [the production cutover procedure](CUTOVER.md) to replace the Builder agent, check the worker and recover service.

## Test

```bash
pip install -r requirements.txt
python -m unittest discover -p "test_*.py"     # ~490 tests, no network, no real LiveKit room
```

Run it with the same Python that has `livekit-agents` installed: without it the agent
tests are **skipped, not failed**, and the run still says OK.

The suite covers the language decision rules and the listener (fake streams), the
silence policy, the call record and its
validation, the API client against a local HTTP server (timeouts, retries, 4xx vs 5xx),
tool results, and the agent end to end with a fake session (opening, language, silence,
booking confirmed / taken / failed, transfers, report-once, error recovery). The
transfer tests drive LiveKit's real `WarmTransferTask` with a fake job, rooms and SIP
API (busy, no answer, wrong number, voicemail, refusal, keypress, deadlines, the caller
hanging up, a failed merge). They prove our code; they cannot prove a carrier's behaviour.
The TypeScript side (`npx tsx --test tests/unit/receptionist-*.test.ts`) covers the
endpoints and the Twilio `<Gather>` path, including 20 full-call scenarios in
`tests/unit/receptionist-scenarios.test.ts`.

## Live-call checklist

Automated tests cannot judge sound, recognition on a real line, or carrier behaviour.
Before relying on a number, call it and check:

- [ ] Greeting: "Bonjour, ici *Business*." then "How can I help you?" — no menu, no "press".
- [ ] Answer in French: French conversation, no repeated greeting. Hang up, call again, answer in English: English.
- [ ] Answer "oui" or "hello" only, then a full sentence: the language follows the sentence.
- [ ] Say something unclear or in a third language twice: "Français ou anglais? French or English?" once, and
      "English" / "français" settles it. Stay silent after the question: the call goes on in the start language.
- [ ] Speak French with one English word ("le weekend", a brand name): the call stays French.
- [ ] Switch language mid-call with two full sentences, then ask "in French please": both switch correctly.
- [ ] Press digits during the greeting: nothing happens.
- [ ] Read the log of each call: every `language decision` line shows a language, a reason and a delay, and
      no line contains anything the caller said.
- [ ] Speak with a Québec accent and background noise: names and street addresses come
      back right, or are confirmed once, never guessed silently.
- [ ] Interrupt the agent mid-sentence: it stops and answers what you said.
- [ ] Ask for a price: no number is invented, the open question resumes.
- [ ] Book an appointment: it is only called "booked" after it shows in the calendar;
      take the slot first from another phone and check the "just taken" path.
- [ ] Transfer, contractor says yes (and again with "press 1"): the caller hears hold
      music, then the contractor; the agent is gone; hanging up on either side ends both.
- [ ] Transfer to a phone that is busy, one that rings out, one that goes to voicemail,
      and a number the trunk cannot dial: each time the agent comes back, says what
      happened, offers a callback (emergency: 911 advice), and TradeCatch shows a
      *failed* transfer.
- [ ] Hang up while the contractor's phone is still ringing: the ringing stops.
- [ ] The contractor's phone shows the number you expect, in French and in English.
- [ ] Say nothing for the silence window: one check-in (not before 15 s), then, after another long
      silence, a goodbye. Say "un instant" and stay quiet 40 s: nothing is said.
- [ ] Ask for openings: one "I'll check", then quiet until the times. No "are you still there?".
- [ ] The address is read back once. Correct only the postal code: only the postal code is repeated.
- [ ] Book end to end, then check the log for `booking result: confirmed` and the dashboard calendar.
- [ ] "Are you a robot?": honest, short, then back to the question.
- [ ] To measure language detection, place at least 20 calls per language (and 10 mixed) with callers who
      speak naturally, note what the caller spoke and compare it with the `language decision` log lines
      and `reply gap`. Until that is done the thresholds in `language.py` are starting points, not tuned values.
- [ ] Ear check of pace and pauses; adjust the `AGENT_*` delays if it feels hurried or slow.
