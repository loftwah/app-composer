# How the Depot copy cleared Pangram

We rebuilt the Depot guide and two short scripts from Dean’s published questions and the actual run records. We kept his wording where it already did the job, cut the generated setup and repeated navigation, and used just enough new prose to explain what the evidence showed. Then we scored the whole rendered article, both complete scripts and the two complete lab entry pages. Each returned a native Human label in Pangram 4.1 and rounded to **0.0% combined AI-generated and AI-assisted**, below the **20% release limit**. The live text matched the inputs. [Composer scores and hashes](depot-copy-release-20261204.json) · [Lab scores and hashes](https://github.com/loftwah/depot-educator-lab/blob/150d54732241ddcbbb8a321b89df9347526f5b03/evidence/pangram-front-pages-20261204.json) · [Production check](https://github.com/loftwah/app-composer/issues/11#issuecomment-7396295452)

## What changed the drafts

| Attempt | What we learned |
| --- | --- |
| Scan an ordinary rewrite | The six published Depot samples and ten assisted revisions rounded to 100%. Voice imitation, tighter sentences and better facts were useful editing moves. They did not move the result on those drafts. |
| Check real examples of the author’s writing | Three older public technical posts by Dean returned Human with 0.0% combined. They gave us a useful reference for how he writes when explaining a problem. They covered other subjects. |
| Start with Dean’s Depot questions | “Why shouldn’t I just use GitHub Actions?” gave the article an actual question to answer. His published lab notes also supplied the choice between local, GitHub Actions, Depot and running no check. We kept these words in context and put the results beside them. |
| Score the rendered article | The first complete render scored 67.8%. Reading the flagged passages drew attention to a long introduction and repeated guide labels. We made the article shorter, kept the useful replay, evidence and download links, and scored the finished page again. |

The completed release was an editing exercise. The candidates changed in several ways, so those scores do not identify a single change that caused the result. We retained the AI editing disclosure. The November films and their transcripts remained separately identified as original releases. [Initial pilot](depot-writing-pilot-20261204.md) · [Dean’s published lab questions](https://github.com/loftwah/depot-educator-lab/blob/c7b6b5b92f2aa0a84de5457ec729f9a43d5307b3/README.md) · [Rendered scan in the release PR](https://github.com/loftwah/app-composer/pull/1838)

## Repeat the edit

1. **Write down the reader’s question and how they can check the answer.** For Depot, we could show the result of testing an unpushed patch and offer the local replay. The failure was `12 != 20`. The fixture supplied eight seconds of queue time. The same check passed after the line was restored. Keep the fixture’s numbers distinct from the provider’s run timings. [Replay instructions](https://github.com/loftwah/depot-educator-lab/blob/150d54732241ddcbbb8a321b89df9347526f5b03/docs/P0_PROOF.md) · [Remote trial records](https://github.com/loftwah/depot-educator-lab/blob/150d54732241ddcbbb8a321b89df9347526f5b03/evidence/depot-trial-20261204.json)
2. **Look for words the author already wrote about that question.** Copy useful passages from cleared source material, including the original question or firsthand account. Edit for order and length. Keep an internal note of what came from the author, what AI edited and where each factual addition came from. Use private mail and reports to learn patterns when authorised. Keep those originals private unless sharing their exact text has been approved.
3. **Show enough evidence to finish the story.** In the article, link the exact runs and give the reader a replay. In a script, use the real output as the visual cue and keep spoken words separate from shot directions. For the second Depot short, the Maestro build took 84 seconds and the Media Studio release check had a median of 0.48 seconds. They were different jobs. The script used them to explain where we’d run each check. It made no speedup claim. [Maestro run records](https://github.com/loftwah/depot-educator-lab/blob/150d54732241ddcbbb8a321b89df9347526f5b03/evidence/depot-trial-20261204.json) · [Media Studio measurements](https://github.com/loftwah/depot-educator-lab/blob/150d54732241ddcbbb8a321b89df9347526f5b03/docs/MEDIA_STUDIO_RELEASE_CHECK.md)
4. **Freeze the whole text before scoring.** Render an article with the actual title, deck, explanatory text and links. Export all the spoken words for each script. For a GitHub page, use the complete published Markdown after markup extraction. Put the files and revision in one private folder. The [input preparer](../../.agents/skills/loftwah-editorial-review/scripts/prepare_copy.py) writes the exact text, an RTF for the dashboard and a SHA-256 receipt.
5. **Use any flagged sections to find specific editorial work.** If an opening says what the piece will cover, move the observed result up. If an evidence link repeats the paragraph, keep the label that tells the reader what it opens. Preserve required explanations, caveats, links and disclosure. If another wording pass stays flat, go back to the author’s account or the working evidence. Measure the new whole piece with the same extraction and model version. [Scanner commands and editorial rubric](writing-workflow.md#run-the-same-pangram-check-next-time)
6. **Release and check back.** Require the unrounded AI-generated and AI-assisted shares added together to be at most 20%. Keep both raw fractions, the native verdict, model, input hash, editorial decision and publishing revision. Open the actual destination and extract it again. If the hash changes, review and score the new text before calling it a pass. Keep archived films, scripts and transcripts in separate inventory rows.

## Reproduce the published article check

Run this from an App Composer checkout. It fetches the public article and compares its rendered prose with the released Pangram receipt. The preparer reads only the Maestro article layout. The input includes headings, dates, captions and visible links in the article. It skips site chrome, executable code, video fallback text and the copyable agent prompt. Reading prose still counts when it sits behind a disclosure. Use the same scope before and after an edit.

```sh
(
set -eu
repo_root=$(git rev-parse --show-toplevel)
prep="$repo_root/.agents/skills/loftwah-editorial-review/scripts/prepare_copy.py"
copy_review_dir=$(mktemp -d)
trap 'rm -r -- "$copy_review_dir"' EXIT
curl -fsS https://composer.loftwah.com/articles/depot-agent-feedback-loop \
  -o "$copy_review_dir/depot.html"
python3 "$prep" "$copy_review_dir/depot.html" "$copy_review_dir/live" --maestro-article
python3 - "$copy_review_dir/live/input.json" \
  "$repo_root/benchmarks/authorship/depot-copy-release-20261204.json" <<'PY'
import json
from pathlib import Path
import sys

live = json.loads(Path(sys.argv[1]).read_text())
receipt = json.loads(Path(sys.argv[2]).read_text())
article = next(row for row in receipt["records"]
               if row["path"] == "src/pages/articles/depot-agent-feedback-loop.md")
if live["sha256"] != article["inputSha256"]:
    raise SystemExit("The live text differs from the scored release.")
print("Live prose matches the Pangram input:", live["sha256"])
PY
)
```

For script downloads, run the same preparer in its plain-text mode. Compare the normalised input hash and the exact downloaded file hash with `inputSha256` and `sourceSha256`. For the lab pages, fetch the README and Start Here Markdown on the reviewed Git revision and use the default Markdown mode. Save the results for every destination alongside one row per scored revision. These checks reuse the recorded scans and make no new Pangram calls.

The current **Choosing a check script** puts the comparison scope first. Use its [revision-specific dashboard receipt](depot-check-script-correction-20261204.json) for that download. The article and the pre-push script still use the original receipt.

[Live article and downloads](https://composer.loftwah.com/articles/depot-agent-feedback-loop#series-resources)
