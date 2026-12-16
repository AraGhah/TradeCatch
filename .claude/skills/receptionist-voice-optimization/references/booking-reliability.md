# Appointments that are not booked

A booking passes through every step below. Check them in this order; the first one that
fails is the cause. Never "fix" booking by loosening a safety check.

## 1. Is booking on at all?

`bookingEnabled` = the business's "phone booking" setting **and** a plan that includes it
(`plan-limits.ts`: `AI_PHONE_BOOKING`, Professional). The setting is off by default.

- Check: `scripts/check_booking_config.py <number>`.
- Log line: `availability refused: phone booking is off for this call`.
- If the agent could not fetch the configuration at the start of the call
  (`agent-config unavailable`), the whole call runs without booking.

## 2. Can the server offer times?

Log: `availability: 3 openings`, `availability refused: <reason>` or
`availability: no answer from TradeCatch`.

| Reason | Cause (`phone-booking.ts`, `agent-calls.ts`) |
|---|---|
| `booking_disabled` | step 1 |
| `not_bookable` | no organization for the line; the request matches a service that needs approval or is an emergency; Google or Cal.com mode without a working connection |
| `unavailable` | the scheduler failed or exceeded its time budget (database, schema, Worker limits) |
| `no_openings` | opening hours, notice period, daily limit, technicians |
| no answer | the web app timed out or errored (agent limit 9 s) |

## 3. Does the agent let the booking through?

Log: `booking held: ...`. Each of these is deliberate; the question is whether it clears.

| Line | Meaning | If it keeps repeating |
|---|---|---|
| `missing name / callback number / service address` | not saved with `record_details` | the backend model is not saving; read the transcript |
| `address no_readback` | the address was never read back, or the transcript of the read-back does not contain the civic number and street | see how the numbers were transcribed (`address.py`) |
| `address no_answer` / `unclear` | the yes was not heard or not recognised | add the caller's wording to `_AFFIRMATIONS` / `_POSITIVE_IDIOMS` in `address.py`, with a test that a "no" stays a no |
| `waiting for the yes to the summary` | normal, once | the model never called again after the yes |
| `the caller's last answer is not a clear yes` | an objection, a question or a "no" was the last thing said | same as `unclear` |

## 4. Does the server record it?

Log: `booking result: <status> <reason>`.

| Status | Meaning |
|---|---|
| `confirmed` | in the calendar |
| `taken` | someone else got the time; other times are offered |
| `missing_details`, `details_conflict` | the server's own checks |
| `request <reason>` | saved as a request, not confirmed |
| `error reserve_failed` | the database write or the calendar failed. The web logs have `[receptionist] reserve failed` with the error |
| `no answer` | timed out; only the same time may be retried |

### `error reserve_failed` with times that are offered fine

Reading openings and writing an appointment touch different columns. A database that is
behind the code can offer times and refuse every booking: the appointment insert writes
`tc_schedule_appointments.confirmation_notices_pending`, added by
`060_scheduling_confirmation_recovery`. Check, read-only:

```powershell
node --env-file=.env.local scripts/schema-targeted.js --check
```

Anything listed as missing is applied by the owner, after a backup. The backup reads only
`BACKUP_DATABASE_URL` (a direct or session-mode connection, see
`docs/BACKUP_AND_RECOVERY.md`):

```powershell
npm run db:backup
```

```powershell
node --env-file=.env.local scripts/schema-targeted.js --apply 060_scheduling_confirmation_recovery,061_scheduling_calcom,062_scheduling_google_sync --yes
```

Name only the steps that `--check` reported.

## 5. Did the voice say it was booked anyway?

The voice model does not run tools, so it can announce a booking that never happened. The
agent now catches "c'est réservé" / "you're booked" without a confirmed booking, logs
`booking claimed but none was made; correcting`, and has it corrected (twice at most).
`end_call` also refuses once while a started booking is unfinished.

## Proving it is fixed

Only a real call proves booking: start `lk agent logs`, call, book, then check that the log
shows `booking result: confirmed` **and** the appointment is in the dashboard calendar.
