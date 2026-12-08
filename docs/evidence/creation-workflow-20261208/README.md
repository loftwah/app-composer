# Shared creation workflow — first placements

8 December 2026. The public tutorial is
[composer.loftwah.com/create](https://composer.loftwah.com/create).

## Things to open

| Piece | What to do | Proof |
| --- | --- | --- |
| [Creation tutorial](https://composer.loftwah.com/create) | Play both cuts, change the reveal, inspect the failed model image and open the production recipe. | [Desktop](create-desktop.webp) · [Phone](create-phone.webp) · [Retime bench](create-retime.webp) |
| [Academy dispatch exercise](https://composer.loftwah.com/depot-academy/linkarooie#dispatch) | Play the two matched openings, solve the dispatch case, then use the capacity transfer. | [Desktop](academy-desktop.webp) · [Phone](academy-phone.webp) |
| [LDraw](https://ldraw.loftwah.com/) | Portfolio → Blocks → App Composer → **Where a creator’s source stops** → Insert block. | [Block preview](ldraw-block.webp) |
| [LoftwahFM Radio](https://fm.loftwah.com/radio#perfect-uptime) | Play the 12-second **Perfect Uptime** ident and download the liner note. | [Desktop](loftwahfm-ident-desktop.webp) · [Phone](loftwahfm-ident-phone.webp) |

## Release identities

| Surface | Source | Runtime | Release |
| --- | --- | --- | --- |
| Composer | `f637316d71601470072660b5ebc0f2010b7bf53c` | Worker `be81085f-ae76-457f-bcdb-82877360a4ef` | Guarded release, 71.0s. Exact live source read back. |
| Depot Academy | `5279f02` | Static export carried in the Composer release | 8-second WebM openings, captions and dispatch fixtures. |
| LDraw | `93943b8` | Worker `749ee91b-e26a-47d9-84a2-386a8ba2656e` | 30.1s guarded release; exact live source verified. |
| LoftwahFM | `47194f8` | Worker `076433dc-a114-4acb-8576-57b7b7f1c41e` | 28.9s guarded release; all production smoke checks passed. |

## Checks

- `node --test tests/creation-workflow.test.mjs tests/writing-desk.test.mjs` — 16 passed.
- Academy `node --test tests/linkarooie-academy.test.cjs` — 9 passed.
- Academy `make check PYTHON=/opt/homebrew/bin/python3.13` — 25 passed plus manifest and blind-review checks.
- LDraw `pnpm check` — 110 passed, 1 intentionally skipped.
- LDraw `pnpm deploy` — 30.1s guarded release, exact live source verified.
- LoftwahFM `pnpm run deploy` — 28.9s guarded release, three production smoke tests passed.
- Composer `pnpm deploy` — 71.0s final release, exact live source and privacy gates passed.

## Browser replay

Signed-out Playwright Chromium on 8 December 2026:

- `/create` at 1440×1000 and 390×844: no horizontal overflow, no console or page errors. Four video elements and two audio elements loaded. The retime bench at 3.2s hid the caption at 3.0s and showed it at 3.4s.
- The `/create` CTA landed on `/depot-academy/linkarooie#dispatch`. The 8s WebM loaded at 1280×720 with one caption track. The dispatch case passed with “workflow run 8842 created; first missing: job”. The capacity transfer passed with “job 2210 created; first missing: available runner”. Repeated at desktop and 390px.
- LDraw: the live library reported 58 blocks. Searching **Where a creator** found the held-out block; **Insert block** placed real editable native elements on the canvas.
- LoftwahFM: the ident loaded with duration 12s, played on desktop and phone, and its current time advanced past 0.64s. The audio endpoint returned `200 audio/mp4`.

## Comparison and limits

The matched image comparison used the same visual brief, aspect and edit budget:
`fal-ai/flux/dev` seed 2268 versus a deterministic local Pillow illustration. The
model output failed the first question because the object read as candy, not a
microphone. The local illustration exposed the metal grille and passed. The
recorded judgement is agent visual inspection only. The fal list price was
US$0.025 at build time and was not reconciled to a bill. Exact elapsed times were
not captured; both routes completed within the build window.

The social copy has not been posted. No owner preference, viewer comprehension,
physical-device, native Media Studio import, full corpus retrieval or complete
portfolio rollout is claimed.
