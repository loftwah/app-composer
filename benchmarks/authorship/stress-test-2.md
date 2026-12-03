# When does a passage still read as Human?

On December 3, 2026, Pangram 4.1 scored all 140 submissions across two separately frozen cohorts. Pangram provided research credits. The account debits attributed to these sequential API runs totalled US$14.00. The researchers selected the inputs and report all eligible outcomes. [Fixed-length protocol](stress-dose-protocol.md) · [Editorial registration](stress-editorial-protocol.json) · [Versioned evidence](stress-evidence.json)

## A controlled mixture can still receive a Human verdict

We used all 17 eligible research-text families from the earlier audit. Each contains an archived PLOS excerpt and a local-model draft on a similar topic. We constructed seven versions of each family, all exactly 140 whitespace-delimited words. For intermediate mixtures the first or last block came from the generated draft. Each row below covers those same 17 families.

| Words from AI draft | Human | Mixed | AI | Mean absolute error in estimated AI character share |
| ---: | ---: | ---: | ---: | ---: |
| 0% | 17 | 0 | 0 | 0.0 pp |
| 10% | 10 | 7 | 0 | 9.3 pp |
| 25% | 0 | 17 | 0 | 6.5 pp |
| 50% | 0 | 17 | 0 | 11.3 pp |
| 75% | 0 | 10 | 7 | 8.1 pp |
| 90% | 0 | 0 | 17 | 7.8 pp |
| 100% | 0 | 0 | 17 | 0.0 pp |

A Human verdict included a known generated block in 10 of 17 examples at 10% inserted words. The descriptive Wilson 95% interval was 36.0% to 78.4% if the cases are treated as independent within that condition. All 34 passages at the 25% and 50% doses were Mixed. All 17 fully generated passages were AI. With zero observed wholly Human verdicts in that last condition and 17 cases, the exact one-sided 95% upper bound is 16.2% under independent random-sampling assumptions. The sample is curated, and repeated families across conditions do not multiply the number of independent sources.

Position at 10% coincided with 4/8 Human verdicts when the generated block came first and 6/9 when it came last. Each side at that dose used different families and the groups are small. At 75%, 2/9 first-position passages returned AI versus 5/8 last-position passages. These comparisons can motivate a counterbalanced follow-up with both positions in every family. They do not identify the classifier's decision rule.

The biggest character-share error was 26.5 percentage points. Pangram labelled the passage Mixed and estimated 50.4% combined AI and AI-assisted versus 76.9% known characters from the generated draft. The earlier audit's larger, differently joined splices averaged 0.9 pp absolute error. The 140-word 50% condition averaged 11.3 pp in this run. This difference makes it worth testing whether calibration carries across lengths and construction. Length, truncation, block content and join mechanics all changed together. None can be isolated by comparing the two experiments. [Frozen corpus with attribution and spans](stress-dose-corpus.json) · [Prior audit](audit-1-method.md)

## Two score-blind editorial methods

A local Qwen editor did one ordinary clarity edit and one evidence-constrained clarity edit for each of eight known-human and eight wholly generated parent passages. We recorded all 32 attempts. Eleven outputs fell below the 140-word floor and were ineligible under the frozen rules. No result was repaired or replaced. The exact original parents had already been scored as Human or AI in the 4.1 audit. The same returned version scored these edits on December 3. This is a matched-provenance comparison using archived original verdicts. [Corpus and attribution](stress-editorial-corpus.json) · [Exclusion and quality accounting](stress-editorial-summary.json)

| Starting material | Method | Eligible / attempted | Human | Mixed | AI |
| --- | --- | ---: | ---: | ---: | ---: |
| Known human | Ordinary clarity | 5 / 8 | 0 | 5 | 0 |
| Known human | Evidence-constrained clarity | 7 / 8 | 0 | 7 | 0 |
| Wholly AI | Ordinary clarity | 4 / 8 | 0 | 0 | 4 |
| Wholly AI | Evidence-constrained clarity | 5 / 8 | 0 | 0 | 5 |

Pangram returned Mixed on all twelve eligible rewrites of archived human text and AI on all nine eligible rewrites of generated text. The wholly Human verdict difference between methods was 0 percentage points on the four complete generated-parent pairs. The one-sided exact upper bound on an unseen adverse transition with 0/4 is 52.7% under independent-pair binomial assumptions. All four complete generated-parent pairs originated with Artemis, meaning this paired result cannot speak to the Qwen-generated drafts. The five complete human-parent pairs all moved from Human to Mixed under both methods. The edited articles have known human sources and known model edits. Their Mixed label is consistent with recorded assistance and is not an accusation of misconduct.

Evidence constraints retained more source content-word types among complete pairs, 90.6% versus 84.4% on the generated parents and 71.4% versus 67.0% on the human parents. Word retention is a surface measure. On one eligible evidence-constrained edit, an archived source's reported 36% became an unsupported precise total of 833 species. Its tentative “could facilitate” became “must exist.” The ordinary edit for that source was too short for scoring. This example shows why checking the diff matters even when the instruction says to preserve the evidence. The study did not perform a systematic, blinded human quality review. [Paired lexical checks](stress-editorial-pairs.json) · [Original PLOS source](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0038621)

## Lewis's claim and what changed our minds

Lewis's point, as paraphrased from the owner-supplied screenshot, asks how much to trust a Human verdict on rewritten AI, even when false alarms on human writing are rare. The relevant rate for each known source class is the share receiving the wholly Human label. The full origin composition of that label also depends on how common each class is among submissions. With the same conditional rates, an environment with substantially more rewritten AI can yield more Human verdicts on AI. A Human verdict should be interpreted alongside the writing process and the stakes of the review. The vendor binary error rate includes Mixed and is a different quantity. [Claim and hypotheses](https://github.com/loftwah/app-composer/issues/1786) · [Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1)

Epoch AI observed this coexistence on historical Pangram 3.3.2. It reported no flagged examples among 495 genuine passages, and 18 wholly Human outputs among 297 AI passages generated to imitate an author's style. Counting Mixed as a miss raised that count to 30. Our narrower test on 4.1 found no fully generated or fully AI-origin edited outputs labelled Human. It did show that a Human verdict can include a small block of known generated prose. The paid humaniser claim and drift across releases remain open. Neither run identifies how Pangram weighs particular writing features. [Epoch AI study](https://epoch.ai/data-insights/ai-detectors-false-negatives) · [Pangram's published method](https://www.pangram.com/research/how-it-works)

The local edits reuse broad ideas such as clarity and fidelity checks. We used no paid humaniser service, proprietary output or detector feedback during editing. StealthGPT restricts benchmark use of its service and its outputs in section 9. An investigation of any commercial system needs an applicable permission and a frozen, quality-controlled protocol. The published Pangram bounty is a qualifying counterexample search for long, verifiably old human text. Our 140-word mixtures address a different question. [Open-source landscape](open-rewrite-methods.md) · [StealthGPT terms](https://www.stealthgpt.ai/tos) · [Bounty rules](https://x.com/max_spero_/status/2127543031503179814)

## Give assistance accurate credit

We asked a local model to critique one licensed 2012 passage and applied none of its suggestions. Separate byte comparison and SHA-256 verification found all 1,287 bytes identical before and after. Both routes would give a text detector the same passage. A contribution record can still tell the reader that AI was consulted and what the editor decided. This was a controlled provenance demonstration and made no detector request. The receipt describes the procedure and checks. [Byte comparison receipt](stress-provenance-demo.json) · [Source paper](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0038621)

## Reproduction

```sh
node benchmarks/authorship/prepare-stress-dose.mjs
node benchmarks/authorship/pangram.mjs --cohort stress-dose --cap-cents 1400
node benchmarks/authorship/pangram.mjs --cohort stress-editorial --cap-cents 360
node --test benchmarks/authorship/pangram.test.mjs
```

The plan commands read registered Git bytes and do not submit scans. The supplied evidence is the reusable summary of the original runs. Rebuild it from authorised receipts in `output/authorship-pangram/` with `node benchmarks/authorship/summarise-stress.mjs`. The analysis checks the corpus pins, request membership, returned versions and submission hashes. The public evidence omits task IDs and raw responses. For new requests, keep fresh receipts and label any new returned version separately. [Pangram API](https://docs.pangram.com/api-reference/ai-detection)
