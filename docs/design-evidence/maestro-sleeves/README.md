# Which mark survives the small print?

Open [Sleeve studio](https://maestro.loftwah.com/share/compare/identity) and try the same name on two sleeves. Start with a 16 px tab, a 56 px round profile and a 28 px navigation mark. Then check the sleeve at full size. The navigation links work. **Try a beat** plays three short pulses on the profiles. Reduced motion gives a stationary outline.

## Design review

[The Conductor](https://www.pentagram.com/work/the-conductor) uses the movement of a baton to shape lettering. [The Cleveland Orchestra](https://www.pentagram.com/work/the-cleveland-orchestra) finds musical character in a family of typefaces. Those references suggested two different questions. Can a pause belong to a letter? Can a group of shapes read as one initial? The drawing and sleeve geometry here are original.

- [Cue](../../../public/brand/studies/cue.svg) holds a dot just above the final stroke. The [first drawing](cue-first.svg) crowded the dot against the M and the outer edge of the circular crop. Moving the beat inward and lowering the shoulder opened a gap. The dot remains the first detail to check at tab size.
- [Octave](../../../public/brand/studies/octave.svg) groups five pipes into one M. The outer pipes give the profile a bold outline. The inner gaps narrow to half a pixel in the tab. Check the small mark before choosing the striking large one.
- [Ink](../../../public/brand/maestro-ink.svg) keeps the route from two blocks to one visible on a white or graphite surface. It is the live comparison. The orange tile keeps its original December ID and [record](https://maestro.loftwah.com/share/artwork/maestro-brand-current-mark).

First pressing puts the mark on the centre label of a grooved record. Echo chamber wraps it in rotated ellipses. Brass section fans out from the centre. Swap the paper before settling on a direction. Silver exposes fine edges that disappear against Midnight. On phones the first layout placed the artwork below the lettering controls. Moving the prints directly below the marks put both sleeves in the first screen at 320 and 390 CSS pixels. The lettering controls now jump back to that pair. The [type scale guidance](https://design-system.service.gov.uk/styles/type-scale/) informed the separate check for small control labels.

[Evaluations](https://maestro.loftwah.com/benchmarks/maestro-identity) covers Ink and the five historical marks. Cue and Octave have no ranking in that comparison. The [private December question](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=maestro-brand-logo) keeps its original choices. No personal preference, name clearance, publishing permission or change of live identity follows from this kit.

## Files and recovery

The [renderer](../../../src/lib/identity-kit.mjs) stores a SHA-256 for each vector and reads the [historical preview hashes](../../../src/data/maestro-brand-captures.json). Every export checks the chosen file against its digest. The SVG includes the mark, engraving, lettering, credit, rights status and versioned settings. An external editor can adjust the vector layers. The five archival 480 px images remain raster. Keep the downloaded file unchanged for reopening here. Browser fonts can vary.

An agent can use the same functions locally. Pass `source` a copy of `defaults` with the chosen values and a reader for the selected file under `public`. Pass the SVG text and the same reader to `reopen`. Only the original, reproducible file is accepted. No imported markup is mounted. Downloading cannot prove that a file was kept, so it leaves the replacement guard on. Saving a browser draft is explicit and shares the chosen device profile. Erasing a draft removes its stored copy. Close the tab to discard the working copy.

## Reproduce the comparison

Run these from the repository root with a local server. The browser test uses a new context. Add `--capture` to write screenshots into the current directory. Screenshots contain the public defaults only.

```sh
node --test tests/identity-kit.test.mjs
node docs/design-evidence/maestro-sleeves/check.mjs http://127.0.0.1:4924
pnpm test:panels http://127.0.0.1:4924 /share '/share?tag=maestro-brand' /share/compare/identity
```

All 48 mark, paper and artwork combinations reopened. Chromium and WebKit restored a saved draft after reload, kept a correction when replacement was cancelled and erased the saved copy. The panel check passed on 22 routes at four widths in both themes. These were browser checks. Physical devices remain unverified.

| Local capture | SHA-256 |
| --- | --- |
| [320 · Brass section](sleeve-320.png) | `0b176f287e3e9d58a3bc39d5af7f7135d0b7de469eb25031905df0d8f3cf7526` |
| [390 · First pressing](sleeve-390.png) | `285c6cac1c89ec04b1d48c7c3dc108f9d8ede4e3eefe04ecaf721522c1c8d174` |
| [1440 · Echo chamber](sleeve-1440.png) | `859c98ff605fda39f60fdfc653f7b33446e5620290981ff2ceffa4323bde5255` |
