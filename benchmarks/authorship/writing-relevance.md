# Test which details belong in a draft

A writer can use a real fact in the wrong place. Slashy tested this by putting a marathon post in its outreach notes. The recipient’s run had nothing to do with the pitch. We adapted the test to fictional outreach, support, an article opener, a team update, narration and a release note. [Slashy’s Prose launch and examples](https://labs.slashy.com/prose)

## Try it in the Writing Desk

Pass each fact or source excerpt as a separate `--evidence` option. Keep a measurement and its qualification together.

```sh
loftwah-write brief email \
  --project 'Workshop demo' --reader 'A repair shop manager' \
  --outcome 'Ask if they have ten minutes to see a way to cut double entry' \
  --evidence 'Staff retype online bookings into the job register.' \
  --evidence 'The manager grows orchids.' \
  --evidence 'Bookings export to CSV. Direct register integration remains untested.' \
  --select-evidence
```

Ask your agent to return the note numbers. In this example, keep 1 and 3. Restore any missing source detail before drafting, especially a limit on what the product can do. Run the same command with `--draft-from 1 3` in place of `--select-evidence` and give that prompt to the writer. Read the finished copy against the original brief and sources before sharing it. The workflow also runs through `python3 benchmarks/authorship/writing-desk.py`.

## Replay the test

```sh
python3 benchmarks/authorship/replay-writing-relevance.py /path/to/new-receipt.json
```

The runner uses the installed `qwen2.5:3b` through Ollama on loopback. Use `--model` to select a different locally installed model. The fixtures supply the same goal with and without an unrelated detail. The baseline uses the previous full brief. The compact arm drafts from all notes. The shortlisted arm uses the same compact prompt with the model’s selected notes. The checked arm gives that compact prompt the notes marked relevant by the fixture author.

The receipt records every generated draft, selected note, missing phrase pattern and distractor pattern match. Phrase checks can miss valid paraphrases or pass text that changes a claim. Read the drafts against the fixtures before judging the writing. These cases measure one kind of source selection. Prose’s reported results use its own models, prompts and reader panel.

## First local replay

The six noisy briefs gave these results on Qwen 2.5 3B. All 42 drafts across the clean
and noisy conditions completed. [Exact inputs](writing-relevance-cases.json) · [Drafts and scores](writing-relevance-qwen.json)

| Noisy brief | Drafts using the unrelated detail | Missing required phrase checks | Drafts passing all mechanical checks |
| --- | ---: | ---: | ---: |
| Previous brief | 2/6 | 4 | 3/6 |
| Compact prompt, all notes | 3/6 | 2 | 2/6 |
| Compact prompt, model-selected notes | 1/6 | 7 | 1/6 |
| Compact prompt, checked notes | 0/6 | 2 | 4/6 |

With checked notes, the narration kept the edit and refresh together. “Let's edit the greeting to ‘Hello, Bendigo’ and refresh the same HTTPS address. The new greeting appears, confirming the change worked.” The old brief brought the capture machine into the spoken line.

The model’s selection dropped a cutover time, a signed-out verification step and an access limit. A checked shortlist fixed those omissions in the evidence handed to the writer. The generated article still changed who checked the patch. Review the selected notes and read the finished draft against its sources. This replay gives no evidence of Prose parity.
