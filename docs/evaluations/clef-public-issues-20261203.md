# Clef Flash on eight public Composer issues

The trial ended at 21:40 UTC on 2 December 2026, 08:40 AEDT on
3 December. Clef Flash scored eight public issues under rubric
`mission-2026-11-28.1-priorities-2026-12-02.2`. Both requests used the same
issue inputs, once in the original order and once reversed. The deterministic
baseline sorted priority prefixes and then issue numbers. [Saved run](clef-public-issues-20261203.json)

| Comparison | Candidate pairs in the same order | Shared top three |
| --- | ---: | ---: |
| Baseline and original | 12 of 28 | 1 of 3 |
| Baseline and reversed | 13 of 28 | 1 of 3 |
| Original and reversed | 21 of 28 | 1 of 3 |

Both model orders ranked the [priority review issue](https://github.com/loftwah/app-composer/issues/1432)
first. The [admin usability incident](https://github.com/loftwah/app-composer/issues/1562)
moved from sixth in the original order to second in the reversed order. The
ranking remains sensitive to input order. The receipt's `confidence` field
records Clef's confidence in its evidence-status choice. Calibration and
owner-rated ranking accuracy remain unmeasured. [Cloudflare’s decision model documentation](https://developers.cloudflare.com/workers-ai/concepts/decision-models/)

The two requests took 626 ms and 619 ms and used 22,372 input tokens in total.
Estimated list cost is US$0.00085014. The run checked remaining free allocation
before each request. Billed cost is unknown. [Cloudflare’s Clef Flash documentation](https://developers.cloudflare.com/workers-ai/models/clef-flash/)

The public trial uses a different cohort from the [earlier mixed trial](clef-priority-outcomes-20261202.md).
The mixed trial’s Bluesky observation remains a separate scoped read. The
different cohorts prevent attributing a difference between the trials to the
rubric alone.

## Repeat with identical inputs

At 09:02 AEDT on 3 December (22:02 UTC on 2 December), we repeated both
requests through the same Clef Flash model selector. The runner checked
the SHA-256 of the full request before each call. Both matched their original
request, including the rubric, issue inputs, questions and order.
[Repeat run](clef-public-issues-repeat-20261203.json)

| Comparison | Candidate pairs in the same order | Shared top three |
| --- | ---: | ---: |
| Original input, first run and repeat | 27 of 28 | 3 of 3 |
| Reversed input, first run and repeat | 27 of 28 | 3 of 3 |
| Original and reversed, first round | 21 of 28 | 1 of 3 |
| Original and reversed, second round | 19 of 28 | 1 of 3 |

All four results ranked [the priority review issue](https://github.com/loftwah/app-composer/issues/1432)
first. The two exact-input repeats each swapped one candidate pair. Across
these four requests, changing the input order coincided with more ranking
changes than repeating the same input. The rounds were about 22 minutes
apart. General repeatability, the provider's underlying model revision and
owner-rated accuracy remain unmeasured.

The repeat took 857 ms and 616 ms and used 22,372 input tokens. Its estimated
list cost was US$0.00085014. [Machine-readable comparison](https://composer.loftwah.com/benchmarks/clef-public-issues/repeatability.json)

## Reproduce

The `--run-public-free` command reads the same eight public issues and prints
a separate JSON receipt. It uses the configured Composer Workers AI account
and stops when the free allocation check fails. A rerun uses the issue
revisions available at that time.

For an exact-input repeat, compare the SHA-256 of each request built by
`makePayload` with the saved `runs[].inputHash` before dispatch. The hash
covers the JSON serialized by the evaluator.

```sh
node --env-file=.env scripts/evaluate-composer-priorities.mjs --run-public-free
```

For the recorded run, the anonymous dry run first confirmed all eight public
input hashes. GitHub’s anonymous rate limit then interrupted collection.
The authenticated GitHub CLI confirmed that the repository was public and
re-read the same eight issues. Each title, body, state and label digest matched
the previously confirmed public input before the two requests ran.
