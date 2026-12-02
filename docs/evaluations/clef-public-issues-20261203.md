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

## Reproduce

The `--run-public-free` command reads the same eight public issues and prints
a separate JSON receipt. It uses the configured Composer Workers AI account
and stops when the free allocation check fails. A rerun uses the issue
revisions available at that time.

```sh
node --env-file=.env scripts/evaluate-composer-priorities.mjs --run-public-free
```

For the recorded run, the anonymous dry run first confirmed all eight public
input hashes. GitHub’s anonymous rate limit then interrupted collection.
The authenticated GitHub CLI confirmed that the repository was public and
re-read the same eight issues. Each title, body, state and label digest matched
the previously confirmed public input before the two requests ran.
