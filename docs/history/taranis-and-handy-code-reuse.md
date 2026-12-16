# What TradeCatch took from Taranis AI and Handy (2026-12-01)

Two open-source projects were reviewed for ideas that fit TradeCatch's stack
(Next.js on Cloudflare Workers, PostgreSQL, Twilio, LiveKit, Stripe). Neither
project's architecture was adopted: no Python service, Redis, Docker stack,
desktop app or native audio engine was added.

| Project | Licence | Commit reviewed | What was used |
| --- | --- | --- | --- |
| [Taranis AI](https://github.com/taranis-ai/taranis-ai) | EUPL-1.2 | 9cdc2bbd (2026-11-30) | Three design ideas, re-implemented. No code. |
| [Handy](https://github.com/cjpais/Handy) | MIT | e95d4888 (2026-11-27) | One text routine ported to TypeScript, plus VAD timing values for comparison. |

Licence obligations are recorded in `THIRD-PARTY-LICENSES.md`. Handy's MIT notice
ships with the port. No Taranis expression was copied, so no EUPL obligation applies.
If Taranis code is ever copied, review the EUPL first: its copyleft covers
network-served derivative works.

## Taranis AI: incident monitoring

Taranis runs its health checks, task monitoring and alerting in Python, with
Redis queues and Server-Sent Events. TradeCatch already had most of the
equivalent pieces in TypeScript: the KAN-28 incident engine, with fingerprints,
quiet-period auto-resolve, the alert outbox and recovery emails. The gaps
Taranis showed:

| Taranis idea | Where it lives in Taranis | TradeCatch implementation |
| --- | --- | --- |
| A health state for "not applicable", separate from "down" | `core/service/health.py` | `serviceVerification()` in `src/product/reliability/diagnosis.ts`: verified, failing, check_failed, misconfigured, unverified, unconfigured. The admin console now tells a real outage apart from a broken check or a service that is not set up. |
| A closed catalogue of failure reasons, each with a fixed explanation | `models/task.py` FAILURE_MESSAGES | `DiagnosisRule` with `diagnoseIncident()`. Each incident carries a P0–P3 level, platform or business scope, a verification state, a root cause and next actions (EN/FR copy in `SystemHealthConsole.tsx`). Rules were written from TradeCatch's real production incidents. |
| Change hints that carry no content, followed by an authenticated re-read | `core/service/task_events.py` (SSE) | `GET /api/admin/health/revision`: a hash of incident state, polled every 15 s. The full health read (which runs live provider probes) happens only when the hash changes, with a 5-minute floor. A Worker cannot hold an SSE socket cheaply, so a poll replaces the push. |

Not adopted, on purpose: Taranis's worker and queue system (TradeCatch already has
an outbox and cron), its LLM summaries of incidents (the rule catalogue is
deterministic, testable and free), and its Docker/Redis stack.

## Handy: speech handling

Handy is a desktop dictation app (Tauri and Rust) running Whisper or Parakeet
locally on push-to-talk recordings.

### Ported: transcript clean-up (`src/product/receptionist/transcript-cleanup.ts`)

Handy's `audio_toolkit/text.rs` removes filler words and collapses stutters
before text is pasted. TradeCatch had the matching problem: the detail extractor
took the words after "my name is" as the name, so a caller's hesitation got
saved in the CRM. Measured before the change:

| Utterance | Saved before | Saved now |
| --- | --- | --- |
| "Je m'appelle euh Jean Tremblay" | `Euh Jean Tremblay` | `Jean Tremblay` |
| "My name is um John Smith" | `Um John Smith` | `John Smith` |
| "my name is uh uh John Smith" | `Uh Uh John` | `John Smith` |
| "c'est au 45 rue rue rue Saint-Denis" | no address | `45 rue Saint-Denis` |

The port has the following properties:
- It removes fillers by language. "um", "ah" and "eh" go only on English calls, "euh" and "heu" only on French calls, and with no language set only sounds that are a word in neither language are removed.
- A filler's sentence capital passes to the next word.
- It collapses three or more repeats of a word and keeps two, so "très très" survives.
- It never cuts an email, a domain or a word that contains a filler.

It runs inside `extractCallDetails`, so both the rules brain and the LLM brain
get it. Tests: `tests/unit/transcript-cleanup.test.ts`.

### Compared, not changed: voice-activity detection (`agents/receptionist/vad_settings.py`)

| Setting | Handy | LiveKit Silero default (kept) |
| --- | --- | --- |
| Voice needed to start speech | 60 ms | 0.05 s |
| Pre-roll kept | 450 ms | 0.5 s |
| Silence that ends speech | 450 ms | 0.55 s |
| Speech probability threshold | 0.3 | 0.5 |

The timings already agree. Handy's 0.3 threshold is tuned for a quiet desktop
microphone. On a phone line, hiss and echo would cross it and interrupt the
receptionist, which is the cut-off problem fixed on 2026-11-27. So the defaults
stay. The four values can now be tuned per deployment (`AGENT_VAD_*`, clamped),
and the worker logs which values it runs with. Nothing changes until an operator
sets one.

### Evaluated, not adopted: self-hosted Whisper or Parakeet

Handy's engine does not fit TradeCatch's real-time calls:
- **It transcribes batches, not streams.** Handy transcribes a recording after the key is released. A phone receptionist needs streaming partial results to take turns, and Whisper has no native streaming mode. Chunked Whisper adds roughly one chunk length of delay to every turn.
- **It cannot run where TradeCatch runs.** Workers cannot run native models, so self-hosting would mean a new, always-on GPU or CPU service. It would need its own monitoring, scaling and failover, which is the kind of new infrastructure the brief rules out.
- **French accuracy is unproven for this use.** Handy's recommended Parakeet builds are English-only (`parakeet-unified-en`). Parakeet V3 is multilingual, but nobody has tested its Québec-French accuracy on 8 kHz phone audio.

Cost per call minute, from LiveKit's price list (fetched 2026-12-01, Ship plan):

| Path | Who uses it | Speech-to-text cost |
| --- | --- | --- |
| Standard voice, gpt-live realtime | most calls | $0: transcription is included in the $0.05/min realtime rate |
| Cloned ElevenLabs voice, Deepgram Nova-3 multilingual | custom-voice calls | $0.0058/min ($0.005 on Scale) |

Self-hosting could only save the Deepgram line. At $0.0058/min, 10,000
cloned-voice minutes a month cost $58. A dedicated transcription server breaks
even only when its monthly cost is below minutes × $0.0058: a $300/month GPU
host needs about 51,700 cloned-voice minutes a month before it saves anything,
and that is before the engineering and on-call cost. Self-hosting is **not
recommended** at TradeCatch's current volume. Revisit if cloned-voice minutes
grow past about 50,000 a month, or if a privacy requirement forbids
third-party transcription. LiveKit Inference already offers zero data
retention.

## Files

Added:
- `src/product/receptionist/transcript-cleanup.ts`
- `src/product/reliability/diagnosis.ts`
- `src/app/api/admin/health/revision/route.ts`
- `agents/receptionist/vad_settings.py`
- the tests listed above

Changed:
- `src/product/receptionist/call-details.ts`
- `agents/receptionist/agent.py` (prewarm only)
- `agents/receptionist/.dockerignore`
- `THIRD-PARTY-LICENSES.md`
