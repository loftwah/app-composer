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
the SHA-256 of the request body before each call. Both matched their original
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

## Release receipts after the repeat

The 45-minute sample covers receipts posted after `2026-12-02T22:02:27.203Z`
through `2026-12-02T22:47:27.203Z`. All six comments on the
[release index](https://github.com/loftwah/app-composer/issues/11) in this window
matched the [receipt parser](https://github.com/loftwah/app-composer/blob/4779688b85cccfacd28954f374526c8fb6d6c60a/src/lib/command-centre.ts#L750),
and all six commits were ancestors of `main`. Coverage counts distinct ranked
issues explicitly linked in those receipts. [Captured receipts](clef-public-issues-outcomes-20261203.json)

| Saved ranking | Top three with a receipt | Top three with a live-verification receipt | Top three with a receipt after excluding benchmark work |
| --- | ---: | ---: | ---: |
| GitHub baseline | 1 of 3 | 0 of 3 | 1 of 3 |
| Clef original order, both rounds | 3 of 3 | 1 of 3 | 1 of 3 |
| Clef reversed order, both rounds | 2 of 3 | 0 of 3 | 1 of 3 |

The [public repeat](https://github.com/loftwah/app-composer/issues/11#issuecomment-7360242982)
and [its addition to Decisions](https://github.com/loftwah/app-composer/issues/11#issuecomment-7361080385)
are benchmark work. Excluding them leaves the same
[weekly Inbox deployment](https://github.com/loftwah/app-composer/issues/11#issuecomment-7360924934)
for every top three. It links to Inbox and Project Understanding, and its
signed-in check remains open. The three remaining receipts concern the Pub Test,
outside this eight-issue cohort.

The sample measures documented delivery from an active session. It leaves
causal impact, owner acceptance and independently judged ranking accuracy
unknown. No new inference was run for this comparison.

## Following 75 minutes

A second, retrospective window completes the first two hours after the
repeat. It starts just after `2026-12-02T22:47:27.203Z` and ends at
`2026-12-03T00:02:27.203Z`. Eight release-index comments fell in the
window. Seven were deployment receipts whose sources were ancestors of
`main`. One concerned release tooling and made no deployment claim.
[Captured follow-up receipts](clef-public-issues-later-outcomes-20261203.json)

| Saved ranking | Top three with a receipt | Top three with a live-verification receipt | Top three with a receipt after excluding benchmark work |
| --- | ---: | ---: | ---: |
| GitHub baseline | 1 of 3 | 0 of 3 | 1 of 3 |
| Clef original order, both rounds | 3 of 3 | 1 of 3 | 2 of 3 |
| Clef reversed order, both rounds | 2 of 3 | 0 of 3 | 2 of 3 |

[Publishing the first coverage sample](https://github.com/loftwah/app-composer/issues/11#issuecomment-7361419849)
is benchmark work. After excluding it, three receipts about Project
Understanding support the later-window match. All three report a deployment
with the signed-in check open. The other three deployment receipts concern
the Pub Test outside the cohort. Clef's higher coverage in the later window
and the tie in the earlier window describe one active delivery session.
Independent judgement, owner acceptance and causal effect remain unknown.
[Compare both samples](https://composer.loftwah.com/benchmarks/clef-public-issues/repeatability.json)

## Average both input orders

We gave the original and reversed input orders equal weight within each round.
The first round placed #1432 and #117 inside the shortlist, then tied #970,
#1562 and #1596 for the last place. The repeat's three issues were #1432, #117
and #970. #1432 came first in both rounds.

| Averaged ranking | First 45-minute window | Following 75-minute window |
| --- | ---: | ---: |
| First round, keeping the tie | 1–2 of 3 | 2–3 of 3 |
| Repeat | 1 of 3 | 2 of 3 |

The ranges include every possible choice for the tied place. They count
recorded release receipts and exclude benchmark work. The calculation is
retrospective and used no new inference. Owner-rated accuracy and any effect
of choosing this ranking remain unknown.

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
