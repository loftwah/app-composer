# One set of Pangram results, two pass rates

The 25%-AI cohort gives a simple demonstration of why humanizer percentages need a definition. We reran two scoring rules over the saved Pangram 4.1 receipts. **All 17 passages met the rule “at least half of the text estimated Human.” All 17 had a native Mixed verdict.** The inputs, provider and scores were identical between the two counts. This is a retrospective analysis of the frozen 140-word mixture test. [Fixed-length study](stress-test-2.md) · [Model card](https://www.pangram.com/research/model-card/pangram-4-1)

| Words from the AI draft | Submissions | Native Human | Estimated Human share ≥ 50% | Mixed verdicts included in the ≥ 50% count |
| ---: | ---: | ---: | ---: | ---: |
| 0% | 17 | 17 | 17 | 0 |
| 10% | 17 | 10 | 17 | 7 |
| 25% | 17 | 0 | 17 | 17 |
| 50% | 17 | 0 | 7 | 7 |
| 75% | 17 | 0 | 0 | 0 |
| 90% | 17 | 0 | 0 | 0 |
| 100% | 17 | 0 | 0 | 0 |

Across the **85 mixtures**, the two rules counted **10 versus 41**, a difference of 31 existing Mixed verdicts. The same 17 source families repeat at each dose. The estimated Human share describes a portion of the passage according to Pangram. It is a different field from the document verdict. The majority cutoff is an illustration. The research pack described it as HumanizerBench’s rule, but the published v1.3.0 methodology averages continuous scores from six detectors and uses `fraction_human` as its Pangram input. This replay shows the effect of our illustrative cutoff on constructed mixtures. No detector calls or new charges were needed. [Frozen submissions](stress-dose-corpus.json) · [Saved responses](stress-evidence.json) · [HumanizerBench scoring methodology](https://humanizerbench.com/methodology/)

Reproduce from the repository root with `node benchmarks/authorship/editorial-endpoint-replay.mjs`. The replay checks every submitted text against the corpus and receipt hashes before counting.

## What the new research changes

- **Human editing is worth testing on material like ours.** Beemo found expert edits changed detectability on its benchmark. That result belongs to its detector configurations and editing tasks. Baumler and colleagues found post-editing made drafts stylistically closer to participants’ writing on their measure, yet a gap to unassisted writing remained. Neither study settles what genuine human edits do to Pangram 4.1 on Loftwah articles and scripts. [Beemo](https://aclanthology.org/2025.naacl-long.357/) · [Personal-style post-editing study](https://aclanthology.org/2026.acl-long.2030/)
- **Historical misses depend on the rule.** Epoch AI’s Pangram 3.3.2 style-imitation result was 18 wholly Human verdicts in 297 generated passages. Counting Mixed as a miss increased that to 30 in 297. Use the raw counts and model version. Treat the vendor benchmark scores in the pack as results for their own inputs, endpoints and weighting. [Epoch AI analysis](https://epoch.ai/data-insights/ai-detectors-false-negatives)
- **Our original rewrite result is narrow.** Nine eligible edits of AI drafts stayed AI, but only four AI parents yielded both editing treatments. All four complete parents came from Artemis. Five archival human parents yielded both treatments, and both edits of each returned Mixed. The larger study retained the eleven length exclusions. It has no blinded human quality ratings yet. [Paired source groups](stress-editorial-pairs.json) · [All attempt and exclusion counts](stress-editorial-summary.json)

## Run the reader test first

Start with the saved complete triples. There are nine original passages with both rewrites available, from seven underlying source families. Readers see the original and both edits in balanced orders with the model, editing instruction and detector score withheld. Ask which they would keep reading, allow a tie or none, and ask for the line that decided it. A separate fact-checker sees the sources and compares dates, numbers, names, quotations and the strength of the claims. Record those judgments before revealing the detector result. Report the excluded rewrites and group related texts by the source family. This first pass asks whether the **existing editorial methods** improved the reading experience. It cannot establish how well a human can rewrite an AI draft.

For a fresh **human-editing pilot**, use 12 new source briefs. Start with six short articles and six spoken scripts. Each brief gets the same source facts and a 180–260 word target. Freeze the briefs, style guide, model, prompts and scoring rule before collecting results.

| Version | Text shown to readers | Paired comparison |
| --- | --- | --- |
| A | Raw draft from the brief | Baseline |
| B | A with one voice-guide edit | B versus A isolates the voice edit |
| C | A with one pass that foregrounds specific, source-backed facts | C versus A isolates source-backed specificity |
| D | C after a real human line edit, with edit time logged | D versus C estimates the value of the human edit after the evidence pass |

A minimum of two independent target readers should see counterbalanced orders and assess before the score is revealed. The primary contrast is **D versus C on which one they would publish**. Report ties and neither, and report their reasons with denominators. Ask separately which version readers think had AI help, with options for both, neither and uncertainty. Compare those guesses with the recorded editing process if the cohort includes genuinely unassisted controls. Keep fact errors and changed uncertainty as separate outcomes. Track editor minutes, then compare native Human/Mixed/AI verdicts and segment estimates as secondary measures. The unit is the brief, with reader votes clustered inside it. Twelve briefs are for judging feasibility and a large direction of effect. Expand and hold out new briefs if the result warrants a stronger claim. If the intended study needs a true author-voice or false-positive baseline, add separately written human controls with documented provenance.

At Pangram’s published realtime rate, 48 documents at up to three started 100-word blocks each give a **US$7.20 planning allowance** for one detector. Use the existing runner’s dry plan to verify actual size, pricing, entitlement and reserve before calls. Record the exact version and debit. Freeze edits before scores. This design excludes vendor humanizer services, feedback-based retries and model training. [Pangram pricing](https://www.pangram.com/pricing) · [Existing bounded runner](pangram.mjs)

## Apply it to our writing

Start with the audience, the author’s point of view and references that substantiate the claims. Freeze the raw draft, then use the Loftwah voice guide or one evidence-led editing pass. If there are multiple candidates, ask which would be published on the reader rubric and check the facts before choosing. Keep the voice decision, actual edits, source changes and AI contribution visible in the editorial record. After the versions are fixed, log comparable detector verdicts if the passages are eligible. A text under Pangram’s minimum can still be reviewed by readers.

Two actual openers use this process in [Maestro’s editorial benchmark](https://composer.loftwah.com/share/authorship-research#maestro-edits). The fixture and deterministic suite verify the claims against recorded source evidence. The worksheet asks for a reader’s choice, voice, rubric scores, guesses about AI involvement and fact-check notes separately. Export the review locally and keep it with the two drafts. The blind ballots remain an independent stage.

## Make a second film if the reader test earns it

The first film has a complete arc from the public objection to a known-origin audit and the assisted-production disclosure. A sequel can follow one piece of writing through a decision the audience can make. Working title **“I Rewrote the Same Draft Three Ways. Which Would You Publish?”** The three rewrites are in addition to the raw draft.

| Time | What we show |
| --- | --- |
| 0:00–0:18 | Two short versions of the same line. Ask which the viewer would publish. Read them aloud before showing their source. |
| 0:18–0:48 | Open the brief and show the named inputs that every variation received. Establish which edit is being compared. |
| 0:48–1:25 | Show the fact-check and a real reader preference, or where the readers split. The archived forest-paper example can show why changing “could” to “must” changes the claim. |
| 1:25–2:00 | Reveal the actual verdicts after the reader decision. Use the 17 Mixed passages at 25% as the quick explanation of why a majority rule can change the headline. |
| 2:00–2:30 | Open the edit history, show one change we would keep, and disclose exactly where AI and the human editor contributed. Link the sources and receipts in Maestro. |

Record the actual reader and fact-check outcomes before writing the reveal or commissioning media. A split panel or unchanged detector verdict still gives the episode a result. Start with the author’s approved voice and show the editing evidence as it is discussed. Use the landscape film and its evidence walkthrough for the original audit.


## How Maestro used the research pack

The December 2026 research pack includes a market survey, measurement sources and a publishing workflow. This record identifies what reached the public study and what still needs evidence. The private pack stays the source for its working notes, comparison spreadsheets and reusable templates.

| Research pack material | Use in the Maestro release | What remains open |
| --- | --- | --- |
| `01-landscape.md`, `data/detector-comparison.csv`, `data/humanizer-comparison.csv` | The [landscape](landscape.md) describes detector categories and the release names the models behind the measured comparisons. The [open method review](open-rewrite-methods.md) explains the difference between prompts, public model weights and paid services. | Market-wide rates, vendor prices and a commercial leaderboard were outside the experiment. |
| `02-detection.md`, `notes/pangram-technical-report-notes.md` | The [audit](audit-1-method.md) records a versioned native verdict and text-share fractions. The use policy distinguishes screening from judgments about who did the work. | The study did not independently validate Pangram's training data, internal classifier architecture or population error rates. |
| `03-humanizers.md` | [Fixed first-party treatments](robustness.md) included voice rewriting, reconstruction from a factual sketch and paragraph reflow. The [larger editing study](stress-test-2.md) compared ordinary and fact-preserving rewrites. | Named commercial services, Blader and tuned open weights, exact-author style imitation, translation, character perturbation and detector-guided retries were not measured here. |
| `04-evidence.md`, `sources.md` | The article uses independent findings from Epoch, Beemo and personal-style post-editing. The open method review traces DIPPER and RAID to their code and papers. | Those studies establish results within their own datasets and setups. Our Pangram 4.1 samples cannot reproduce their broad claims. |
| `05-evaluation.md`, `templates/editorial-rubric.md`, `templates/experiment-log.csv` | The [writing benchmark](https://composer.loftwah.com/share/authorship-research#writing) uses the five dimensions, separately records preference and guessed AI involvement, and exports a local review. The plan above defines matched versions, factual checks and edit time. | The pack's proposed 90-draft, five-format study, independent human ratings and author-specific stylometry are still proposals. The 12-brief article and script protocol is the smaller feasibility study. |
| `06-publishing.md`, `templates/voice-rewrite-prompt.md` | The [editing guide](https://composer.loftwah.com/share/authorship-research#how-id-humanize-my-own-writing) carries the brief, source-backed specifics, same-format voice examples, human edit, read-aloud and final check into the article. Two applied Maestro examples have saved source checks. | The source checks establish factual correspondence for those examples. Reader preference and improvement by individual workflow step still require blinded ratings. |
| `07-policy.md` | The [use policy](ethics-and-decision-policy.md) covers proof, disclosure, false accusations and responsible review. The release credits Pangram and names the roles AI performed. | The pack's jurisdiction-by-jurisdiction and platform policy material requires current sources for any specific publishing decision. |
| `08-tooling.md` | The study has a versioned corpus and runner, evidence replay, a reader rubric and a local worksheet export. The guide uses owned writing examples and a short brief as inputs. | Fine-tuning, private voice retrieval, decoding constraints, a CMS pipeline and provider comparisons are proposed tools, with no measured gain here. |
| `notes/benchmark-methodology-notes.md`, `data/benchmark-results.csv`, `data/README.md` | The replay above demonstrates the effect of changing a Pangram scoring rule. WriteHuman’s published methodology documents its ownership and how it incorporates the Human share. | Benchmark product rankings require matching endpoints, sources, controls, versions and dates. |
| `notes/open-questions.md` | The [paired context experiment](position-context-protocol.md) addressed block order and repeatability on the same reported model version. The reader pilot and the proposed sequel above carry the highest-priority editorial question. | A substantive sequel needs real human revisions and blind reader judgments. Paid services, cross-version changes and generalisation remain tracked under [#1750](https://github.com/loftwah/app-composer/issues/1750) and [#1786](https://github.com/loftwah/app-composer/issues/1786). |
