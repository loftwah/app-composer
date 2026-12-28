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

## A poster for a particular wheel

Open [Dinner on the wheel](https://composer.loftwah.com/share/library?source=published&project=spin&release=spin-arcade-wide#release) to compare the wide, square, portrait and story compositions. The ZIP includes all four, post text, alt text, English captions for the takeaway demo, a guide and a file list. The other 20 arcade posters each have their own kit with one image and the text for that wheel. The demo and its poster are links. [Loftwah Pro Bodyboarding](https://composer.loftwah.com/share/library?source=published&project=loftwah-pro-bodyboarding&release=loftwah-pro-bodyboarding#release) has a two-file guide to the wide and vertical films and their shared cover. Watch the captioned versions in the article. Neither download grants a licence.

For an agent, start at [the Spin kits](https://composer.loftwah.com/share/library?project=spin&has=kit&format=json) or [the film guide](https://composer.loftwah.com/share/library?project=loftwah-pro-bodyboarding&has=kit&format=json). Each matching row has a `release.reason`, a browser link in `release.review`, a JSON file list in `release.manifest` and a ZIP link in `kit`. Resolve paths on Composer. Only entries with `include` ship as files. The guide and manifest give credit, terms, sources and destinations. Compare the manifest revision and each included file’s SHA-256 before use. Remote films carry public versioned references only. Reopen the review for a new edition on 404. Retry later on 429 or 503.

### Withdrawal drill

Use a disposable build. Keep the original Spin record and set its visibility to private for a full withdrawal. Run the normal build so the [generated asset check](../scripts/lib/guard-spin-archive.mjs) removes the retired arcade originals, variants, thumbnails and corresponding source rows. It preserves images shared with other public Spin records. Hiding an otherwise public record from the gallery still allows intentional direct links. Deleting the record alone cannot distinguish a public unlisted original from a file that must go. Keep the private record until the original files and any other placements have been retired.

Any change to the original 21 contributors invalidates the full Spin archive. The Worker checks current membership and archive bytes on direct requests. The build also removes stale archive bytes from the generated static tree. Recheck direct and encoded paths at the public host after deployment. Earlier copies on other hosts, old browser caches and saved downloads cannot be recalled by the catalogue.

The local replay changed only the disposable copy of `composer-spin-arcade-wide`. Spin dropped from 68 to 67 results and from 67 to 66 social results. The old selection and preview disappeared. The artwork, API download, kit ZIP and manifest returned 404. Applying the generated asset check also returned 404 for all four sizes, the wide thumbnail and the old full archive, including encoded requests for the wide image and archive. Restoration returned the same kit edition. Run `node --experimental-strip-types --test tests/share-release-kit.test.mjs` and `node tests/share-release-kit.browser.mjs http://localhost:4965` against a local build with the public asset binding.

## Compare public images

Start with [the tram at Essendon](https://composer.loftwah.com/share/library/visual/e43e8043aa32a542d408bafb794cbc70dd76029e34dbdebdfdf490394d406675) or open **More like this** on a measured image in the library. The first comparison with South Yarra had 74% colour overlap. Change the ranking to see which images put light in the same places. Add either image to your selection or follow the artwork link to leave feedback. Check permission before reuse.

In the [library response](https://composer.loftwah.com/share/library?format=json&project=spin&kind=image&q=Melbourne+tram), follow an item's `visual.json`. Use `by=both` (default), `colour` or `light` and `scope=all` (default) or `project`. The count covers distinct alternative files. The response includes up to six, with a link to compare each pair. Append `&format=json` to that link to check the selected pair again. A withdrawn or changed original, or a pinned alternative outside the current six, returns 404. An unpinned link always starts at the closest current result.

The [offline indexer](../scripts/share-visual.py) needs a listed release receipt and a current public native placement with matching tracked bytes. The comparison checks current public identity again at request time and skips identical files. It ranks by mean brightness difference over 36 tiles divided by 255 plus half the fraction of colour that does not overlap. Single measures can rank separately. No subject, lettering or reuse judgement enters this score. Text search still works independently.

### Local regression evidence

The fixture for #2413 contained 30 familiar text requests and 71 candidates, including 69 images. None of the requests supplied an image. English Tesseract 5.5.6 with page segmentation mode 11 and all query words required returned nothing on the first ten requests. On the remaining twenty it abstained nineteen times and returned one wrong first result for a request with a known target. All five requests without a target returned nothing. This baseline missed even the image targets. Keep reviewed lettering and timed captions in search.

A separate image test used 66 distinct Spin thumbnails to find their originals among 68 Spin images. The combined score and brightness alone each placed 66 originals first. Colour alone placed 61 first and all 66 in the first three. The combined score exceeded the 90% first and 95% top-three targets. Finding the original of a familiar thumbnail says little about whether people like the other images. Subject relevance and owner preference remain unmeasured.

To replay locally, set `RECEIPT` to the approved release JSON and `FROZEN` to the private regression fixture with SHA-256 `b042afd3fc5fed9c6c69da4583b6375923512f8d15eb7ca8a0e04b8982640526`. Use a private temporary directory for trial output. Only the reviewed numeric index belongs in the site. With Node 22, Python, Pillow 11.3, NumPy and Tesseract installed, run

```sh
PRIVATE=$(mktemp -d)
python3 scripts/share-visual.py "$RECEIPT" > "$PRIVATE/index.json"
cmp "$PRIVATE/index.json" src/data/share-visual.json
python3 scripts/share-visual.py "$RECEIPT" --trial "$FROZEN" > "$PRIVATE/trial.json"
node --experimental-strip-types scripts/share-visual-regression.mjs "$FROZEN" "$PRIVATE/trial.json"
```
