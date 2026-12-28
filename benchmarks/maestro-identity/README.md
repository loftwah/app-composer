# Maestro at 16 pixels

[Compare the marks](https://composer.loftwah.com/benchmarks/maestro-identity) or open [the original logo question](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=maestro-brand-logo) as the owner. The saved [cases](cases.json) and [answers](results.json) are independent of owner responses.

## Decision

Keep human review. The same original artwork and thumbnails produced two different answers on each of the logo questions. Letterpress led on musical character in the first order and Accent in reverse. Downbeat led on the small silhouette in the first order and Accent in reverse. The numbered candidates concealed their names in the question. The artwork still contained its original lettering. Position numbers and option order reversed with the images. This comparison cannot isolate the cause of the change.

Both 32-image runs recognised the blocks or building machine across the collection. Both missed the fact that every original had a counterpart. Each run contained 16 compositions and 16 real thumbnails. Image files were supplied separately. The [model can resize them](https://developers.cloudflare.com/workers-ai/models/clef-2/) before evaluation.

The independent 12-image run included the live Ink mark, rendered from its public SVG at 512 px, and eleven original studies. It identified 10 of 12 images against the frozen descriptions. It assigned Letterpress to the baton banner and Accent to the enamel badge. It made no abstentions. A fixed single-label guess could match one of twelve. The model’s highest probability described its selected answer. It did not establish correctness. This small, deliberately mixed set cannot establish reliability for other collections.

The orange historical reference led both logo questions in the smaller set. That set also included attribution prompts with descriptions, so it cannot settle the 32-image comparison. Cue and Octave arrived after the freeze. Neither entered these requests. The 16, 32 and 48 px measurements use the supplied source images and a separate pixel calculation. They measure contrast against the tile and the area lost to a circle. No participant recognition test or accessibility certification took place.

## Replay without inference

From a checkout with the locked dependencies, run the following commands.

```sh
node --experimental-strip-types scripts/evaluate-maestro-identity.mjs
node --test tests/maestro-identity.test.mjs
```

The first command reconstructs the three requests locally and checks them against the frozen inputs. The tests check the hashes, counterbalanced positions, selected answers, pixel counts, free allowance checks and failed responses. The historical public collection and Ink matched the [release on both sides of the source check](https://github.com/loftwah/app-composer/commit/d45d329a74109f13e354e559834b90a102c938d3). The checked Git inputs at fbc64b37 were identical. Source ownership and Share reuse terms stay with the original records. No private captures or owner responses were sent.

The [freeze](https://github.com/loftwah/app-composer/commit/da16d47d9d4874892f8a61179936ad4fc75f0e35) preceded inference. Only the explicitly invoked free run contacts Workers AI. It refuses to overwrite results, checks the account and remaining allocation before each request and reserves the full 65,536-token context per attempt. The cumulative reservation was 4,290 neurons, with 1,000 neurons of headroom against the free allocation. Replaying the page or the tests makes no model calls.

The [Workers AI REST](https://developers.cloudflare.com/workers-ai/concepts/decision-models/) requests returned HTTP 200 three times without retry. Total reported input was 53,601 tokens. Applying the [published rate](https://developers.cloudflare.com/workers-ai/platform/pricing/) gives 1,169.47 estimated neurons, or US$0.01286 before the free allowance. There is no separate billing receipt or per-question allocation. The median was 3,308 ms and nearest-rank p95 was 3,530 ms, including network and response parsing. These results do not qualify the Worker binding, earlier Clef models, broader routing workloads or a replacement for the original owner question.
