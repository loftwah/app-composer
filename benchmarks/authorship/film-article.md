## I picked a fight with a detector

I said an AI detector that could falsely accuse somebody, or give people false confidence, was unethical. Max Spero asked whether I’d apply that rule to every test with a nonzero error rate. Fair question. I’d gone straight from “this can be misused” to “the whole thing is a bad idea.” [My original post](https://x.com/loftwah/status/2128304806519546133)

[![Loftwah’s post about false accusations and false confidence, quoting Max Spero’s post about humanisers.](/campaign/maestro-authorship-20261203/loftwah-x-post.png)](https://x.com/loftwah/status/2128304806519546133)

## The result that made me take Pangram seriously

We gave Pangram 4.1 and the open detector Tamarillo the same texts. We knew the source because we’d pulled archival passages from books and papers and saved the exact outputs of two local writing models. The registered audit included 92 distinct passages and eight exact repeats. Another 22 planned items were unavailable before scoring, with reasons in the records. [Registered method](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-method.md) · [Scored records](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/audit-1-evidence.json)

Both detectors called all **42 archived passages Human**. Pangram called all **33 AI drafts and rewrites AI**. Tamarillo called 22 of those 33 Human. On eight exact repeats, Pangram returned the same labels and shares. That’s a real difference on the same writing. Our curated sample is much smaller than Pangram’s own test, which reports 70 flags on 781,981 human texts under its English benchmark rules, counting Mixed as an error. We can compare results on our sample. A rare-error rate takes a much bigger test. [Maestro results](https://composer.loftwah.com/benchmarks/authorship/audit#classifications) · [Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1)

## Fourteen words that changed the question

Lewis granted that Pangram rarely flags long human writing. Then he asked the question I’d missed. If the result says Human, what can you actually conclude? He also argued that paying could get you that result. That’s a claim about commercial services and needs its own test. [Lewis’s original post](https://x.com/ctjlewis/status/2128337029339476072)

[![Lewis’s post about rare false positives and the reliability of a Human-Written verdict, including his claim about paid humanisation.](/campaign/maestro-authorship-20261203/lewis-x-post.png)](https://x.com/ctjlewis/status/2128337029339476072)

We mixed known human and AI passages, keeping the total at 140 words and using the same 17 source families at each level. Add **14 AI words**, and ten of the 17 results still said Human. Bump the AI share to 25% or 50%, and every example in those groups came back Mixed. Earlier, in a larger splice about transportation, Pangram saw a mix but estimated 33.1% AI characters when we’d put in 47.6%. A label can be right while the percentage is off. [Mixture experiment](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md) · [Open the transportation example](https://composer.loftwah.com/benchmarks/authorship/audit#mixed)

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

**Rewrite it yourself, like at school?** You could change the result by genuinely writing a new piece. We tested a model doing the editing, so we have no measured success rate for a person rewriting an AI draft. At school you could put every sentence in your own words and still owe the source a citation. Same here. If you used AI, follow the disclosure rules of whoever’s reading or assessing the work.

I wouldn’t bet on fooling Pangram from these results. I also wouldn’t bet someone’s grade on a single verdict. Epoch AI found 18 Human verdicts among 297 style-imitation passages on the older Pangram 3.3.2, alongside zero flags on 495 genuine passages. We tested our own fixed edits, with no detector feedback. We left StealthGPT outside the study because its terms restrict benchmarking, and the promise that you can pay for a Human result is still an open question for 4.1. [Epoch AI report](https://epoch.ai/data-insights/ai-detectors-false-negatives) · [StealthGPT terms](https://www.stealthgpt.ai/tos)

## Why I want you to know AI helped

We gave a local model a passage published in 2012 and asked for a critique. Then we took none of its suggestions. Every one of the **1,287 bytes** was identical across the two copies. We didn’t run a detector. The point was that an edit history can tell you something the final text never will. [See the byte comparison](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-provenance-demo.json)

Look at this film. AI helped organise the research and draft the script and article. You’re hearing my HeyGen voice and seeing my digital presenter. I chose the questions, argued about the edit and decided what I was prepared to put my name on. I’d like you to see the work those tools saved me and the calls I still had to make.

Thanks to Max and the Pangram team for having the argument in good faith and for contributing follow-up research credits. I paid for the first registered audit. We set the questions and kept the results, even the awkward ones. I used to think a detector couldn’t pick up a useful signal. Now I’d use that signal to work out what to look at next, then ask for drafts and sources and give the writer a chance to be heard. [Funding and methods](https://github.com/loftwah/app-composer/blob/5f3c549890b26f79e6de1c9e08193f92329cb3c0/benchmarks/authorship/stress-test-2.md) · [Review policy](https://github.com/loftwah/app-composer/blob/2c418177147af717fcf0dda821833f4f0e8ee16f/benchmarks/authorship/ethics-and-decision-policy.md)

## Try it in Maestro

Open the transportation example. Read the original research excerpt, then read the section we supplied from a local model. Inspect Pangram’s label and the original source boundaries. In **Maestro**, formerly App Composer, you can trace the question through the exact inputs and download the results yourself. That’s what I want out of a project like this. If I have to unlearn something tomorrow, give me the evidence that will do it. [Open the example](https://composer.loftwah.com/benchmarks/authorship/audit#mixed) · [Download the evidence](https://composer.loftwah.com/benchmarks/authorship/audit#archive)
