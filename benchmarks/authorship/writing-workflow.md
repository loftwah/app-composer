# Write it so someone can use it

[Worked example: the Depot release](depot-copy-playbook.md) shows the edits that cleared 20% and the commands to reproduce its live text check.

Use this for an article, a script or a project page. Before drafting, say what the reader will learn or try and what they will see if it works. For Depot, that might be a patch in a working tree and the output of the test you can run before pushing it. Put those facts in the opening and put the terminal on screen.

Use the [cross-media writing standard](../../docs/writing-standard.md) for the review that fits your medium. Give an agent outside this workspace the [portable handoff](../../docs/writing-agent.md). Use the [evidence-selection replay](writing-relevance.md) to check what a draft carries over from noisy notes.

## Prepare the piece

1. **Pick one reader and one result.** “A developer with an agent's unpushed patch can run the same check before and after a fix.” Open with the patch and the check. Move the explanation of how we got here lower down.
2. **Open the proof yourself.** Record the command, expected and observed result, source, and what you can conclude. For a script, plan where the audience sees those things. Keep quoted words, names, numbers, qualifiers and permissions tied to their sources. Keep examples and recorded customer outcomes distinct.
3. **Choose what belongs.** Keep evidence that changes a reader’s next step, supports the point or sets a limit. If you could remove a personal detail or a side story and the reader would lose nothing, leave it in the notes. Keep the facts in voice samples out of the new draft unless they are relevant and verified against the current source.
4. **Find the author's words.** Start with a few real examples in the format you're writing. To build a larger reusable voice set, aim for 10–20 excerpts across relevant formats from confirmed originals. If using old emails, rank the Sent material by authored word count and date after stripping replies, signatures, forwards and forms. For reports, verify the author from the byline, attached source or first-person provenance before using the text. A file owner or sender alone doesn't establish who wrote every paragraph. Keep representative natural prose over bulk. Use the voice patterns in the draft and retain private originals in their current access boundary.
5. **Cut, check, speak.** Move a verified fact or visible action up. Cut lines that could introduce any project. Free each paragraph to make the next point. Read everything aloud. In a script, rehearse alongside the actual footage and give people time to read the output. Check the final spoken or published words and keep the disclosure with them.

## Build from the author's words

Use [The Loftwah Voice](https://github.com/loftwah/woodhouse-new/blob/main/docs/LOFTWAH-VOICE.md) for the relevant project and format. Founder stories, first-person posts and narration can start with the Voice Engine archive. Look up the project locally and read each candidate in its original context. Confirm who wrote it, whether you can reuse it for this audience, and whether its claims still hold. A ChatGPT message or an account export can contain pasted text. Time-sensitive instructions, interface labels and release notes start with the owning product's current source or working flow.

Give each beat one job. If the author has already said it, use their words and keep the source. Where a beat is missing, ask a question the author can answer in a short voice note. For a script, keep footage cues beside the spoken copy, and show the action before it needs a long explanation. The [local voice packet](voice-engine-pilot.md#assemble-and-verify-locally) joins reviewed excerpts, records their hashes and leaves unfilled beats out of the body. The existing review and publication steps apply to the assembled draft.

## Apply the research formula

| Version | How to make it | What you can learn |
| --- | --- | --- |
| A | Freeze the raw draft from the brief. | Baseline. |
| B | Edit A once with same-format voice examples. | B versus A tests the voice edit. |
| C | Edit A from the sources. Put the strongest verified detail first. | C versus A tests making the writing specific. |
| D | Have the author line-edit C and keep the diff and edit time. | D versus C tests the value of the human edit. |

For one piece, use A and C, then the author's D if available. Use all four for a comparison of methods. The research pilot calls for 12 matched briefs, six articles and six scripts, each at 180–260 words. Freeze the brief and treatments before measuring. With two or more readers, vary the presentation order and hide the detector results and version labels. Ask what they would publish and which line decided it. Allow ties and neither. Ask separately about perceived AI assistance. Count readers and briefs separately. Use Clef as an optional second opinion, and compare both orders before treating a preference as consistent.

Check **specificity, voice, structure, usefulness and trust** on the original 1–5 rubric. A draft clears that rubric at **3.5 or higher on average, every dimension at least 3, and zero hard factual errors**. To score 4 in specificity, use concrete examples and leave few generic claims. For voice, use a recognisable register with few flat passages. Structure reads clearly with at most a weak section. Usefulness gives the reader enough to act, with only minor gaps. Trust has supported claims and clear uncertainty. Treat 3 as adequate, 2 as thin, 1 as unusable and 5 as strong throughout. Hard failures include invented material, changed facts, missing mandatory disclosures and unverified numbers, quotations or sources. Fix hard failures before sending a piece for publication. [Matched study design](editorial-follow-up.md#run-the-reader-test-first)

## Optional Pangram comparison

Publish on editorial merit. No scan or score is required. The 20% target below reproduces a previous experiment. Review any flagged passages in context and keep wording that helps the reader.

Run the maintained Node script from any working directory. Put a JSON manifest and its UTF-8 `.txt` files in one private folder. Supply one prose file per whole eligible article or spoken script. For a long or multi-part piece, choose the same meaningful boundaries in all versions and report all of them. For script scoring, extract the words people will hear. For article scoring, use the prose a visitor reads. Leave out menus, code blocks, tables and stage directions. Keep comparison scopes the same, including when the sound of a short excerpt appeals more than a full draft. Material under 50 words is marked ineligible.

```json
{
  "revision": "depot-patch-review-v1",
  "samples": [
    {"id": "article-a", "file": "article-a.txt"},
    {"id": "article-c", "file": "article-c.txt"}
  ]
}
```

```sh
node /path/to/app-composer/benchmarks/authorship/editorial-scan.mjs /path/to/manifest.json
node /path/to/app-composer/benchmarks/authorship/editorial-scan.mjs /path/to/manifest.json --apply --cap-cents 200 --target-percent 20
node /path/to/app-composer/benchmarks/authorship/editorial-scan.mjs /path/to/manifest.json --report --target-percent 20
```

The first command makes a plan without network calls. Apply uses the existing `PANGRAM_KEY` or an ignored dotenv file named by `--key-file`. Check the estimate and shareability of the inputs before applying. Use eligible public text or a draft explicitly cleared for Pangram. The runner pins version 4.1, checks prepaid balance plus a reserve, disables public dashboard links and refuses to overwrite a paid receipt. If interrupted with a known task ID, `--resume` polls that task only. Reconcile any uncertain billable submission before sending it again.

Record **native verdict, generated share, AI-assisted share, combined share, version and bytes**. Record uncertain short results separately from confident classifications. The signed-in Pangram dashboard accepts the RTF prepared by the [skill’s input helper](../../.agents/skills/loftwah-editorial-review/scripts/prepare_copy.py). For a rendered Maestro article, pass `--maestro-article` with the saved HTML to use the same prose extraction as the Depot release. Use the capped prepaid runner only when that API lane is authorised. A native Human label is recorded separately. The illustrative research threshold of 50% Human counted all 17 Mixed passages in the 25%-AI group. It answers a different question from the 20% target. [Scoring-rule replay](editorial-follow-up.md) · [Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1)

For a live editing job, use the flagged passages to decide where to reread. Record the actual reason for the next edit, such as an opening that gives background without saying what happened. Preserve an unchanged baseline and compare each new revision under the same rules. Treat a follow-up prompted by results as exploratory. Keep all receipts. A flat score after two genuinely different edits is reason to look for better author material or record a decision with the editor. Rewording the same generalities several more times rarely gives the reader anything new.

The repository's human review and source checks still decide readiness. For Depot, attach the scan and the named editor's resolution to the package checklist before sharing flagged work. Preserve the status of the published article, transcript and audio. A new script becomes the public transcript when it is the transcript of the new performance.

For a portfolio pass, keep one row per public destination and revision with its owner, exact input hash and outcome. Track archived references, transcripts and short captions even when they cannot be scored. Verify the published copy against the scanned bytes before calling the item delivered. A score above the limit stays open. Keep immutable posts and superseded versions visible in the inventory.
