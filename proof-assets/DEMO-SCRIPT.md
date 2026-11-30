# TradeCatch — product demo scripts

There is one 16:9 demo video, rendered from the interactive `/demo-video` experience with a fictional business (NorthStar Plumbing). It follows `docs/CAPABILITY_MATRIX.md`; do not strengthen any status claim when editing or recording. The public site plays the "Under the sink" story video instead (`src/components/demo-video/stories.ts`).

| Cut | `?cut=` | Length (EN / FR) |
| --- | --- | --- |
| Missed-call recovery & follow-ups | `missed-call` (default) | ~46 s / ~50 s |

The earlier "platform" cut was removed on 2026-11-29: it showed a call being transferred to an on-call technician, and TradeCatch no longer presents call transfers.

**The spoken and captioned script lives in `src/components/demo-video/cuts.ts`.** Narration audio, scene timing, burned-in captions and the VTT tracks are all generated from it, so edit the script there, not here.

## Scene order

| Scene | Visual | Audio |
| --- | --- | --- |
| Missed opportunity | Contractor on a job; Sarah Martin's call goes unanswered | Narrator |
| Automatic recovery | Missed call → automatic SMS → customer reply | Narrator |
| Lead captured | Lead card with conversation, owner notified | Narrator |
| Quote follow-up | Awaiting-response quote is followed up and reactivated; a reply stops the sequence | Narrator |
| Closing | "Less chasing. More opportunities.", tradecatch.ca, free-audit CTA, controlled-pilot disclaimer | Narrator + caption-only disclaimer |

## Capability boundaries that must remain explicit

- Missed-call text-back is a **controlled pilot**; the closing card says so.
- Quote follow-up stops on reply, opt-out, won/lost status or human takeover.
- The business, people, numbers and conversations are fictional and labelled "Illustrative demo · fictional business" on every frame.
- The CTA is the free audit, never "Buy now".

## Regenerating the media

1. Edit `src/components/demo-video/cuts.ts`.
2. `npx tsx scripts/demo-media.ts script | python scripts/generate-demo-narration.py` — synthesizes each line with edge-tts (needs `edge-tts` ≥ 7.3), mixes one MP3 per scene and writes `narration-timing.json`.
3. `npx tsx scripts/demo-media.ts captions` — writes the two VTT files.
4. Regenerate the `demoVideo.missedCall.transcript` strings in `src/messages/{en,fr}.json` from the captions if any line changed.
5. `npm run build && npx next start --port 3003`, then for each locale: `node scripts/record-demo-video.mjs missed-call <en|fr> http://localhost:3003 --publish`.
6. `npm run check:media` — verifies durations, captions, narration windows, honesty markers and the media budget.

Spot-check layouts without a full recording: `node scripts/preview-demo-frames.mjs missed-call <locale> 3,20,45`.

## Published filenames

- `public/demo-video/TradeCatch-MissedCall-EN.mp4`, `TradeCatch-MissedCall-FR.mp4`
- `public/demo-video/captions/missed-call-{en,fr}.vtt`
- `public/demo-video/narration/missed-call/{en,fr}/scene-N.mp3`
