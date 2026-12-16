# Regression tests

## Run

| Suite | Command (directory) |
|---|---|
| Agent, all | `python -m unittest discover -p "test_*.py"` (`agents/receptionist`) |
| This skill's guards | `python -m unittest test_voice_optimization` (`agents/receptionist`) |
| Web app | `npm run test:unit` and `npx tsc --noEmit` (repository root) |
| SDK assumptions | `scripts/verify_provider_params.py` |

On Windows set `PYTHONIOENCODING=utf-8`.

## What guards what

| Behaviour | Tests |
|---|---|
| Patient waits, one check-in per call | `PatienceTests`, `QuietCallerTests`, `SilenceTests` |
| Nothing said during backend work; one progress update | `QuietCallerTests`, `SlowLookupTests` |
| Same lookup not run or read twice | `SlowLookupTests`, `LookupReuseTests` |
| Address said once, only the correction repeated | `AddressSaidOnceTests`, `AddressTakingTests`, `ReadBackOnceTests` |
| Booking really made, reason logged, no false claim | `BookingReallyHappensTests`, `BookingClaimTests`, `ConfirmedBookingTests`, `BookingGuardTests` |
| Quebec ways of saying yes; a no stays a no | `SpokenYesTests` |
| SDK attribute not overwritten | `QuietCallerTests.test_the_sdk_keeps_its_own_activity_attribute` |
| Language kept | `test_language.py`, `LanguageDriftTests` |
| Transfers, emergencies, security | `test_agent_flow.py`, `test_transfer*.py`, `test_routing.py` |

## When you fix something

Write the failing test first, from the real transcript or log if there is one (replace
names, numbers and addresses with invented ones).
