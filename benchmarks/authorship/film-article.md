## The argument on X

I’d called AI detectors unethical on X. My reasoning was that a detector can accuse the wrong person and give everyone else too much confidence in the verdict. Max Spero asked if I held every test with an error rate to that standard. Put that way, I’d have had to throw out quite a few useful tests. [My original post](https://x.com/loftwah/status/2128304806519546133)

[![Loftwah’s post about false accusations and false confidence, quoting Max Spero’s post about humanisers.](/campaign/maestro-authorship-20261203/loftwah-x-post.png)](https://x.com/loftwah/status/2128304806519546133)

## The 33 drafts

We pulled passages from old books and papers and kept the exact text from two local writing models. Pangram 4.1 and Tamarillo, the open detector, both got the same 92 passages and eight repeats. We’d planned 22 more. The method log explains why those were missing before either detector saw the text. [Registered method](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-method.md) · [Scored records](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-evidence.json)

Tamarillo read 22 of the 33 AI drafts and rewrites as Human. Pangram caught all **33**. Both got all **42 archived passages** right, and Pangram gave the same labels and percentages when we resubmitted eight passages. Pangram’s own English benchmark had 781,981 human texts and flagged 70, counting Mixed as an error. We had 42 human texts in this audit. To measure errors that rare we’d need a much bigger pile of writing. [Maestro results](https://composer.loftwah.com/share/authorship-research#classifications) · [Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1)

## Fourteen words in a 140-word passage

Lewis was willing to grant that Pangram rarely flags long human writing. He wanted to know what you could conclude from a Human result. He also reckoned you could pay to get one. We’ve left the claim about paid services for a separate test. [Lewis’s original post](https://x.com/ctjlewis/status/2128337029339476072)

[![Lewis’s post about rare false positives and the reliability of a Human-Written verdict, including his claim about paid humanisation.](/campaign/maestro-authorship-20261203/lewis-x-post.png)](https://x.com/ctjlewis/status/2128337029339476072)

We made 140-word passages from the same 17 sets of sources and varied how much came from the model. With **14 AI-written words** in each passage, ten came back Human. At 25% and 50%, all came back Mixed. In a longer example about transport, Pangram also called the passage Mixed. It put the model’s share at 33.1% of the characters. We’d put in 47.6%. [Mixture experiment](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md) · [Open the transportation example](https://composer.loftwah.com/share/authorship-research#mixed)

| Words from AI draft | Human | Mixed | AI |
| --- | ---: | ---: | ---: |
| 0% | 17 | 0 | 0 |
| **10%** | **10** | **7** | **0** |
| 25% | 0 | 17 | 0 |
| 50% | 0 | 17 | 0 |
| 75% | 0 | 10 | 7 |
| 90% | 0 | 0 | 17 |
| 100% | 0 | 0 | 17 |

## What happened when we shortened or edited the drafts

We tried four lengths and cuts for each of eight human–AI source pairs. Pangram got all 32 AI submissions and all 32 human submissions right, from the 55-word clips to the two 75-word halves joined back together. Those short clips were entirely from one source. The 140-word experiment above put a short block from one source inside another. [Short-excerpt results](https://github.com/loftwah/app-composer/blob/959dfca892fd7b34403494f4af9a4bf931c45018/benchmarks/authorship/short-bursts.md)

One edit of a paper on forests turned *could* into *must* and gave a count of **833 species**. The passage gave no such count. That was the edit we’d asked to keep the facts. We also tested an ordinary clarity rewrite. Of the 32 attempts across both methods, eleven came back too short to scan. The nine eligible edits of AI drafts still read as AI to Pangram. All twelve eligible edits of human originals came back Mixed. [Editorial results and exclusions](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md#two-score-blind-editorial-methods) · [Original paper](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0038621)

We also tried four drafts with three other edits. We changed the voice, rewrote from an outline and moved the paragraphs around. Pangram still called every version AI. An AI reviewer that hadn’t seen the detector scores found that all four outline rewrites lost or changed a material fact. [Four-draft pilot and fact review](#earlier-rewrites)

What if a person takes the draft back? Beemo found that expert edits could change detector results. A separate study found that people could edit model drafts closer to their own style, with a gap still visible between those edits and their unassisted writing. We haven’t run that comparison on our own material in Pangram 4.1. If you use someone’s reporting, cite it. Say where AI helped under the same disclosure rules you started with. [Beemo](https://aclanthology.org/2025.naacl-long.357/) · [Personal-style editing study](https://aclanthology.org/2026.acl-long.2030/)

Epoch AI used an older version, Pangram 3.3.2. It found 18 Human verdicts among 297 style imitations and zero flags on 495 genuine passages. Our tests used fixed edits. We left StealthGPT out because its terms restrict benchmarking. If I had to make a call about someone’s grade, I’d want to see their drafts and sources as well as the scan. [Epoch AI report](https://epoch.ai/data-insights/ai-detectors-false-negatives) · [StealthGPT terms](https://www.stealthgpt.ai/tos)

## How I’d humanize my own writing

When we cut the film opener, the first draft led with Pangram catching every AI draft. The part I’d actually tell somebody about was the passage where I could put my finger on fourteen AI-written words under a Human verdict. We moved that up. The 33 catches stayed in because they explain why it surprised me. Both versions are still available. [Compare the actual Maestro edits](#maestro-edits)

1. **Write the brief yourself.** Name one reader, the question they came for and what you actually think. Put your notes, source links and strongest first-hand detail next to the draft.
2. **Fix the substance before the sentences.** Move the strongest example up. Cut the warm-up. Replace a vague claim with a fact you can verify, or write a smaller claim. On a landing page, show the reader the thing they can do. In an article, show your source. In a script, say the line aloud and see whether you can get through it naturally.
3. **Give the model a few pieces of your own writing in the same format.** Ask for one pass that keeps the stance, quotes, numbers and uncertainty. Use the examples to show how you open and explain things. Mark facts that need a source so you can fill them in yourself.
4. **Take the draft back.** Rewrite the line you would never say. Read the piece aloud. Verify the names, quotes, numbers and qualifiers against your notes. Save the before and after, and say what AI helped with.
5. **If you have two versions, let readers choose before seeing a detector score.** Ask which they would publish and which line made them decide. In Maestro’s worksheet you can record the vote, check specificity, voice, structure, usefulness and trust, then download the review. Pangram can help you decide what to inspect once both versions are fixed. [Use the writing worksheet](#your-writing)

Here’s the brief I’d hand the model alongside the draft, notes and voice examples.

> Move the strongest verified detail to the opening. Keep my point of view, quotes, numbers and qualifiers intact. Use my examples for rhythm and word choice. Flag anything that needs my knowledge or a source. Return one edit with a short list of what changed.

### What “passes” can mean

Commercial humanizers typically offer a model rewrite with a style setting. Some workflows also select among several rewrites or use a detector to decide whether to try again. The research pack describes those designs. Our tests used fixed edits and saved every eligible result. A comparison against commercial services or detector-guided selection remains open. We also reviewed an open prompt-based editor, a tuned checkpoint and published paraphrase code. Their source is available for inspection and the named implementations were outside our measured comparison. [Open method review](https://github.com/loftwah/app-composer/blob/main/benchmarks/authorship/open-rewrite-methods.md)

One of our results shows how the number can change. We set a rule that counted a passage when Pangram estimated at least half of it was Human. **All 17 passages from the original 25%-AI group met that threshold. Pangram’s native verdict was Mixed on all 17.** The majority cutoff is our illustration. WriteHuman’s HumanizerBench methodology uses Pangram’s continuous Human share and averages it with other detector scores. HumanizerEval, built by the StealthGPT team, weights detector passes and a quality score. Phrasly’s own report averages detector-specific human scores, including scores on Mixed passages. Check who ran the benchmark, what the headline counts and whether the rewrite kept its facts. [Maestro’s scoring replay](https://github.com/loftwah/app-composer/blob/main/benchmarks/authorship/editorial-follow-up.md) · [HumanizerBench](https://humanizerbench.com/methodology/) · [HumanizerEval](https://www.humanizereval.com/methodology/) · [Phrasly](https://phrasly.ai/benchmarks)

The next benchmark tests what gets a reader’s vote. Start with the same brief, then compare the raw draft, a draft edited with a voice guide, a draft edited for source-backed specifics and that last draft after a real human edit. Record reader preference, factual changes and editing time. The two Maestro examples have recorded source checks. The wider comparison still needs blinded readers. [Protocol and research coverage](https://github.com/loftwah/app-composer/blob/main/benchmarks/authorship/editorial-follow-up.md#how-maestro-used-the-research-pack)

## Why I want you to know AI helped

We gave a local model a passage published in 2012 and asked for a critique. Then we took none of its suggestions. Every one of the **1,287 bytes** was identical across the two copies. We didn’t run a detector. The point was that an edit history can tell you something the final text never will. [See the byte comparison](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-provenance-demo.json)

AI helped organise the research and draft this article and the script. The presenter and voice in the video are my HeyGen versions. I chose the questions, argued about the edit and decided what I was prepared to put my name on.

Thanks to Max and the Pangram team for having the argument in good faith and for contributing follow-up research credits. I paid for the first registered audit. We set the questions and kept the results, even the awkward ones. I used to think a detector couldn’t pick up a useful signal. Now I’d use that signal to work out what to look at next, then ask for drafts and sources and give the writer a chance to be heard. [Funding and methods](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md) · [Review policy](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/ethics-and-decision-policy.md)

## Read the transport example

The side-by-side view shows the published research excerpt and the local model’s text. Open Pangram’s result and compare where it puts the boundary with where we joined the two sources. The exact inputs are in the download. [Open the example](https://composer.loftwah.com/share/authorship-research#mixed) · [Download the evidence](https://composer.loftwah.com/share/authorship-research#archive)
