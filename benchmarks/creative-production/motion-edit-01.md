# Can I give the warning half a second longer?

Two 22-second cuts showed the same action in [Init](https://composer.loftwah.com/init). Replacing the form changes what you see. Saving changes what comes back when you reload. The revision changed the opening question and delayed the first view of the updated form by 12 frames. Every later cut and both tap sounds had to stay put.

**Keep the focus cue as an editing technique.** A short test exposed a tap marker visible before the tap. Starting the marker on the action fixed it. A lighter shade around the target kept more of the warning visible. The highlighted version made the save confirmation easier to locate in a blind comparison. The fine print was still small and the reload relied on the caption. This is one direction trial, with no human vote or audience finding.

## Replay the measurements

Open [MOTION-EDIT-01 in the suite catalogue](https://composer.loftwah.com/benchmarks/suites) or run the command below from the repository root. Retain the result JSON. Reopen it in the catalogue to compare another run. The four checks read [the measurements](motion-edit-01.json). They do not access, reconstruct or publish the films.

```sh
node benchmarks/runner.mjs --suite MOTION-EDIT-01 > motion-edit-result.json
```

Both edits used HyperFrames 0.10.70 on an Apple M4 Pro, 720 × 1280 at 24 fps. Each revision restored from a clean archive after a deliberately truncated copy failed. Both new exports matched the original revision files byte for byte.

- **Locked** — input hashes, six preview samples, 528 frames and identical decoded mono PCM. Tap cues start at frames 162 and 306.
- **Changed** — the opening runs through frame 71. Both cuts changed at frames 168–179. The second cut's ten-frame focus transition moved with the reveal, with measurable differences through frame 183.
- **Threshold** — mean absolute RGB difference over one level out of 255 per frame at 180 × 320. Outside the title and reveal including its transition, the largest frame mean was 0.228. Averages can hide small changes. Check the source and watch the cut too.
- **Controls** — the replay rejects a late tap, an unrelated cut shift, an extra changed range and the wrong recovered export. These validate the record. File digests alone cannot establish artistic quality.

For another film, lock the assets, cue frames and allowed transition length first. Preview the risky join before rendering the full cut. Keep the earlier version and recover a fresh copy before accepting the revision. Compare the real footage at the old and new cue plus the following cut.

## Decision for [#998](https://github.com/loftwah/app-composer/issues/998)

Keep [the existing production route](../../docs/video-production.md). The first cut used ordinary cuts and captions. The second used the [OpenMotion direction method](https://github.com/nexu-io/openmotion/blob/58fcfeb3ce6dfa1e4d78862e91b0676ad1aeb810/docs/motion-md.md) for the risky join and focus treatment. No OpenMotion runtime was installed. The four warm local renders took 4.0, 3.9, 4.0 and 4.5 seconds respectively. No inference provider, hosted render, credits or incremental purchases were used for these renders. Workstation cost was unmetered.

A separate local reconstruction in Remotion 4.0.542 used the same scene plan and captures. FFmpeg combined the 528 rendered frames with the selected cut's existing audio. The focus easing and type placement were rebuilt by hand. Keep the original project for editing. This was neither an automatic conversion nor a speed comparison. RAEA remains deferred pending an eligible runtime and clearance for the intended use. No engine or hosted execution path changes. The scoped edit belongs with [Studio feedback](https://github.com/loftwah/composer-media-studio/issues/482). No distribution or public film release follows from this check.
