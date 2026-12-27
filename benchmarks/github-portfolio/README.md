# Can a visitor get from a repository to a working product?

On 20 December 2026, a signed-out visitor could follow [Media Studio’s README](https://github.com/loftwah/composer-media-studio/blob/7709d6ecb0afefe6e36cc77013bbfc1a7e324735/README.md) at 390 pixels wide, select **Try the sample**, make the image and download a 1,053,477-byte PNG at 1400 × 900. The [old link](https://github.com/loftwah/composer-media-studio/blob/34e214bbe1d16bb38fcdead3edfae4904309e72d/README.md) pointed to a missing repository path. [The repair](https://github.com/loftwah/composer-media-studio/pull/750) still works after further releases.

## What changed

[Rate My GitHub](https://www.ratemygithub.com/u/loftwah) showed 80.4, grade A, position 85 at 04:19 UTC on 20 December (15:19 Melbourne). It still identified the analysis as 30 November, rubric v2. The [earlier check](https://github.com/loftwah/app-composer/issues/1868#issuecomment-7424459295) showed the same score at position 79. Nobody requested a new rating in this check. A different position cannot establish that an edit helped.

The [frozen sample](../fixtures/github-portfolio-01.json) covers all twelve repository names on that public report. GitHub’s public repository fields showed six HTTPS homepages. The two most useful omissions had working apps and direct README links. Adding those destinations in GitHub About brought the count to eight. A signed-out desktop browser opened [Paperwork](https://paperwork.loftwah.com/) and [Launch Kit](https://composer-launch-kit.loftwah.workers.dev/) with HTTP 200. Two links changed. A website field may be unnecessary for a template or a profile. No other repositories were edited.

## How to score the evidence

Give a task one point for a directly observed success and zero for an observed failure. Leave unobserved tasks blank. Keep tasks separate so a public URL cannot compensate for a broken export.

| Task | Earlier | Latest | Evidence and confidence |
| --- | --- | --- | --- |
| Reach Studio images through the README | 0 | 1 | High. Compare the three pinned README links and hashes in the sample. |
| Produce a readable PNG from the sample | 1 | 1 | High. The [December check](https://github.com/loftwah/app-composer/issues/1869#issuecomment-7424459411) and this repeat agree on dimensions and bytes. Only the new check repeated the task this week. |
| Find Paperwork via About | 0 | 1 | High. GitHub returned an empty website, then the documented custom domain. |
| Find Launch Kit via About | 0 | 1 | High. The same check returned its documented Workers address. |

For maintenance, all twelve were public, non-fork and unarchived when sampled. Use the saved push dates only as evidence of activity. For security and contributor guidance, [Paperwork](https://github.com/loftwah/app-composer-paperwork/tree/5810ab8ded4cbdf720d9c4638a0b5a443867c16a) and [Launch Kit](https://github.com/loftwah/app-composer-launch-kit/tree/05f6b342da06b12967e93c84ac3bcbddbc45a97e) both had SECURITY.md and CONTRIBUTING.md. [Studio](https://github.com/loftwah/composer-media-studio/tree/7709d6ecb0afefe6e36cc77013bbfc1a7e324735) had image privacy tests and a deployment script but lacked those root guides. These observations establish only the presence of specific controls. Actual external contributions, repeat use and security effectiveness remain unknown.

The public grader valued conventional CI visibility. The task review gives credit for a repeatable download even where the grader saw no CI. That disagreement concerns what each measures. There is no second human review or estimate of inter-rater reliability.

## Repeat the comparison

Run from the repository root.

```sh
node benchmarks/runner.mjs --suite GITHUB-PORTFOLIO-01
gh api repos/loftwah/composer-media-studio --jq '[.homepage,.default_branch,.visibility]'
```

The two local replays took 1 ms each inside the suite, with identical check results, no inference, zero Workers AI calls and no incremental provider spend. The command replays evidence offline. For a fresh observation, check the analysis date first, record the public sample again, then follow each changed destination while signed out. Keep changes to the sample separate from changes to product behaviour.

The published weights give 74.65 before adjustment. The site rounds intermediate figures and reports 80.4. It puts S at 90. Its pipeline describes selecting recent non-forks, inspecting about 20 files per selected repository, grading each and adjusting the combined profile. It advertises one rating per account daily and estimates about US$0.25 of computation per profile. Exact model versions, revisions, adjustment rules, retention and permission to redistribute reports remain unverified. The leaderboard showed 46 pages. Neither the denominator for its percentile nor the number of unique people is established. [Zoral](https://zoral.ai/) promotes task automation. The rating site turns a result into a challenge and a share link. A useful adaptation would let a peer try a task and return a reproducible failure without exposing private repository data.

## Next decisions

1. Keep the two product links. Recheck after a domain move. The risk is a stale address and the check is cheap.
2. Review Studio’s contributor and reporting paths with its maintainers before adding new process. Compare [OpenSSF Scorecard](https://scorecard.dev/) for repository practices with [CHAOSS](https://chaoss.community/kb/metric-contributors/) for participation. Neither can tell whether a visitor exported an image.
3. At the next portfolio review, compare [GitHub traffic](https://docs.github.com/en/rest/metrics/traffic) over like periods only where authorised. Require a separate permitted product event for evidence of use. Keep the external score unchanged in the record until a comparable new analysis exists.

[Research](https://github.com/loftwah/app-composer/issues/1868) · [Implementation](https://github.com/loftwah/app-composer/issues/1869) · [Recorded checks](../results/github-portfolio-01.json)
