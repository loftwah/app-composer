# Spin drum machine audio upgrade

This document covers the sound engine, sample library, provenance, preparation
pipeline, audition tool, measurements and known limits for Spin's 16-pad drum
machine (Quick pads and its drum banks). It does not change the SP-16 studio
in `public/sp16/`.

## Direction and reference mapping

The supplied reference was [`SOUND-LIBRARY-MAP.md`](../../just-stuff/SOUND-LIBRARY-MAP.md),
audited 27 Dec 2026, with two related records:

| Reference | What it provided | Implementation decision |
| --- | --- | --- |
| `SOUND-LIBRARY-MAP.md` | Map of the Windows/WSL studio library: best boom-bap one-shot kit, DnB packs, body percussion, soundfonts, DJ tools, installed instruments. It is a location map, not a licence audit. | Used as a curation target (boom-bap weight, DnB/UK drill snap, Latin percussion, 808 sub) and a licence warning. The commercial packs (Ultimate Boom Bap Drumkit, Beatsmiff packs, Krimson/Cardiak etc.) were **not copied**: the map says contents were not auditioned and their royalty-free terms do not establish redistribution rights for individual sounds inside a public instrument. |
| `loft-mp-16/SOURCES.md` | Verified CC0 79-recording PhaseForge collection, source links, creator credits, SHA-256 hashes, active-RMS level targets and trimming/fade method. | Adopted as the sample-preparation method and main new sonic palette. All 79 PhaseForge WAVs are hash-checked against the archive; each prepared sound records its creator/URL/licence. Three separate recordings are used for velocity layers rather than claiming three strikes on one instrument. |
| `drum-machine-commercial/docs/04-sound-and-music-brief.md` | Warm, dusty, soulful boom-bap direction (82–84 BPM half-time), found-percussion layers, clean headroom, no clipping, check phone/mono compatibility. | Added the original **Found Rhythm** kit at 83 BPM with 16 found-object synth voices (washer thump, ball bounce, clipper snap, chain swish, spoon tick, chair pump etc.). Kept delivery peaks below −1 dBFS in the beat renderer and added master bus compression + soft limiting. |

The Windows/WSL sample library was not modified or copied. The PhaseForge
archive was read from `~/Music/LoftwahFM/Spin One-Shots/`; the repo keeps a
source registry, resolved source hashes, recipes and generated assets, not the
raw commercial packs.

## What changed

### 1. Curated library

- **19 kits**, all 16 pads: the original 18 keys/IDs and keyboard layout are
  preserved, plus **Found Rhythm**. Saved share links (`?sound=jazz-club-2`),
  patterns, localStorage preferences and win-sound choices keep working.
- **6 existing CC0 sampled kits** (Jazz Club, Tape Room, Carnival, Stomp, Night
  Bus, Block Party) re-prepared from their original CC0 recordings, with added
  **real velocity layers** (e.g. Versilian `vl2` beneath `vl4`) and **round-robin
  alternate hits** where the source library provides them.
- **10 previously synthesised kits** (Boom Bap, Trap, Acid House, Warehouse,
  Jungle, Dusty Vinyl, Miami Bass, UK Garage, Dub Space, Neon Disco, Hardcore)
  are now hybrid sample + new-synthesis kits with distinct identities. Jungle,
  for example, layers a DnB snare with a darker dubstep snare; Miami Bass uses an
  808 kick and Trap bass; Dusty Vinyl uses lofi recordings, textures and tape
  colour. Boom Bap/Trap keep their original Clipabay share-link pads and gain
  new PhaseForge-backed pads/alternates.
- **Bit Crush** stays fully synthesised with an intentional 8-bit/sample-hold
  voice model. **Found Rhythm** is fully original synthesis. Hybrid synth pads
  (toms, rim, crash, ride, bell, clave, zap, some sub/hats) use a new layered
  synthesis engine.
- **136 variant assets** (53 soft velocity layers + 83 round-robin hits) in
  addition to 193 sample primaries; 111 pads are synthesised in the browser.
  Total shipped audio is 409 MP3s (7.8 MB including existing non-drum soundboard
  effects), all mono 44.1 kHz, generated files at 160 kb/s and capped at 1.95 s
  / < 50 KB.
- Categories (`kick`, `snare`, `clap`, `hat`, `open-hat`, `perc`, `rim`,
  `shaker`, `clave`, `tom`, `bass`, `crash`, `ride`, `bell`, `fx`, `texture`)
  drive mix gain, RMS targets, the beat renderer and the audition filters.
- Hat/open-hat pairs carry an explicit `choke: "hat"` group instead of relying
  on a title regex. Every pad descriptor also supports per-pad `gain`, `pan`,
  `tune`, `filter`, `drive`, `start`/`end` points and deterministic variation.

### 2. Audio engine

Files: `src/browser/spin-drums.mjs`, `src/browser/spin-beats.mjs`,
`src/browser/spin-deck.mjs`, `src/lib/spin-voice.mjs`,
`src/lib/spin-kits.mjs`, `src/lib/spin-sounds.mjs`.

- **Synthesis**: rewritten from 16 one-line formulas into per-kit voice profiles
  over band-limited models: swept kick body plus beater click/knock, two-mode
  snare with filtered noise and crack transient, inharmonic metal/noise hats,
  4-burst claps, rim/tom modes, sub with harmonics, inharmonic crash/ride, FM
  bell, shaker grains, clave, kit-specific zaps, dub echo/tape flutter, DnB
  stacked snare, and found-object models. All voices are deterministic, DC
  removed, edge-faded, active-RMS levelled and peak-guarded.
- **Sample playback**: velocity selects soft/hard layer; round-robin cycles
  deterministically per pad; missing variants fall back to the primary sample.
  Per-voice chain supports drive waveshaper, biquad filter, stereo pan, playback
  rate/tuning, start/offset/duration and 32-voice cap. Choke groups cut open hats
  sample-accurately at the new hit time. Decoded buffers use an LRU cache of 96
  entries; primary samples load first and variants warm after 90 ms. Existing
  audio-unlock and error/retry behaviour is preserved.
- **Beat renderer** (`renderBeat`): sample-accurate placement with swing, per-pad
  velocity curves, mix gain, tuning interpolation, fuel choke cutoffs including
  across loop boundaries, and a soft ceiling. When pad metadata is supplied it
  normalises the loop to −15.5 dBFS active RMS with a −1.5 dBFS peak cap, so
  dense patterns cannot clip and kit loops sit at a similar level.
- **Master bus**: gentle glue compressor (threshold −13 dB, 2.5:1, 10 dB knee)
  into a 4× oversampled `tanh` soft limiter (ceiling ≈ 0.92) before Spin's mix
  bus.
- **Attribution**: stacked sounds (currently Jungle Snare, `pf-22` + `pf-26`) carry a `credits` array with both creator URLs; credits list in the deck shows both links. Variant descriptors record their own creator/source.
- **Metadata**: `src/lib/spin-samples.json` was refreshed from decoded audio:
  all 80 soundboard pads had ~22 ms stale durations and mismatched waveform
  peaks; they now match. Generated pad/variant metadata is computed from the
  decoded MP3 after encoding.

### 3. Asset preparation pipeline

```
tools/spin-audio/
  sources.json         licence/creator/URL registry + PhaseForge hashes
  library.json         kit/pad recipes (sources, layers, round robins, chokes)
  legacy-src/          retained Clipabay source MP3s (link compatibility)
  source-hashes.json   resolved SHA-256 + byte size for every used source
  generated.json       manifest of generated files (used to prune stale outputs)
  prepare.py           trim, fades, trim cap, stack mix, active-RMS normalise,
                       peak guard, MP3 encode, decode-verify metadata, prune
  audit.mjs            FFmpeg measurement of every sound/variant and kit groove
  perf.mjs             Playwright first-sound/kit-switch/rapid-trigger probe
  build-audition.mjs   builds tools/spin-audition/index.html
  render-audition-synth.mjs  renders synth audition copies
```

Run:

```sh
# requires Python 3.9+, numpy, ffmpeg on PATH
python3 tools/spin-audio/prepare.py
node tools/spin-audio/audit.mjs --out tools/spin-audio/report.json --beats-dir tools/spin-audition/beats-after
node tools/spin-audio/render-audition-synth.mjs
node tools/spin-audio/build-audition.mjs
```

Set `SPIN_PHASEFORGE_ZIP` if the CC0 archive is elsewhere. First run downloads
pinned GitHub CC0 sources into `tools/spin-audio/.cache/` (99 MB, ignored by Git;
not required to build the committed output).

### Adding a sound, kit or library

1. **Registry** — add each recording in `sources.json` with creator, licence,
   source URL and (for downloads) repository pin or archive hash. Keep only
   licences that allow redistribution inside a public instrument.
2. **Recipe** — add a pad in `library.json` with `id`, `title`, `category` and
   either a `source` (`pf-N`, `vd:path`, `body:path`, `legacy:id`) or `stack`;
   optional `layers: [{source, max}]`, `rr: [source...]`, `choke`, `maxMs`,
   `gain`, `pan`, `tune`, `filter`, `drive`, `start`, `end`. A hybrid synth pad
   is `{id, title, kit, drum, ms, category}`.
3. **Generate** — run `prepare.py`; it rebuilds `src/lib/spin-live-kits.json`,
   writes MP3s, verifies decoded duration/peaks and removes stale generated
   files from its manifest.
4. **Synth kit** — add the kit tuple to `spin-kits.mjs` (`root, decay, drive,
   brightness, BPM, swing`), title map for `kitPads`, profile in
   `spin-drums.mjs` and a groove in `spin-beats.mjs` (pattern + display name).
5. **Verify/audition** — rerun `audit.mjs`, `render-audition-synth.mjs`,
   `build-audition.mjs`, `node --test tests/spin*.test.mjs` and the browser tests
   in `tests/e2e/spin-*.mjs`.

### 4. Personal kits from your drive (Quick pads)

Open **Quick pads → All sounds** and use **My kits & sounds**:

- **Add sounds…** loads one or many audio files. Multiple files make a new
  kit under **My kits** with roles mapped from filenames (`kick`, `snare`,
  `hi-hat`, `open hat`, `clap`, `rim`, `808`/`sub`, `crash`, `tom`, `shaker`,
  `ride`, `bell`, `perc`); unmatched files fill remaining slots. The base pad
  layout and unassigned slots come from the current 16-pad factory kit (or
  Boom Bap when a custom/effects bank is active).
- **Add folder…** picks a directory. All supported audio files inside are
  filtered (hidden `._*` files and non-audio ignored); if a folder has more
  than 16 audio files, 16 are chosen by role match first. The folder name
  becomes the kit name.
- **Drop files or a folder** anywhere on the board to make a kit, or drop a
  single file onto one pad to replace it in the active custom kit (or create a
  custom copy of a factory kit if a factory pad is targeted).
- **Save as kit / Save kit** copies a factory kit into My kits or saves/renames
  the active custom kit. **Delete kit** removes it (tap twice).
- **Export kit file** downloads `<name>.spinkit.json` with 16 pad entries and
  embedded local audio; **Open kit file** imports it on another browser. Files
  exported from factory kits contain factory references and are tiny.
- Local pads stay in this browser's IndexedDB (`spin-sp16`, shared store with
  the SP-16 studio) using `user-<uuid>` keys; SP-16 and Quick pads can read the
  same store. Up to **20** local kits are saved, **16 MB** per sample, **30 s**
  max per sample, **48 MB** per exported kit. Audio formats depend on browser
  `decodeAudioData` support (commonly WAV, MP3, FLAC, OGG, M4A/AAC, AIFF).
- Local pads work with velocity, note repeat, loops, recording, chokes and
  Play beat. They are intentionally excluded from share links, win-sound
  choices and MCP sound search; use a kit file (or SP-16's **With samples**
  project export) to move them. Kit files validate format/version, pad count,
  IDs, base64 size and audio decode before replacing anything.

### 5. Audition and comparison tool

Open `tools/spin-audition/index.html` in a browser. It is a static local page
using committed/untracked local audio paths, no server or key needed.

- Pick a kit, filter pads, click a pad to select it, press ▶ or a layer/RR chip.
- Toggle **Before/After** to compare the baseline capture
  (`tools/spin-audition/before/`, 368 files including synthesised pads rendered
  through the old engine) with the new output (`public/...` and
  `tools/spin-audition/after/` for current synth pads). `Found Rhythm` has no
  before file.
- **Play groove** loops the rendered two-bar pattern for each kit using
  `beats-before/` and `beats-after/` MP3s (automated renders of `renderBeat`).
- Side panel shows creator/source/licence and before/after peak, active RMS,
  length and clipped-sample counts.
- **Swap this pad's sound**: select a pad, choose any of the 384 library pads or
  a local audio file, audition it, reset, or download the mapping JSON. This is
  a review tool; the live app's SP-16 studio already has local sample import and
  replacement for saved kits.

## Measurements (automated, not listening tests)

FFmpeg measurements in `tools/spin-audio/baseline.json` and
`tools/spin-audio/report.json`:

| Metric | Before | After |
| --- | ---: | ---: |
| Non-Arcade sounds audited | 368 | 384 one-shots + 136 variants |
| Generated drum assets with decoded peak ≥ 0.92 or clipped samples | 12 old effect pads (unchanged); drum assets clip +1.08 dBFS | 0 drum assets/variants clipped (max −1.53 dBFS) |
| Soundboard metadata mismatches (decoded ms/peaks) | 80 | 0 (all 409 files checked) |
| Kit grooves with clipped samples | 1 (Hardcore, 167 samples, +1.55 dBFS) | 0 |
| Kit groove peak range | −9.08 to +1.55 dBFS | −6.89 to −1.51 dBFS |
| Kit groove active RMS range | −25.36 to −10.32 dBFS | −19.66 to −15.50 dBFS |
| Kits / pads | 18 kits × 16 pads | 19 kits × 16 pads |

Legacy non-drum soundboard pads retain their existing source clipping (12
files, listed in `report.json`); their metadata is corrected but audio was not
altered to avoid changing unrelated effects.

Browser performance probe (`tools/spin-audio/perf.mjs`, Chrome headless against
the local dev server, fresh context; times in ms):

| Check | Before 1280/390 | After 1280/390 |
| --- | --- | --- |
| First quick-pad sound after click | 229 / 232 | 209 / 234 |
| Sound requests before first sound | 16 / 258 KiB | 16 / 277 KiB |
| Switch to Jungle then first hit | 48 / 38 | 70 / 61 |
| Switch to Acid House then first hit | 46 / 47 | 63 / 47 |
| Switch to Jazz Club then first hit | 31 / 31 | 29 / 31 |
| Rapid 12 triggers | 1 / 0.6 | 1 / 0.7 |
| Beat start after click | 33 / 36 | 40 / 46 |
| Total assets fetched during probe | 48 files / 0.63 MB | 98 files / 2.31 MB |

The dev-server DOM time varied between runs because Vite recompiled changed
modules; only the audio-path timings and asset counts above are comparable.
Variants are fetched after the first 90 ms and are cached in a 96-entry LRU.

## Verification performed

- `node --test tests/spin*.test.mjs`: 64 tests pass (includes new
  `tests/spin-audio.test.mjs`).
- `node tests/e2e/spin-deck.mjs` (all 392 pads/banks, shortcuts, mute, stop,
  deep links, win preference), `tests/e2e/spin-drums.mjs` (beat, cut/layer,
  repeat, tempo, overdub, undo, kit recall), `tests/e2e/spin-sound.mjs`
  (cold launch, win previews, zero volume, resume, muted reload, unsupported
  audio), `tests/e2e/spin-loading.mjs` (deferred artwork/audio) and
  `tests/spin-first-sound.browser.mjs` pass with local Chrome/WebKit shims.
- New `tests/spin-audio.test.mjs` verifies legacy IDs, kit dimensions, credits,
  layers/RR/chokes/stack, 409 decoded files' duration/peaks/peak/clipping/DC,
  deterministic voice selection, dense-groove headroom, choke cut behaviour and
  deterministic, finite, click-free synthesis for all 111 synth pads.
- `tools/spin-audio/audit.mjs` reports 0 clipped kit grooves, 0 silent sounds,
  0 metadata mismatches across 384 sounds + 136 variants.

## Honest limitations

- **No listening test was performed by the agent.** All claims above are from
  code inspection and FFmpeg/Node/browser measurements; timbre, musical balance
  and personal taste still need the audition page or live instrument by ear.
- The Windows/WSL commercial sample library from the map was not auditioned or
  copied; only verified CC0 material was used. Some CC0 recordings were chosen
  by name/level/metrics rather than listening, so some selections may need
  taste adjustment after a listening pass.
- `Found Rhythm` is an original synthesis interpretation of the brief's found
  percussion, not recordings of real washers/clippers; no field recordings
  were available.
- Legacy CC0 kits (Jazz/Tape/Carnival/Stomp) use existing public CC0 sources;
  their source files were downloaded from pinned GitHub commits, with hashes
  recorded in `source-hashes.json`, but the upstream collection is large and
  the specific articulation labels may not match every listener's expectation.
- Hybrid kits leave some pads (mostly toms, crash/ride, bell, rim, clave, zap)
  synthesised. The new synthesis is richer and consistent, but it is still
  model-based rather than recorded.
- 12 old non-drum soundboard effects still contain baked clipping from the
  original imports; only metadata was refreshed. They are outside the drum kit
  upgrade.
- Browser coverage used headless Chrome and WebKit via local shims; no
  physical iPhone Safari or Android device was available. First-sound timings
  include local dev-server/audio-device startup and are not a network field
  benchmark.
- Personal drive kits are stored locally per browser, capped at 20 kits / 16 MB
  per file / 30 s per sample, and limited to 16 pads. There is no cloud sync or
  public library upload: kit files move between devices manually. Files that
  the browser cannot decode (unsupported codec) are rejected with a message;
  files are not transcoded server-side. Deleting a kit leaves its unreferenced
  local sample bytes in the shared IDB store rather than risking removal of
  samples used by SP-16 projects.
- Memory use was bounded by cache entry count rather than precisely profiled;
  decoded cache memory depends on the kit buffers played.
