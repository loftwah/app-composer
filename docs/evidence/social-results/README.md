# Save results from three social mini-apps

Use [This or That](https://maestro.loftwah.com/share/experiences/this-or-that), [21 Questions](https://maestro.loftwah.com/share/experiences/twenty-one-questions) or [Top Nine](https://maestro.loftwah.com/top-nine). Each now groups the primary save actions on the same material. **Solid controls** uses an opaque surface and persists across reload. The answer and board content stay in the formats that own them.

The signed-out browser replay selected, undid and finished the same This or That set. In 21 Questions it answered with a fictional sentence, skipped, went back and prepared the one-card result. In Top Nine it pasted nine fictional studio objects and downloaded the finished board. The real output was decoded independently at both sizes.

| Experience | 390 px | 1440 px | Replay |
| --- | --- | --- | --- |
| This or That | [Before](baseline-this-or-that-390.webp) · [Live](live-this-or-that-390.webp) · [Solid](solid-this-or-that-390.webp) | [Before](baseline-this-or-that-1440.webp) · [Live](live-this-or-that-1440.webp) | [Play, undo and save](this-or-that.webm) |
| 21 Questions | [Before](baseline-twenty-one-questions-390.webp) · [Live](live-twenty-one-questions-390.webp) · [Solid](solid-twenty-one-questions-390.webp) | [Before](baseline-twenty-one-questions-1440.webp) · [Live](live-twenty-one-questions-1440.webp) | [Answer, return and save](twenty-one-questions.webm) |
| Top Nine | [Before](baseline-top-nine-390.webp) · [Live](live-top-nine-390.webp) · [Solid](solid-top-nine-390.webp) | [Before](baseline-top-nine-1440.webp) · [Live](live-top-nine-1440.webp) | [Paste a list and save](top-nine.webm) |

| PNG | Exact bytes at 1080 × 1350 | Prior → live click to download at 390 px | Prior → live at 1440 px |
| --- | ---: | ---: | ---: |
| This or That | 116,505 | 95 → 119 ms | 88 → 70 ms |
| 21 Questions | 83,321 | 99 → 91 ms | 75 → 59 ms |
| Top Nine | 98,925 | 106 → 113 ms | 95 → 91 ms |

All six matched before/after SHA-256 comparisons were identical. The browser samples time the actual download after activating the controls. The live material computed 10 px blur, then none when Solid was selected. There was no horizontal overflow at either viewport. Eighty focused checks passed. [Runtime diff](https://github.com/loftwah/app-composer/pull/2078)

Production source `cfd2ddae8e421432ab14d85b7aca80537e9ed7cf`, Worker `c264c8e9-1f86-4675-8f59-22d455cb0121`, guarded release 78.8 s. The broader published-remix and device criteria stay open on [Social Play #1062](https://github.com/loftwah/app-composer/issues/1062).
