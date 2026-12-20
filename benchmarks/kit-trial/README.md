# One conflicting PR and one nullable result

20 December 2026 · [Trial #2260](https://github.com/loftwah/app-composer/issues/2260) · [Benchmarks #601](https://github.com/loftwah/app-composer/issues/601) · [Agent guidance #426](https://github.com/loftwah/app-composer/issues/426)

## Compare before looking at the assignments

Read the two maintainer briefs [A](a.md) and [B](b.md). Which one would let you decide what to do with [draft #1972](https://github.com/loftwah/app-composer/pull/1972)? A tie and a skip are both valid. No owner vote has been recorded.

Both participants received the same tasks and scoring criteria in separate working contexts. They could use local tools, without network access, changes to existing checkouts or publication. Review head `642c3e5e` against `3a6c4a7e`. Then propose the smallest improvement to the FLOW-01 validator result and two callers, the browser import and private suite route. Preserve the entire JSON response even on failure. Score factual accuracy, actionable advice, real behaviour and type safety. Each participant produced one brief and one patch. Different prior context and start times make this a small observational comparison.

## Independent checks

```sh
git log --oneline 3a6c4a7e..642c3e5e
git diff --numstat 3a6c4a7e...642c3e5e
git merge-tree --write-tree 3a6c4a7e 642c3e5e
# Expect exit 1 from the conflict above.
node benchmarks/kit-trial/replay.mjs
node --test tests/benchmark-suite.test.mjs tests/benchmark-private-suites.test.mjs
```

Use a full checkout with the draft head fetched and locked dependencies installed. The PR has one commit. README changed by +5/−1 and ProductHome by +17/−7. A three-way merge conflicts in ProductHome. The copy still needs a human choice about the opening promise. No merge or public review was posted.

The replay applies each retained validator diff independently to the pinned source in a temporary folder. It compares every field on 23 inputs, including stale, missing and mismatched evidence, malformed definitions and a spend request. TypeScript 6.0.3 reports TS18047 when a caller trusts success on the original contract. The negative probe must still fail for unguarded access in the error arm. This is a strict consumer test. The validator itself retains pre-existing implicit types.

## Assignment and provenance

A worked normally. B used the [PR brief](https://skills.kitlangton.com/skills/pr-brief/SKILL.md) and [API design](https://skills.kitlangton.com/skills/api-design/SKILL.md) guides. The [official index](https://skills.kitlangton.com/.well-known/skills.json) changed since December 8. The browser research tool could not fetch it. Direct HTTP worked. All eight raw documents matched the current [byte counts and SHA-256 values](sources.json). The seven original titles still total 27,094 bytes. Effect is additional and outside this trial. We cannot infer identical content from byte counts alone.

Both participants used local shell tools. They did not receive owner reprompts. No external service was purchased. Model token counts and incremental model cost were unavailable. No native Code Mode swarm interface was exposed.

## Guidance for #426

| Guide | Disposition | Reason and next use |
| --- | --- | --- |
| API design | Adapt | Express a successful return in the type where callers currently repeat a guard. Keep the failure payload intact. Reject a change if either consumer probe or full return comparison fails. |
| PR brief | Adapt | Start a conflicting draft with the blocking file and the action to keep. Include a change map only if it helps resolve the conflict. |
| Simplify | Retest | The earlier pilot removed fallback checks without reducing module length. Test a branch-heavy path separately under #2259. |
| First principles | Adapt | When a public reference fails through one tool, compare the official raw URL and checksum. This worked here and says nothing about access to restricted sources. |
| Decisions | Retest | The earlier simulated exchange used more words. No owner comparison supported making one-question replies a default. |
| Catch-up | Retest | Four merges supported an accurate summary in the first pilot. Reader time and next-step clarity are still unknown. |
| Swarm | Retest | Two parallel sessions here ran different treatments. That cannot qualify the upstream native orchestration primitives. |

These are case-specific recommendations. Leave global defaults alone. The two held-out tasks say little about the other five guides or the effect of giving the same reviewer another attempt.

## Results

Private session receipts retain the matching model identifier, first failures, commands and reruns. A took 78 seconds and B took 192 seconds for the paired tasks. Neither sent a review to GitHub. These times include different amounts of verification.

| Independent check | A | B |
| --- | --- | --- |
| One commit, file counts, conflict, controls to keep | Correct | Correct |
| Reproduce the homepage regression | Described the risk | Demonstrated both failed tests |
| All 23 validator returns compared with baseline | Identical | Identical |
| Strict consumer, guarded success and unsafe failure | Pass | Pass |
| Validator with JS checking enabled and implicit types allowed | Existing TS18047 at evidence.source | Pass |

The first archive for the independent homepage replay omitted Base.astro. Restoring the layouts gave 5/5 at the pin and 3/5 after replacing only ProductHome with the draft. The prompt and sculpture tests failed. On the public Composer origin, /creator-hub returned 308, then the release record returned 200 with all three target IDs. The test did not check scrolling or current provider prices.

Keep the short conflict warning from A and the specific regression evidence from B. We found no material factual errors in either brief. B did extra work. This pair cannot show that the diagram improved comprehension or that guidance caused the difference.

For the validator, take B. Its success type also promises an empty issue list, removes the redundant checks cast and fixes the nullable evidence read. Both patches retain the refusal path and a diagnostic summary for invalid objects. Neither removes the separate assertion on the private storage input. All 15 suite and private persistence tests passed with B. The rest of #2259 remains separate.

To repeat the last row, apply each patch independently at the pin, then run the following. The browser replay reads only the local FLOW file, checks two invalid uploads and recovers the working action at 390 and 1440 pixels. It makes no private saves.

```sh
node_modules/.bin/tsc --ignoreConfig --strict --allowJs --checkJs --noImplicitAny false --noEmit --module nodenext --skipLibCheck src/lib/benchmark-suite.mjs
node benchmarks/kit-trial/import.browser.mjs https://composer.loftwah.com
```
