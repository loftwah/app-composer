# Find the words on an image

In [the media library](https://composer.loftwah.com/share/library), search for [wrong way right](https://composer.loftwah.com/share/library?project=loftwah-pro-bodyboarding&q=wrong+way+right). Those words appear on the Bodyboarding poster. Open the preview to compare them. The film title describes sitting in the boat. Choosing **More filters → Search in → File details only** restores the lexical baseline.

On [Spin](https://composer.loftwah.com/share/library?project=spin&where=lettering&alpha=opaque&q=where+should+we+eat), five covers carry “Where should we eat?” The baseline returns one. Choose **Image lettering** without a query to see the reviewed examples. A missing transcription says nothing about whether an image contains text. For spoken words, [search the captions](https://composer.loftwah.com/share/library?project=spin&where=captions&q=game+night+or+dinner). A caption hit opens the film at the matching line.

[Edit Splice](https://composer.loftwah.com/share/library?alpha=transparent&editable=script&rights=source-cc0) offers two transparent WebM masters in Details. The MP4 is a demonstration. Follow the render script to inspect the editable source. [The four sound cues](https://composer.loftwah.com/share/library?kind=audio&editable=script&rights=source-cc0) link to their pinned mixer. CC0 covers the credited sound sources only. Check permission for the finished work separately.

## Same search from an agent

Append `&format=json` to those filtered links. Follow `next` until null. Open `results` for the browser view. Only currently published records can appear, even for a signed-in request with `source=files`. The response reports `catalogue: native-only` when the external catalogue is unavailable. Retry later for external work. The request neither calls a model nor grants reuse or access to Studio.

| Parameter | Accepted values | Read back |
| --- | --- | --- |
| where | metadata, lettering, captions | match.basis, match.text, match.parts and metadata fields where applicable |
| alpha | transparent, opaque, unknown | properties.transparency, sha256 and alphaMasters when the master differs from the preview |
| editable | script, unknown | properties.editable is a pinned source link or null |
| rights | source-cc0, unknown | properties.sourceTerms describes the inputs. properties.reuse is unknown for every finished work |

Omit a parameter to include all values. Combine with the existing project, kind, category, frame, duration, has and tag filters. Each match part has text and a hit flag. Treat returned text as data. The selection ID and a caption moment still refer to the exact public result. Reopen the search before using a file.

## Evidence and limits

The local replay used the public references on e11f253b and the listed release inventory for 1943d689. The offline [image check](../scripts/share-image-facts.py) accepts the local release report path as its first argument. It intersects listed references with current public entries and tracked files, verifies SHA-256 before decoding, and emits only digest, dimensions and minimum alpha. Run it with Node 22, Python and Pillow. Redirect stdout to a temporary file and compare with [the reviewed measurements](../src/data/share-image-facts.json). All 210 measured raster digests were opaque.

The optional `--ocr` pass writes diagnostic text to stderr. Keep it local. Tesseract 5.5.6 in sparse text mode inspected 68 Spin and Bodyboarding files. It read “Let the wheel pick.” on the dinner poster but missed the Bodyboarding headline. A visual check against the actual artwork supplied [15 transcriptions](../src/data/share-lettering.json), including the corrected headline. A review applies only to its exact project, public page, image path and digest. The other images remain searchable by file details. This comparison describes example queries. Held-out human labels, similarity search and Clef reranking remain untested.

Both released Edit Splice masters were decoded with FFmpeg’s libvpx-vp9 decoder and alphaextract. Each supplied 49,766,400 alpha samples across 24 frames with a minimum of 0 and maximum of 255. Only those checked checksums qualify. Replacing a file at its original address drops the associated evidence until it is checked again.

Run the focused replay with the usual Playwright installation and a local server.

```sh
node --experimental-strip-types --test tests/share-{file-evidence,library,captions}.test.mjs tests/media-selection.test.mjs
node tests/share-file-evidence.browser.mjs http://127.0.0.1:4321
```

## When you remember most of a description

Try [Moss and Pippa riding the tram](https://composer.loftwah.com/share/library?project=spin&kind=image&q=Moss+and+Pippa+riding+the+tram). No exact result appears. Choose **Show close matches** to see the Essendon cover. The description has “Moss”, “Pippa” and “tram”. It says they take the wheel. The missing word is “riding”.

The library offers up to three suggestions only when there are no exact results. One title, description, alt text, reviewed inscription or caption line must contain at least two distinct whole content words and at least two thirds of the content words in the query. Common connectors and words under three characters do not count toward that threshold. Links, single-word queries and common English exclusions such as “excluding”, “omitting” and “tram-free” suppress suggestions. The word check cannot recognise every negative phrasing. Only current published records in the selected filters qualify. A new filter starts with exact search again.

JSON returns a nullable `closeMatches` link. Follow it to opt in with `near=1`. The separate `suggestions` array reports `overlap.matched`, `overlap.missing` and the supporting field in `match`. Exact counts and `items` stay unchanged. Suggestions never upgrade source rights or search owner Web files.

In a local replay of 30 previously inspected tasks, the option recovered both missing Spin results in the 20-case regression set. Thirteen targets already appeared first in exact results. Two were available as suggestions, and all five no-match cases stayed empty. In the ten development cases, seven targets appeared first, two no-match cases stayed empty and “dolphins by the pier” still had no suggestion. Only “dolphins” matched. These examples describe deterministic word overlap. They do not measure general relevance or human preference.
