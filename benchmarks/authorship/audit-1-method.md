# Authorship audit 1

This is a fresh evaluation relative to our four-family development pilot. It tests Pangram 4.1 on different source documents, two writing checkpoints, one fixed editorial treatment and constructed mixed-origin text. Published articles and books may appear in a detector's training data. The split is held out from our development work and the detector's training overlap is unknown.

## Sampling and collection

- Select ten eligible PLOS articles from each of three prespecified subject queries and twelve eligible Project Gutenberg works. Use 180–220 contiguous words from one prose section per work. Keep distinct first authors within frame. Record full bibliography, exact excerpt location, source and excerpt hashes, archived edition and permission. The PLOS extraction recipe fixes the candidate order before scoring. Gutenberg works are an additional historical source frame and are analysed separately. Historical archival provenance establishes a conventional human-origin reference, with ordinary editorial input unknown.
- Sort the PLOS records by domain and then DOI. The first eight within each domain are 24 source families. Alternate the generator by rank, balanced within each domain. Use the article title as a topic cue and withhold the original text from both generation and rewriting. This balances topic more than the first pilot and leaves differences in source era, writing register, publisher and generation process. A generated introduction is never presented as part of the real article.
- Make one fixed general-reader rewrite per draft with the registered editor. Use the first complete length-eligible output, with at most two attempts and a predetermined new seed on the second. Archive failures, empty results and out-of-range outputs privately and publish their counts. Use no detector feedback or proprietary humaniser.
- Make one mixed document per family using one contiguous prefix of 68–100 whitespace words from each parent. Prefer the longest complete-sentence prefix in range and otherwise cut after 100 words. Alternate the order by rank. Save both exact parent hashes, each substring, its UTF-16 offsets in the submitted string, and its whitespace word count. Report combined AI-generated and AI-assisted fraction against this known inserted-word share. This tests a visible splice of two independently originated passages. Real human–AI co-editing involves a different ground-truth problem.
- Score the unique texts in deterministic hash order. Repeat the two first-in-order PLOS texts and books, first two drafts, first rewrite and first mixed text, then score these eight identical texts after the unique records. Retain repeats as repeat measurements. Preserve model versions and request results, including discrepancies.

## Outcomes fixed before scoring

1. Primary classification table reports native Human, Mixed and AI labels for historical source frames, fresh drafts by generator, rewrites and constructed mixtures. Show coverage and all missing or failed entries. Under Pangram's strict binary evaluation convention, Mixed is an error on either pure class. Report one-sided exact 95% upper bounds for error rates and two-sided exact intervals for classification rates. Interpret these as binomial reference intervals for independent documents sampled from the represented frame. Curated frames, shared editorial conventions, repeated models and uncertain training overlap constrain their generalisability.
2. Primary editorial comparison uses the complete 3×3 draft-to-rewrite transition table. Report both directions without dropping incomplete pairs. Use exact two-sided McNemar for AI label vs other and display all discordants. Report the fraction of matched drafts whose label changed, with one-sided exact upper bounds. Model and discipline slices are descriptive. A change in label does not change the recorded authorship.
3. For the synthetic mixtures report native labels and pooled absolute error and signed bias of the combined provider fraction compared with the inserted whitespace-word share, including the label in each row. Check numerical token retention on draft-to-rewrite pairs, counting changes in a multiset of number strings. Report this as a narrow check alongside a blinded human assessment packet. General factual accuracy and human writing preference require independent human judgement.
4. Report changed labels and maximum absolute fraction changes on exact repeats. Summarise time from submission marker to terminal result, excluding incomplete requests. Record total debited prepaid credits separately from the conservative request-plan cost.
5. Define a review flag as either Mixed or AI for both classes when discussing review queues. Label prevalence calculations hypothetical. Project review burden and false referrals, and keep them distinct from the decision to take adverse action. For context, compare the study's sample-size resolution to Pangram's published FineWeb rate and distinguish a vendor estimate from our result.

The panel has at most 114 unique texts and eight planned repeats. One PLOS source can contribute to as many as four analyses, so those analyses share a family. With 42 distinct historical controls and zero flags, the one-sided 95% binomial upper bound would be approximately 6.9%. To bound random independent controls at 0.009% with zero flags would take more than 33,000. This edition is sized to find obvious failures, observe paired changes and quantify some of the study's uncertainty within the existing prepaid allocation. It cannot establish a rare-error marketing claim, real co-authorship accuracy, fairness across groups, or the appropriateness of a particular disciplinary policy.

## Operational boundary

The scorer uses the official Pangram API with public result links off and authorisation for existing prepaid credits. Request planning is capped at US$18.30 and the live run requires the cap to leave a minimum US$2.70 in the starting balance. Account balance is checked immediately before and after the run. The actual debit is controlled by the provider and may differ from the estimate. Public files contain rights-cleared inputs, redacted outputs, reproducible code and analysis. Full provider receipts and task IDs remain local. Historical author metadata is bibliographic attribution. The generated drafts and panel edits are announced as AI work.

[Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1) · [Realtime API and billing](https://www.pangram.com/solutions/api) · [Pangram detection API](https://docs.pangram.com/api-reference/ai-detection) · [STARD explanation and elaboration](https://doi.org/10.1136/bmjopen-2016-012799)

## Before-score clarifications

The local collector stopped when one model exhausted both generation attempts below the registered word floor. The append-only resume preserves eligible outputs and uses the same attempt budget. If a draft is unavailable, its rewrite and mixture are recorded as unavailable too. An exhausted rewrite leaves its eligible draft and mixture in the corpus. The evidence records generated and unscanned rows separately so the detector receives only eligible texts.

Pangram documents character-weighted document fractions for Pangram 4 and unchanged document outputs in 4.1. Alongside the preregistered word comparison, compare the combined estimated AI fraction with inserted AI Unicode code points divided by both spans' code points. Exclude the two inserted separator newlines from source shares. In both comparisons, exclude a fraction result when the component fractions sum to a value more than 0.005 from one. Keep its native label and name the omitted row separately. [Pangram 4 document-level outputs](https://www.pangram.com/research/model-card/pangram-4) · [Pangram 4.1 document-level outputs](https://www.pangram.com/research/model-card/pangram-4-1)

The independent open detector is Tamarillo's pinned English ModernBERT ONNX checkpoint. Take the model's binary logit argmax without re-fitting a threshold. It does not have a Mixed class. Compare direct label agreement on the pure historical, draft and rewrite inputs supported by both tools. The label-agreement denominator includes related revisions, so it is descriptive. Mixed and repeated scans remain available in the raw local comparison receipt. [Tamarillo checkpoint and training disclosures](https://huggingface.co/Tamarillo/ai-text-forensics-guard-tiny-en/tree/8d8113c4f95f37bc90dbfffab564bba2fc1ed5d4)

## Reproduce this edition

The [PLOS source recipe](audit-1-plos.md) describes the official JATS records, extraction windows and attribution. Research excerpts are contiguous in the normalised JATS prose, where bibliography cross-reference text is removed and surrounding punctuation can remain. The [Gutenberg extractor](audit-1-gutenberg.mjs) records whole-sentence source offsets and compares both text and metadata bytes. The scored corpus includes source metadata, exact model digests, prompts, generated-text hashes and splice lineage. Two local AI reviewers received a separate blinded A/B packet after corpus freeze. They did not see detector outcomes or model identity. Human editorial assessment remains open.

```sh
node benchmarks/authorship/pangram.mjs --cohort audit-1 --cap-cents 1100
python -B benchmarks/authorship/audit-local.py benchmarks/authorship/audit-1-corpus.json WEIGHTS NEW_LOCAL.json --corpus-sha256 "$(cat benchmarks/authorship/audit-1.sha256)"
```

For offline scoring use Python 3.12, ONNX Runtime 1.23.2, Tokenizers 0.22.1 and NumPy 2.5.5. Fetch the checkpoint's three [pinned ONNX files](https://huggingface.co/Tamarillo/ai-text-forensics-guard-tiny-en/tree/8d8113c4f95f37bc90dbfffab564bba2fc1ed5d4/onnx) into `WEIGHTS/tamarillo`. Use `model.onnx` rather than `model_fp16.onnx`. The scorer verifies their SHA-256 values and does no network I/O. It preserves unsupported inputs without truncation. The Pangram plan prints cost and input hashes without a credential or API call.

To reproduce the published analysis without sending new text or spending credit, extract the two redacted receipts from the evidence file into new working paths. Then call the same analysis programme against the frozen corpus.

```sh
jq '.pangram' benchmarks/authorship/audit-1-evidence.json > PANGRAM_REDACTED.json
jq '.local' benchmarks/authorship/audit-1-evidence.json > LOCAL_REDACTED.json
python -B benchmarks/authorship/audit-1-analyse.py benchmarks/authorship/audit-1-corpus.json PANGRAM_REDACTED.json LOCAL_REDACTED.json NEW_REPORT.json --redacted --registration d2f304502da108512385ab8f648f5f6a7a4a8a4a
```

Re-running API inference is separate from replay. Use the official API, suitable permission for the licensed inputs, a stable prepaid balance and the frozen cohort. Keep one original receipt and reconcile unknown outcomes through the account before any later submissions. The public evidence omits API task IDs and unfiltered responses.
