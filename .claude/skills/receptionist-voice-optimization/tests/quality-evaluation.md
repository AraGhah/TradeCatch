# Quality evaluation

## Acceptance targets (targets, not results)

| Criterion | Target | How to measure | Status 2026-12-05 |
|---|---|---|---|
| Voice naturalness | >= 9.5/10 | listening sheet | not measured |
| Pronunciation, articulation | >= 9.5/10 | listening sheet, name list | not measured |
| Fluidity | >= 9.5/10 | listening sheet | not measured |
| Confirmed information kept | 100% in regression tests | agent suite | tests pass; real calls not measured |
| Unnecessary repetitions | 0 | `check_transcript.py` on real calls | not measured after the change |
| Unnecessary silence reminders | 0 | `analyze_call_log.py` | before: 3 in one 6-minute call; after: not measured |
| Unnecessary interruptions | 0 | listening | not measured |
| Language consistency | 100% | log `language decision`, listening | not measured |
| Booking accuracy | 100% in controlled tests | agent suite; then real calls + calendar | unit tests pass; **no real call has booked yet** |
| Robotic expressions | minimal | `check_transcript.py`, listening | not measured |
| Latency | as low as possible | `reply latency summary` | before: avg 2.03 s, p50 0.43 s, p95 11.96 s, max 15.32 s |

## Listening sheet

For each recorded call, each listener scores 1-10: naturalness, pronunciation, fluidity,
warmth without exaggeration; and counts: repetitions, needless check-ins, talk-overs,
wrong language, robotic phrases. Note the exact moment of anything under 9.

## History

### 2026-12-05 - silence, repetition, lookups, booking

Evidence: one production log (6 minutes): three check-ins at 8 s, each followed by the
caller carrying on; reply gaps of 15.3 s and 11.4 s; 18 turns; a configuration request that
timed out at the start and a report that timed out once. No booking line existed to say
whether booking was tried.

Causes and fixes:

| Cause | Fix |
|---|---|
| Every sound re-armed the check-in; 8 s wait; the model also asked on its own | one per call, 15/25/60 s waits, the model told not to ask |
| "Never go silent" rule; the tool model had no instructions; its work not counted as busy | quiet waiting, backend rules, backend runs counted, one progress update |
| Every save asked for a read-back; summaries repeated the address | read once, only the changed part, quiet saves |
| Same lookup could run again | in-flight and 45 s reuse |
| A yes such as "oui, non, c'est ça" or "no problem, book it" read as a no | recognised |
| Nothing stopped the voice from announcing a booking never made | detected and corrected; `end_call` guard |
| Booking outcomes invisible in logs | status lines for availability, holds and results |

Numbers: agent suite 667 -> 698 tests, all passing. Web unit suite 3767 passed, 0 failed,
11 skipped; type check clean.

Open:

- Real calls on the deployed change, recordings, human listening: none yet.
- Booking in production: check the database (`schema-targeted.js --check`). The appointment
  insert needs migration 060; earlier audits found scheduling migrations not applied.
- Voice realism: the standard voice is still gpt-live `marin`; ElevenLabs needs the
  owner's secrets and a listening comparison.
- Web app timeouts at the start and end of calls.
- Opening language detection mislabelled French once.
- Barge-in cut-off on the speech-to-speech path (local voice-activity detection): untested.

### 2026-12-05 (afternoon) - "ne prend pas de rendez-vous": root cause proven

Evidence (read-only, with the owner's permission): production schema check (060 applied;
only 061 Cal.com missing, not on the booking path unless the business uses Cal.com);
agent-config for the test line (`bookingEnabled: true`, 1.9-5.0 s, 7 samples); the stored
session of the 15:13 UTC test call; recent appointments (last AI booking confirmed 11-29).

The call: availability worked (Mon 8:00 / 9:30 / 11:00 offered), the caller chose 8:00,
the address was confirmed, the caller said "Oui" to the summary, yet it ended
`appointment_requested` ("l'équipe va vous confirmer"). The saved slots had no
`callbackE164`: the voice asked "on peut vous rappeler à ce numéro ?", the caller said
"Ouais", but the backend model never saved `callback_same_as_caller_id`. `book_appointment`
returned "NOT booked: still missing a valid 10-digit callback number" (reproduced in a test).

Fix (logic, not prompt): at booking, with no number saved and none given by the caller, the
carrier caller ID is the callback number; the summary the caller must accept now says the
team calls back at that number. A number the caller gave (even an unusable one) is never
replaced. Log line: `callback number: the caller ID (no other number was saved)`.

Numbers: agent suite 698 -> 702, all passing.

Still open: agent-config latency sits at the agent's 4 s per-attempt limit (first attempt
timed out on the test call; a double timeout means a call with no booking at all). Not
changed. Proof of the fix needs `lk agent deploy` and one real booking call.
