# Clef priority rankings and the first ten hours of delivery

The [saved nine-candidate evaluation](../../src/data/composer-priority-evaluation.json)
ran at `2026-12-02T08:59:11.045Z` using rubric
`mission-2026-11-28.1-priorities-2026-12-02.1`. The comparison below covers the
ten hours from that timestamp through `2026-12-02T18:59:11.045Z`, exclusive.

| Ranking | Top three in rank order | Issues with a receipt | Live-verified revisions | Other deployed revisions |
| --- | --- | ---: | ---: | ---: |
| Deterministic GitHub baseline | [#1562], [#117], [#658] | 1 of 3 | 0 | 7 |
| Clef, original input | [#1432], [#658], [#117] | 2 of 3 | 1 | 18 |
| Clef, reversed input | [#1432], [#1562], [#1596] | 2 of 3 | 1 | 20 |

The two Clef top threes shared just [#1432]. They reached the same issue count
through different second issues. Both counted the same live-verified revision,
which shipped a public comparison of the saved Clef rankings. The only other
live-verified revision in the cohort shipped the public timing and usage figures
for [#970], ranked fourth by the original Clef run, fifth by the baseline and
sixth by the reversed run. Each verified journey was the public Clef trial.
[Ranking receipt][rank-release] · [Timing and usage receipt][usage-release]

| Candidate | Baseline rank | Original rank | Reversed rank | Live-verified revisions | Other deployed revisions |
| --- | ---: | ---: | ---: | ---: | ---: |
| [#1562] | 1 | 6 | 2 | 0 | 0 |
| [#117] | 2 | 3 | 4 | 0 | 0 |
| [#658] | 3 | 2 | 5 | 0 | 7 |
| [#663] | 4 | 8 | 7 | 0 | 0 |
| [#970] | 5 | 4 | 6 | 2 | 6 |
| [#1554] | 6 | 5 | 8 | 0 | 0 |
| [#1596] | 7 | 7 | 3 | 0 | 14 |
| [#1432] | 8 | 1 | 1 | 1 | 11 |
| [Bluesky film experiment][film] | 9 | 9 | 9 | — | — |

The fixed window contained 74 comments on the [release index][release-index].
Composer’s [receipt parser][parser] accepted 29 distinct release commits, all
confirmed as ancestors of `origin/main`. The first declaration in 22 receipts
linked to at least one of the eight ranked GitHub issues. Two of those receipts
declared `PRODUCTION_VERIFIED`. The other 20 declared `MERGED_TO_MAIN · deployed`.
Nineteen were labelled `signed-in check open`. The remaining receipt records
both the signed-in Decisions and scoped MCP replays as open. Each ranking counts
a release commit once across its top three. The candidate table counts it once per
explicit issue link. The Bluesky experiment has a post reference and falls
outside the issue-link join. Its scoped observations remain unknown here.

This measures delivery activity in a single session where the work and the
benchmark were already in progress. Owner preference, issue completion and
ranking accuracy remain unmeasured. For the held-out comparison in [#970],
collect the owner's rankings before showing model results and define the
release or acceptance outcomes before choosing the work.

## Reproduce the receipt window

Run `pnpm priorities:refresh --verify-receipt` on the
[saved revision][pinned-revision]. The public GitHub API supplies the source
comments. The timestamps below account for GitHub's whole-second precision.

```sh
gh api --paginate --slurp \
  'repos/loftwah/app-composer/issues/11/comments?per_page=100&since=2026-12-02T08%3A59%3A11Z' |
  jq '[.[][] | select(.created_at >= "2026-12-02T08:59:12Z" and .created_at <= "2026-12-02T18:59:11Z")]'
```

Apply `releaseReceipts` from the pinned source to the returned window. For each
count, join only the parser's explicit issue numbers and count distinct commit
SHA values. Check ancestry with `git merge-base --is-ancestor <sha> origin/main`.
The receipt verifier reports the saved two requests, 24,992 input tokens, zero
output tokens, 1,774 ms of request time and US$0.0009497 estimated cost. This
comparison ran offline against the saved rankings and made zero inference calls.

[#117]: https://github.com/loftwah/app-composer/issues/117
[#658]: https://github.com/loftwah/app-composer/issues/658
[#663]: https://github.com/loftwah/app-composer/issues/663
[#970]: https://github.com/loftwah/app-composer/issues/970
[#1432]: https://github.com/loftwah/app-composer/issues/1432
[#1554]: https://github.com/loftwah/app-composer/issues/1554
[#1562]: https://github.com/loftwah/app-composer/issues/1562
[#1596]: https://github.com/loftwah/app-composer/issues/1596
[film]: https://bsky.app/profile/loftwah.com/post/2sk6zrigkmikq
[release-index]: https://github.com/loftwah/app-composer/issues/11
[rank-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7352069887
[usage-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7352847710
[pinned-revision]: https://github.com/loftwah/app-composer/tree/30a1a4b565139fe60a19b6fd2fec2bd3852b13eb
[parser]: https://github.com/loftwah/app-composer/blob/30a1a4b565139fe60a19b6fd2fec2bd3852b13eb/src/lib/command-centre.ts#L733-L767
