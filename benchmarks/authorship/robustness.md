# First-party rewrite robustness check

This registered development check follows the first Pangram 4.1 result. Reuse all four AI-generated fictional originals and their recorded ordinary copyedit labels. Both labels were AI in every first-run pair. Archive unchanged text and do not retest favourable examples only.

Apply two new treatments once per original. **Full voice rewrite** edits the passage for a general reader and can change sentence and paragraph structure. **Reconstruction from a factual sketch** asks the model to extract the original's facts, then asks it to compose new prose from those notes alone. The original generator, pinned Ollama digest and settings, are held fixed. No detector feedback is provided to either treatment. Preserve the text, prompts, intermediate sketch, timestamps, hashes and failures. These implement two editorial interventions inspired by the intent of rewriting products. They do not implement a vendor's private model.

The primary outcome is the number of AI-to-Human label changes from the original under Pangram 4.1. Count Mixed and unscored separately. Rewritten text stays AI-authored. Report counts by arm and matched source and keep all four families in the denominator. The original and ordinary copyedit results came from the frozen preceding replay. The new labels are observed on a second day-of-run collection; this is a small paired feasibility comparison.

One separate reviewer will assess the generated texts against the fact checklist without seeing detector outcomes. It flags the loss, alteration or invention of a material factual detail and changes to whether an event actually happened. Report flair or perceived clarity separately from facts and classification. No human reader result is implied.

Set aside at most US$1.20 of the Pangram credits for the eight additional classifications. Keep public dashboard links disabled. Record exhausted allowances, unsupported inputs and failures. [Exact frozen prompts and rubric](robustness-protocol.json) · [Initial Pangram replay](pangram-1.json)

## Comparison controls added before detector scoring

We added four paragraph-reflow controls and four longer historical controls before any new classifications. Reflow keeps the original draft's words and punctuation, replacing line breaks with spaces. The longer excerpts start at the same anchors as the earlier historical passages and retain a contiguous block of original characters up to the first complete sentence at or over 750 words. Their pinned editions and exact text bytes are recorded. The **16 inputs** therefore include eight model rewrites, four formatting controls and four long historical controls. The combined explicit cap is US$4.00. These controls use the same convenience families as the first round and measure behaviour under a changed presentation. See the [open-source research and bounty context](open-rewrite-methods.md).

Run `prepare-rewrite-controls.mjs` on the four pinned original text editions, then `assemble-countermeasures.mjs` on the complete rewrite and control files. The canonical corpus is named `countermeasure-1-corpus.json` and its pinned hash `countermeasure-1.sha256`. The Pangram runner defaults to the original four-family pilot, while `--cohort countermeasures` selects this separately pinned revision. Both use private receipts and disable public result links. The detector-facing text contains no explanatory authorship headers.


## Observed result

Pangram 4.1 returned all 16 classifications. AI labels remained on all four voice rewrites, all four sketch reconstructions and all four reflowed drafts. Its estimated AI-generated fraction was 1 on each of those twelve inputs. All four long historical controls received Human labels. The account balance decreased by US$2.80 for the follow-up, compared with the US$2.85 conservative estimate. The stronger edits and formatting arm yielded no observed label changes in this development sample. [Countermeasure results](countermeasure-1.json) · [Pangram label and fraction semantics](https://docs.pangram.com/api-reference/ai-detection)

A second AI reviewer saw the registered facts, originals and anonymised rewrites without method names or detector scores. The reviewer preferred voice rewriting for clarity in all four pairs, found three of its four revisions preserved material facts, and found losses or changes in all four sketch reconstructions. An independent human review remains open. [Blinded review](countermeasure-1-review.json)
