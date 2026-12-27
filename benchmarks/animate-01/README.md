# Animate pilot · A live address

This is a 15-second App Composer research film with two distinct 16:9 cuts and
a separately composed 9:16 Signal cut. All variants use the checked public
product captures in `source/`, the same 30 fps beat sheet and the same score.

- Upstream Animate 0.4.0, MIT, commit
  `7e5eb56feb2dd573f890e1b7b34748af43d58263`. Use a reviewed copy from
  [the pinned upstream tree](https://github.com/cth9191/animate/tree/7e5eb56feb2dd573f890e1b7b34748af43d58263).
  The renderer ran in an offline scratch sandbox with owner files inaccessible.
- Node 24.22.3, Playwright 1.66.0-alpha-2026-11-18, Chromium 159.0.8154.6,
  FFmpeg 9.0.2, macOS arm64. Supply Playwright through an existing, compatible
  environment. No install is performed by these scripts.
- The two captures came from public App Composer pages at the recorded
  revisions. App Composer includes the bundled Space Grotesk and its
  [OFL notice](../../public/resources/v1/fonts/OFL.txt). The score is original
  synthesized PCM with no providers, voices or imported tracks.

From this directory, in an owned scratch location, copy `source/` and the
repository's `public/resources/v1/fonts/SpaceGrotesk.ttf` into the scratch
`source/` directory. Use the exact frozen PNGs for the measured comparison.
`capture.mjs` refreshes the PNGs from the current public sites and therefore
starts a new comparison with different evidence.

```sh
cd source
python3 embed.py
python3 score.py
# Set ANIMATE_RUNNER to tools/export.mjs in the reviewed Animate skill directory.
sh render.sh ticket
sh render.sh signal
sh render.sh portrait
node compare-frames.mjs
```

Optional `ANIMATE_NODE` selects the exact Node executable. The render script
uses macOS `time -l`, removes its frame sequence after each successful render,
and leaves a clip, contact strip and time log in `outputs/`. The asset embedding
keeps the HTML local and prevents file-origin pixels from tainting the Canvas.
The original PNGs and typography remain separate editable inputs.

For the title-only check, `compare-frames.mjs` opens the artwork twice with the
same inputs, changes only the first title by URL parameter, and checks all 450
source frame hashes. The render clocks exclude product capture, asset
embedding, writing the score, authoring and final audio muxing.

[Play the published film](https://composer.loftwah.com/articles/rebuild-a-tiny-film)
· [Machine-readable measurements](../../public/benchmarks/animate-01/results.json)

## Remotion comparison

`source/remotion/index.tsx` is the editable alternate timeline. Use the
[existing Remotion 4.0.506 workspace](https://github.com/loftwah/media-studio-showcase-video/tree/f77dc8bd7ea8061f393ade35cddd7e36fc7e2ee4)
with the same captured images and font, in an owned scratch directory. Put
`ready.png`, `hello.png`, `SpaceGrotesk.ttf` and the generated `score.wav`
in its `public/` directory. The public evidence names the browser build used.

```sh
./node_modules/.bin/remotion render src/index.tsx ComposerFilm picture.mp4 --public-dir=public --concurrency=2 --codec=h264 --crf=14 --pixel-format=yuv420p --image-format=png
ffmpeg -i public/score.wav -af 'loudnorm=I=-16:TP=-2:LRA=9' -c:a aac -b:a 160k -ar 48000 -t 15 score.m4a
ffmpeg -i picture.mp4 -i score.m4a -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart remotion.mp4
```

Use the same mastered AAC for the other cuts when comparing exact decoded
audio. The explicit stream mapping avoids retaining the silent track that
the Remotion picture export contains.

## Show the check

[Open the storyboard and style comparison](feed.md) ·
[Use the brief in Media Studio](https://github.com/loftwah/composer-media-studio/blob/main/docs/recipes/show-the-check.json)

Use a fresh scratch copy of `source/` with the font as above. For this run
use local Chrome, Playwright resolvable from Node and FFmpeg on PATH.
The check streams frames directly to FFmpeg. No upstream checkout is
needed for these four exports.

```sh
python3 embed.py
python3 score.py --stems
node check-feed.mjs
for f in outputs/*.mp4; do
  ffmpeg -v error -i "$f" -vf "select='eq(n,45)+eq(n,195)+eq(n,375)',scale=390:-2,tile=3x1" -frames:v 1 "$f.jpg"
done
```

Open `picture.html?format=4:5` or `picture.html?format=1:1` for a standalone
offline picture proof. Call `renderFrame(11.2)` in the browser console to
see the match. Add `&receipt=original` to compare. For playback use the
MP4s. The source makes `score.wav`, `bed.wav` and `melody.wav`. The original
[three caption cues](../../public/benchmarks/animate-01/captions.vtt) use
the same cut times. Keep them as a separate track so the player can
position them around its controls.

For a clean check repeat in a second fresh copy and run
`diff -qr first/outputs second/outputs` before generating contact sheets.
Each JSON file contains 450 PNG hashes in frame order. The checker
compares every frame before encoding so compression cannot disguise an
unintended change. [Measured results](feed-results.json)
