## I picked a fight with a detector

I said an AI detector that could falsely accuse somebody, or give people false confidence, was unethical. Max Spero asked whether I’d apply that rule to every test with a nonzero error rate. Fair question. I’d gone straight from “this can be misused” to “the whole thing is a bad idea.” [My original post](https://x.com/loftwah/status/2128304806519546133)

[![Loftwah’s post about false accusations and false confidence, quoting Max Spero’s post about humanisers.](/campaign/maestro-authorship-20261203/loftwah-x-post.png)](https://x.com/loftwah/status/2128304806519546133)

## The result that made me take Pangram seriously

We gave Pangram 4.1 and the open detector Tamarillo the same texts. We knew the source because we’d pulled archival passages from books and papers and saved the exact outputs of two local writing models. The registered audit included 92 distinct passages and eight exact repeats. Another 22 planned items were unavailable before scoring, with reasons in the records. [Registered method](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-method.md) · [Scored records](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-evidence.json)

Both detectors called all **42 archived passages Human**. Pangram called all **33 AI drafts and rewrites AI**. Tamarillo called 22 of those 33 Human. On eight exact repeats, Pangram returned the same labels and shares. That’s a real difference on the same writing. Our curated sample is much smaller than Pangram’s own test, which reports 70 flags on 781,981 human texts under its English benchmark rules, counting Mixed as an error. We can compare results on our sample. A rare-error rate takes a much bigger test. [Maestro results](https://composer.loftwah.com/share/authorship-research#classifications) · [Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1)

## Fourteen words that changed the question

Lewis granted that Pangram rarely flags long human writing. Then he asked the question I’d missed. If the result says Human, what can you actually conclude? He also argued that paying could get you that result. That’s a claim about commercial services and needs its own test. [Lewis’s original post](https://x.com/ctjlewis/status/2128337029339476072)

[![Lewis’s post about rare false positives and the reliability of a Human-Written verdict, including his claim about paid humanisation.](/campaign/maestro-authorship-20261203/lewis-x-post.png)](https://x.com/ctjlewis/status/2128337029339476072)

We mixed known human and AI passages, keeping the total at 140 words and using the same 17 source families at each level. Add **14 AI words**, and ten of the 17 results still said Human. Bump the AI share to 25% or 50%, and every example in those groups came back Mixed. Earlier, in a larger splice about transportation, Pangram saw a mix but estimated 33.1% AI characters when we’d put in 47.6%. A label can be right while the percentage is off. [Mixture experiment](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md) · [Open the transportation example](https://composer.loftwah.com/share/authorship-research#mixed)

| Words from AI draft | Human | Mixed | AI |
| --- | ---: | ---: | ---: |
| 0% | 17 | 0 | 0 |
| **10%** | **10** | **7** | **0** |
| 25% | 0 | 17 | 0 |
| 50% | 0 | 17 | 0 |
| 75% | 0 | 10 | 7 |
| 90% | 0 | 0 | 17 |
| 100% | 0 | 0 | 17 |

## Could you get away with it?

**Cut it into bursts?** We sent 55 words, two separate 75-word halves, and those same 150 words joined. All 32 AI submissions still came back AI, and all 32 human submissions still came back Human. Those are four measurements of each of eight human–AI source pairs. Cutting a fully generated passage shorter and putting a small generated block inside human writing produced different outcomes here. [Short-excerpt results](https://github.com/loftwah/app-composer/blob/959dfca892fd7b34403494f4af9a4bf931c45018/benchmarks/authorship/short-bursts.md)

**Ask AI to make it sound human?** An ordinary clarity rewrite and a rewrite asked to keep the facts both gave us the same result. All nine eligible AI-origin rewrites stayed AI. All twelve eligible rewrites of human originals became Mixed. Eleven of the 32 attempts missed the length floor. In one paper on forests, the “careful” edit turned *could* into *must* and introduced a count of **833 species** the passage didn’t supply. A detector verdict wouldn’t have caught that error for me. [Editorial results and exclusions](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md#two-score-blind-editorial-methods) · [Original paper](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0038621)

**Tell a model to change the voice or start over?** In a separate four-draft pilot, Pangram still labelled every full voice rewrite, every rebuild from a factual outline and every paragraph reflow AI. In a score-blind AI review, all four rebuilds lost or changed a material fact. That gives me a reason to check what survived the rewrite even when it reads more cleanly. [Four-draft pilot and fact review](#earlier-rewrites)

**Rewrite it yourself, like at school?** A person who takes over the argument, adds their own reporting and writes new prose changes who did the work. Beemo found expert edits could change detector results on its benchmark. Another study found that people moved model drafts closer to their own style by editing them, with a measurable gap to their unassisted writing. We still need to measure what a human rewrite does to Pangram 4.1 on our material. Rephrasing a source still leaves you owing a citation, and any AI use still belongs in the disclosure your audience requires. [Beemo](https://aclanthology.org/2025.naacl-long.357/) · [Personal-style editing study](https://aclanthology.org/2026.acl-long.2030/)

I wouldn’t bet on fooling Pangram from these results. I also wouldn’t bet someone’s grade on a single verdict. Epoch AI found 18 Human verdicts among 297 style-imitation passages on the older Pangram 3.3.2, alongside zero flags on 495 genuine passages. We tested our own fixed edits, with no detector feedback. We left StealthGPT outside the study because its terms restrict benchmarking, and the promise that you can pay for a Human result is still an open question for 4.1. [Epoch AI report](https://epoch.ai/data-insights/ai-detectors-false-negatives) · [StealthGPT terms](https://www.stealthgpt.ai/tos)

## How I’d humanize my own writing

I’d start with the bit I could tell you without looking at the draft. For this story, it was fourteen AI-written words I could point to, and the Human verdict on the same passage. We had an opener that led with Pangram catching every AI draft. We moved the fourteen words to the first line and kept the 33 audit results as the reason I found it surprising. You can read both versions and see what the source checks verified. [Compare the actual Maestro edits](#maestro-edits)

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

Look at this film. AI helped organise the research and draft the script and article. You’re hearing my HeyGen voice and seeing my digital presenter. I chose the questions, argued about the edit and decided what I was prepared to put my name on. I’d like you to see the work those tools saved me and the calls I still had to make.

Thanks to Max and the Pangram team for having the argument in good faith and for contributing follow-up research credits. I paid for the first registered audit. We set the questions and kept the results, even the awkward ones. I used to think a detector couldn’t pick up a useful signal. Now I’d use that signal to work out what to look at next, then ask for drafts and sources and give the writer a chance to be heard. [Funding and methods](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md) · [Review policy](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/ethics-and-decision-policy.md)

## Try it in Maestro

Open the transportation example. Read the original research excerpt, then read the section we supplied from a local model. Inspect Pangram’s label and the original source boundaries. In **Maestro**, formerly App Composer, you can trace the question through the exact inputs and download the results yourself. That’s what I want out of a project like this. If I have to unlearn something tomorrow, give me the evidence that will do it. [Open the example](https://composer.loftwah.com/share/authorship-research#mixed) · [Download the evidence](https://composer.loftwah.com/share/authorship-research#archive)
