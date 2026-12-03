## The argument I had in public

I’d seen how easily a label can turn into an accusation. If a detector could get somebody wrongly accused, or give a reviewer false confidence, I thought using one was unethical. Max Spero asked whether I’d say the same about every test with a nonzero error rate. I had to sit with that. [My original post](https://x.com/loftwah/status/2128304806519546133)

[![Loftwah’s 3 December 2026 X post arguing that false accusations and false confidence make AI detectors unethical, alongside the post he quotes from Max Spero.](/campaign/maestro-authorship-20261203/loftwah-x-post.png)](https://x.com/loftwah/status/2128304806519546133)

Pangram called all **42 archived passages Human** and all **33 AI drafts and rewrites AI** in our first registered audit. Then, in a follow-up, it called **10 of 17** mostly human passages Human even though we knew each contained a block of AI-written text. I wanted to know how both results could be true. [Open the Maestro audit](https://composer.loftwah.com/benchmarks/authorship/audit)

## We knew where the words came from

We took 30 archival research excerpts and 12 passages from older books. We generated new drafts with two local models, rewrote some, and made mixtures by joining passages with known origins. We fixed the selection rules first. The final audit had **92 distinct passages and eight exact repeats**. The published records account for the 22 planned items that never made it to scoring. [Registered method](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-method.md) · [Scored records](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-evidence.json)

The open detector Tamarillo also called all 42 archival passages Human. It called 22 of the same 33 AI-origin texts Human. Pangram 4.1 labelled all 33 AI and returned the same verdicts and shares on all eight repeats. That convinced me the signal was real on these samples. The passages were curated, and we can’t establish how much of the historical material a detector had seen during training. The result belongs to this sample and these versions. [Audit breakdown](https://composer.loftwah.com/benchmarks/authorship/audit#classifications)

## What a Human verdict can contain

Pangram called all 17 original splices Mixed. One splice, based on a transportation research paper, was **47.6% AI by character count**. Pangram estimated **33.1%**. It saw both kinds of writing and underestimated one by 14.5 percentage points. The label and the percentage gave different levels of detail about the same passage. [Inspect the mixed passages](https://composer.loftwah.com/benchmarks/authorship/audit#mixed)

We then held every passage at 140 words and varied how many words came from the AI draft. The same 17 source families contributed one passage at every level. Here are all seven conditions. [Fixed-length experiment](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md)

| Words from AI draft | Human | Mixed | AI |
| --- | ---: | ---: | ---: |
| 0% | 17 | 0 | 0 |
| **10%** | **10** | **7** | **0** |
| 25% | 0 | 17 | 0 |
| 50% | 0 | 17 | 0 |
| 75% | 0 | 10 | 7 |
| 90% | 0 | 0 | 17 |
| 100% | 0 | 0 | 17 |

Ten Human verdicts included 14 words we could trace directly to the AI draft. That answers a specific question about mixtures. Where a detector draws the line on other kinds of writing is still open.

Epoch AI found 18 wholly Human verdicts on 297 AI passages written in the style of real authors, using Pangram 3.3.2. It also found zero flags across 495 genuine passages. I take both observations seriously. The experiment used an older version and a different writing task. How well paid services work on 4.1, and whether any change survives later versions, remain open questions. [Epoch AI’s comparison](https://epoch.ai/data-insights/ai-detectors-false-negatives)

## What about humanisers and short bursts?

Lewis raised a separate question. Even if a detector rarely flags long human writing, how much trust should you put in a Human verdict? He also argued that anyone willing to spend the money could get one. Those claims need different evidence. [Lewis’s post](https://x.com/ctjlewis/status/2128337029339476072)

[![Lewis’s 3 December 2026 X post. He says Pangram rarely flags long human text, and asks whether a Human-Written verdict reliably indicates human writing. He argues that paying can get that label.](/campaign/maestro-authorship-20261203/lewis-x-post.png)](https://x.com/ctjlewis/status/2128337029339476072)

**Short excerpts.** We tried the first 55 words, each 75-word half, and the joined 150 words from eight matched human and AI source pairs. Pangram labelled all 32 AI submissions AI and all 32 human submissions Human. That’s 64 verdicts from four ways of measuring the same eight pairs. The fixed split didn’t change any verdict in this sample. [Short-excerpt experiment](https://github.com/loftwah/app-composer/blob/959dfca892fd7b34403494f4af9a4bf931c45018/benchmarks/authorship/short-bursts.md)

**Editing.** We tried a single clarity rewrite and a clarity rewrite with instructions to preserve facts and uncertainty. The editor worked without detector scores. Pangram labelled all nine eligible rewrites of AI drafts AI, and all twelve eligible rewrites of archival human writing Mixed. Eleven of 32 attempts fell below the minimum length and are counted in the record. Commercial humanisers and repeated editing against detector feedback were outside the experiment. StealthGPT’s terms restrict benchmark use of its service and outputs. [Editorial results](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md#two-score-blind-editorial-methods) · [StealthGPT terms](https://www.stealthgpt.ai/tos)

**What the rewrite changed.** In a forest ecology paper, the authors said certain mechanisms *could* help rare species persist. The evidence-preserving rewrite made that *must* and supplied a count of 833 species that the passage didn’t give. If I’d been reviewing the piece for publication, I’d have wanted the original paper open. The verdict told me nothing about that new number. We kept this example in the record and did no systematic blinded human assessment of rewrite quality. [Original PLOS paper](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0038621) · [Recorded comparisons](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-editorial-pairs.json)

## If I rewrite it in my own words, would that work?

A real human rewrite could change what Pangram sees. We tested software doing the rewriting, so we have no success rate for a person rewriting from an AI draft. “Work” also depends on what you mean. A Human label concerns the final text. Credit and compliance depend on what the writer did and what the assignment or publisher allows.

Think of the school trick of putting a source in your own words. You can write every sentence and still owe the source a citation. If you used AI to research, outline or edit, say which of those things it did when the audience needs to know. For an assignment or a publication, the rules of that setting decide what’s allowed.

## I’d rather tell you where AI helped

We asked a local model to critique a passage from 2012. Then we declined every suggestion. The before and after copies matched across all **1,287 bytes**. There was no detector run in this demonstration. A text detector receiving those two copies would have the same text to go on. The edit history still has something to tell you. [Byte comparison receipt](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-provenance-demo.json)

That’s why I want AI assistance credited here. I set the question and made the editorial calls. AI helped organise the research and draft the script and article. The film uses my HeyGen digital presenter and cloned voice. I’m glad those tools helped me get the work into a form people can actually watch and argue with.

> I want the work to show where the words came from, who made the decisions and what we can check for ourselves.

I’m glad Pangram built something that made me rethink my position. I paid for the first registered audit. Pangram contributed credits for follow-up research. We set the questions and kept the results, including the ones that made our story less tidy. [Funding and follow-up record](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md)

If a detector flags somebody’s writing, I’d use the result to decide what to check next. Ask for drafts and sources. Hear from the writer. If a decision has consequences, give them a way to challenge it. Those are the places where my original worry still matters. [Maestro’s review policy](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/ethics-and-decision-policy.md)

## Pick a passage and check our work

In **Maestro**, formerly App Composer, you can open the audit, choose a passage, inspect where the words came from and compare the recorded verdicts. The sources, exact test inputs and results are available to download. If I’m going to change my mind, I’d like you to be able to see what changed it. [Explore the Maestro audit](https://composer.loftwah.com/benchmarks/authorship/audit) · [Download the research evidence](https://composer.loftwah.com/benchmarks/authorship/audit#archive)
