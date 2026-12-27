# How do you know the right build went live?

A page can work perfectly and still be yesterday’s release. Let someone
see the handoff, the live result and the independent check in 15 seconds.
For another product, replace all three with one concrete action, what it
produces and a second way to verify it. Keep the check visible long
enough to try it. If the values disagree, show the difference.

## Storyboard

| Seconds | Viewer’s task | Picture and sound |
| --- | --- | --- |
| 0–5 | Find the handoff | Enter on Cursor and Copy agent handoff. The bass rises over 300 ms. The first note arrives at 0.1 s. |
| 5–10 | Recognise the live result | Cut to the published Hello page on the 165 Hz attack. The title and moon identify it. Leave the page still. |
| 10–15 | Compare source and build | Show the Git value on the 196 Hz attack. Add the HTTPS value on frame 319. At frame 336 confirm a match. The tune climbs to 294 then 392 Hz. Let the last note decay. |

Use the [recorded sources](../../public/benchmarks/animate-01/results.json).
The December 1 receipt is historical. The current endpoint had advanced
to another revision by the follow-up. The feed compositions date every
shot. Refresh both reads together for a new film.

## Look gallery

[![Dispatch](../../public/benchmarks/animate-01/dispatch.jpg)](https://composer.loftwah.com/benchmarks/animate-01/dispatch.mp4)

**Dispatch.** The pale ticket holds the action on the left. A perforation
separates it from a progress rail. Burnt orange marks the current stop.
The handoff crop is tight enough to distinguish Copy from Download.

[![React timeline](../../public/benchmarks/animate-01/remotion.jpg)](https://composer.loftwah.com/benchmarks/animate-01/remotion.mp4)

**Remotion.** Same timing, score and captures. The release comparison
sits side by side. At a small width that asks the eye to jump between
columns. The longer layout also shrinks the setup controls.

**Signal.** [Wide](https://composer.loftwah.com/benchmarks/animate-01/signal.mp4)
· [Portrait](https://composer.loftwah.com/benchmarks/animate-01/portrait.mp4)
· [Editable feed layouts](source/scenes.js).
Start with the actual page on charcoal #15161a. Use Space Grotesk at
700 for the instruction and 500 for the supporting fact. Leave UI
pixels intact. Keep rules thin and flat. Use #fc5b05 for progress and
#ff8a53 for the verdict. The screen stays put while the heading eases
in for 630 ms. Cut on the score. Never morph the evidence.

Wide pairs copy and evidence. Portrait stacks them. Square uses a single
title row and a 920 × 485 picture area. At 4:5 two lines leave space
for a 920 × 555 picture. Both feed variants keep 80 px side margins.
These are feed embeds. Full-screen social controls need another review.

## What changed on a phone-width screen

At 10 s the old Git label was 26 px in 1080 and the verdict 27 px.
At 390 CSS pixels that leaves about 9 and 10 pixels respectively.
Keep both values on one vertical axis. The labels now occupy about 16
pixels and the verdict 21. Comparing the two rows takes one short
downward glance. At 5 s the Hello body is still too small to teach its
contents. Use a dedicated close-up for a reading task.

The table is one editorial assessment after playback and frame review.
A 3 means readable on the first pass, 2 needs a second look and 1
needs enlargement. The two feed scores concern the last shot. These
are judgement calls. The only independent comparison here is the earlier
neutral-label still review recorded in the original results.

| Version | Find the action | Compare the values | Read the supporting labels |
| --- | ---: | ---: | ---: |
| Dispatch at phone width | 2 | 2 | 1 |
| Wide Signal at phone width | 1 | 2 | 1 |
| Remotion at phone width | 1 | 2 | 1 |
| Portrait Signal | 3 | 3 | 2 |
| Feed before | 3 | 3 | 1 |
| Feed after | 3 | 3 | 3 |

The bed is quiet and the notes sit well apart. The held bass is less
useful on a small speaker than the rising final notes. The last shot
rests for almost four seconds after the match. A freeze detector sees
a hold even while the progress line advances. Keep that reading time.
There is no voice, spoken-word alignment trial or measured hardware
speaker test. The music follows the five-second phrases without forcing
a dance grid. For narration, time against the recorded words first.

## When to use it

- **Adopt** the action, result and check sequence for technical demos.
  Start with three frames on the intended screen. Use the same assets,
  type, sound and cut times when comparing looks. Show a storyboard or
  a changed shot on request. Let an authorised editor continue a private
  draft when no checkpoint is wanted.
- **Adapt** the shot boundary for another renderer. Give a contributor
  the two inputs, local frame number, palette and a fixed 150-frame
  interval. Keep the master audio and assembly with one editor. Test the
  other frames after merging. A single editor exercised the boundary
  here. No parallel authoring speedup was measured.
- **Keep experimental** the renderer and the style kits. For 3D use a
  locked camera and baked motion. For a diagram prefer math’s staged
  reveal or isometric’s clear geometry. Sketchbook builds a drawing in
  passes. Cut paper separates characters from their ground. Pixel needs
  integer steps. Crosshatch and riso make texture part of the action.
  Those textures compete with tiny real interface text. Use seeded
  variation for illustration only. Keep independent shots on separate seeds.
- **Reject** automatic centre cropping and a new renderer service for this
  job. A generated shot cannot attest to a live product state. Keep
  Motion Lab and recipes as the integration points. The existing private
  Studio project owns the saved brief, film, review and handoff.
- **Defer** remote rendering. This trial used a local Mac. No authorised
  remote render job was established. Do the native encode on an eligible
  runner. Cloudflare can serve the approved files and coordinate metadata.

The upstream code builds a script from ordered parts and can embed
project assets. Its CLI can also load global packages, launch a browser,
invoke FFmpeg, overwrite renders and remove old frame files. Use a
reviewed disposable copy with no credentials. Keep reference measurement
and contact sheets local. The upstream reviewer checks timing, text,
safe zones and dead beats. It cannot decide whether to hold a result.
No installer, voice provider or reference upload was needed. The two
stock demos stayed separate from the original film. Their MIT licence
does not clear third-party reference material.

## What the two supplied demos cost

The [pinned skill](https://github.com/cth9191/animate/tree/7e5eb56feb2dd573f890e1b7b34748af43d58263/plugins/animate/skills/animate)
was read directly in Codex. Its two example projects were copied into
separate scratch directories. The first restricted build refused the
lookup for a style outside the project. Supplying the reviewed kit in
each scratch project resolved it without granting wider access.

```sh
# SKILL is the absolute path to that reviewed skill. Use a new empty directory.
for style in isometric riso; do
  cp -R "$SKILL/styles/$style/demo" "$style"
  mkdir -p "$style/styles/$style"
  cp "$SKILL/styles/$style/kit.js" "$style/styles/$style/"
  env -i PATH="$PATH" node --permission --allow-fs-read="$SKILL" \
    --allow-fs-read="$PWD/$style" --allow-fs-write="$PWD/$style/index.html" \
    "$SKILL/tools/build.mjs" "$PWD/$style"
done
```

For these two trusted examples only, Chrome’s sandbox ran each assembled
document in an offline blank page. A restrictive content policy allowed
inline script and style. Requests and service workers were blocked. The
harness called `renderAudioWav()` once, then used the same PNG pipe and
FFmpeg settings as the feed trial at 24 fps for six seconds. Run time
excludes synthesis but includes drawing, transfer and encoding. Isometric
took 3.14 s and Riso 40.26 s. The first moves a laptop into a rack. The
second turns the sun into an orange, with 72 distinct source pictures in
144 frames. Holding each drawing twice suits the print treatment. It
didn’t make this expensive texture cheap. These are different scenes.

This follow-up used direct skill reading and explicit commands. It did
not test fresh-session skill discovery, another host or model independence.
The initial and revised feed renders used a manual pipe before switching
to Node’s pipeline helper. All three sets matched byte for byte. Timings
are local observations. They exclude writing and review, and do not rank
engines or establish an ongoing price.
