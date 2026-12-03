# First-party rewrite robustness check

This registered development check follows the first Pangram 4.1 result. Reuse all four AI-generated fictional originals and their recorded ordinary copyedit labels. Both labels were AI in every first-run pair. Archive unchanged text and do not retest favourable examples only.

Apply two new treatments once per original. **Full voice rewrite** edits the passage for a general reader and can change sentence and paragraph structure. **Reconstruction from a factual sketch** asks the model to extract the original's facts, then asks it to compose new prose from those notes alone. The original generator, pinned Ollama digest and settings, are held fixed. No detector feedback is provided to either treatment. Preserve the text, prompts, intermediate sketch, timestamps, hashes and failures. These implement two editorial interventions inspired by the intent of rewriting products. They do not implement a vendor's private model.

The primary outcome is the number of AI-to-Human label changes from the original under Pangram 4.1. Count Mixed and unscored separately. Rewritten text stays AI-authored. Report counts by arm and matched source and keep all four families in the denominator. The original and ordinary copyedit results came from the frozen preceding replay. The new labels are observed on a second day-of-run collection; this is a small paired feasibility comparison.

One separate reviewer will assess the generated texts against the fact checklist without seeing detector outcomes. It flags the loss, alteration or invention of a material factual detail and changes to whether an event actually happened. Report flair or perceived clarity separately from facts and classification. No human reader result is implied.

Set aside at most US$1.20 of the Pangram credits for the eight additional classifications. Keep public dashboard links disabled. Record exhausted allowances, unsupported inputs and failures. [Exact frozen prompts and rubric](robustness-protocol.json) · [Initial Pangram replay](pangram-1.json)
