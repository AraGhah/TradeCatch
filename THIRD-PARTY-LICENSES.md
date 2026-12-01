# Third-Party Licences

This project depends on the following third-party packages. All are
permissively licensed (MIT or Apache-2.0) and compatible with commercial,
closed-source use, except GSAP, which has its own licence (see Notes). Versions reflect what was installed at the time of this
audit — re-run `npm ls --depth=0` to confirm current versions before relying
on this list.

## Direct runtime dependencies

| Package | Version | Licence |
| --- | --- | --- |
| next | 16.2.10 | MIT |
| react | 19.2.4 | MIT |
| react-dom | 19.2.4 | MIT |
| next-intl | 4.13.2 | MIT |
| framer-motion | 12.42.2 | MIT |
| zod | 4.4.3 | MIT |
| resend | 6.17.2 | MIT |
| gsap | 3.15.1 | GSAP Standard "no charge" licence (not open-source) |

## Direct development dependencies (not shipped to the browser)

| Package | Version | Licence |
| --- | --- | --- |
| typescript | 5.9.3 | Apache-2.0 |
| eslint | 9.39.5 | MIT |
| eslint-config-next | 16.2.10 | MIT |
| tailwindcss | 4.3.3 | MIT |
| @tailwindcss/postcss | 4.3.3 | MIT |
| playwright | 1.61.1 | Apache-2.0 |
| @types/node, @types/react, @types/react-dom | — | MIT |

## Notes

- GSAP (home page hero entrance only) is free of charge, including for
  commercial sites, but it is not MIT or Apache: its terms restrict some uses.
  Review https://gsap.com/standard-license before relying on it.
- No package here carries a copyleft (GPL/AGPL) licence; none require this
  project's own source to be published.
- `playwright` is a devDependency used only for internal QA screenshots and
  the automated test suite (`tests/`) — it is never bundled into the
  production build.
- Fonts, icons, and illustrations used on the site are either custom-built
  (inline SVG components in `src/components/icons.tsx`) or system font
  stacks — no third-party font/icon/stock-photo licences apply today. If
  photography, stock icons, or a hosted font service are added later, list
  their licences here before launch.
- A known moderate-severity advisory (`GHSA-qx2v-qp2m-jg93`, PostCSS XSS via
  unescaped `</style>` in CSS stringification) is flagged by `npm audit`
  against a `postcss` version bundled *inside* `next`'s own build tooling,
  not a direct dependency of this project. It affects PostCSS's own CSS
  serializer at build time, not this project's runtime output, and the only
  available fix requires downgrading `next` to a pre-9.x release — not
  viable. Documented as an accepted, monitored residual risk; re-check with
  `npm audit` after each `next` upgrade.

## Code adapted from other open-source projects

### Handy (MIT)

`src/product/receptionist/transcript-cleanup.ts` is a TypeScript port of the
filler-word removal, stutter collapse and sentence-capital hand-over in Handy's
`src-tauri/src/audio_toolkit/text.rs` (https://github.com/cjpais/Handy, commit
e95d4888, 2026-11-27), modified for English/French phone transcripts (see the
file header). `agents/receptionist/vad_settings.py` cites Handy's VAD timing
values for comparison; it contains no Handy code.

```
MIT License

Copyright (c) 2025 CJ Pais

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Taranis AI (EUPL-1.2): ideas only, no code

No Taranis AI source code, text or asset is included. Three design ideas from
https://github.com/taranis-ai/taranis-ai (commit 9cdc2bbd, 2026-11-30) were
re-implemented from scratch in TypeScript: health states that distinguish
"not applicable / not configured" from "down" (`core/service/health.py`), a
closed catalogue of failure reasons with fixed explanations
(`models/task.py` FAILURE_MESSAGES), and content-free change hints followed by
an authenticated re-read (`core/service/task_events.py`). The EUPL's
copyleft applies to the Work and Derivative Works of it; re-expressing an idea
is neither, so no EUPL obligation arises. If Taranis code is ever copied, the
EUPL-1.2 terms (source availability for distributed or network-served copies,
licence notice) must be reviewed first.
