# Studio Image Workbench comparison

The task is to inspect a finished 512 × 512 square and choose to download or revise. All views use the published Workshop manifesto and the same result from the signed-out replay. The live baseline is Studio `608aa65d`, captured with the result ready. [Use the real Image Workbench](https://media.loftwah.com/tools/images) · [Open the interactive studies](workbench-study.html) · [Owning issue](https://github.com/loftwah/composer-media-studio/issues/183).

| Direction | Hypothesis | Desktop | Phone |
| --- | --- | --- | --- |
| Current | Keep the released side-by-side source and result, actual pixels, and export row. | [Capture](captures/current-1440.webp) | [Capture](captures/current-390.webp) |
| A · Image-led pair | Show before and after first, then correction and export. | [Capture](captures/a-1440.webp) | [Capture](captures/a-390.webp) |
| B · Docked inspector | Keep picture and correction side by side on desktop. | [Capture](captures/b-1440.webp) | [Capture](captures/b-390.webp) |
| C · Three steps | Focus on inspection and export once the crop is done. | [Capture](captures/c-1440.webp) | [Capture](captures/c-390.webp) |
| D · Wipe comparison | Use one square frame with a source/output divider. | [Capture](captures/d-1440.webp) | [Capture](captures/d-390.webp) |
| E · Output receipt first | Lead with actual dimensions and download. | [Capture](captures/e-1440.webp) | [Capture](captures/e-390.webp) |
| F · Working-image tray | Select original or corrected item in one large viewer. | [Capture](captures/f-1440.webp) | [Capture](captures/f-390.webp) |
| G · Correction-first canvas | Keep correction above a result-led canvas and source proof. | [Capture](captures/g-1440.webp) | [Capture](captures/g-390.webp) |
| H · Full-width switch | Toggle the original or output into the full phone preview width. | [Capture](captures/h-1440.webp) | [Capture](captures/h-390.webp) |

[The raw Clef results](clef-review.json) preserve the mapping, question text, scores, usage, original capture hashes and finalist order. Clef ran three groups and two finalist rounds per viewport, using at most four images in each request. The ten visual calls used 33,972 input tokens.

On phone, H led task, character and continuity in both finalist orders. A led content and feasibility. The final phone grouping preferred H’s single large image and A’s clear controls as separate contributions. Desktop picked C for content, feasibility, continuity and character in both orders. Task preference changed from C to G when order reversed. The phone switch takes the bounded improvement while the existing desktop comparison stays in use.

The studies simulate editing, saving and export. The released workbench is the only view in this set that independently proved an output file from the selected settings. The real phone refinement uses the existing data, result and export paths, with Original and Output as explicit keyboard-operable choices. The [production phone follow-up](https://github.com/loftwah/composer-media-studio/pull/720) retained the two verified PNG outputs. The download entry moved from 2,523 to 2,134 vertical CSS pixels in the 390-pixel replay. Owner preference and physical-phone behaviour remain open.
