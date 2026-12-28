# Would you make friends sign up to see a quiz result?

The longest quiz asked 18 questions and hid the result behind sign-up. Two scoring methods picked it twice. We had put it last before the run. If we had used these scores to cut the shortlist, we could have dropped an idea before anyone got a chance to try it.

**Reject automatic ranking for this task.** Keep synthetic reactions as brainstorming material only. The trial failed its own controls. We still have no evidence of which quiz people would choose.

[Replay the checks in Benchmarks Studio](https://composer.loftwah.com/benchmarks/suites#ssr-01) · [Frozen protocol](protocol.json) · [Research question](https://github.com/loftwah/app-composer/issues/1072)

## What changed when we asked twice?

We compared four fictional Friday night quizzes. The cheap rule favoured short, editable invitations that people could preview before sharing. Its order was B, D, C, A. It is a design assumption. No owner or customer ranked these cards.

| Quiz | Direct rating | Second model reading the reply | Semantic similarity rating |
| --- | ---: | ---: | ---: |
| A · 18 questions, sign-up, generic result | 3.49 | 1.55 | 3.74 |
| B · Three questions, editable invitation | 3.09 | 1.61 | 3.55 |
| C · Friends vote, votes visible by link | 3.07 | 1.58 | 3.56 |
| D · Quiet, untimed plan available offline | 3.27 | 1.63 | 3.45 |

Each value is a model-derived mean on a scale from 1 to 5. The [local records](local.json) contain 30 main trials per card across five hypothetical jobs, three situations and two rounds. We shuffled the first round and reversed the second. The 40 additional trials changed one detail for the first job and situation. They removed the persona, named the quiz, introduced a price, contradicted a preference or added an unfamiliar term.

Direct scores were deterministic. The second model changed its winner from B to D. Similarity scoring picked A in both rounds with either set of reference sentences. Mean total variation between paired distributions was 0 for direct scoring, 0.081 for the second model and 0.197 for similarity scoring. The score assigned to each response is a distribution over five options. None of the methods measures demand.

All 120 main responses yielded scores. Only 99 finished within the token cap, below the 90% completeness threshold. The table retains truncated responses. Excluding them still puts A first by similarity in both rounds, with 28 complete A responses, 21 B, 23 C and 27 D. With the persona removed, the similarity winner in the small control comparison changed from A to C. With the unfamiliar term it changed to B. These are two trials per control per card. They cannot establish a price effect or validate a segment.

One complete reply rejected D because it supposedly lacked a screen-reader friendly plan. The card explicitly offers that plan. Another generated reply treated a quiz as practice for listening skills, a feature absent from the cards. Another repeated the same assertion until cut off. A useful follow-up question for a person would be whether they want their votes visible to everyone with the link. A model cannot supply consent or answer for the group.

## Does a decision model help?

We used the existing Workers AI account and allowance checks. Each model saw four cards with the first job and situation, then separately the four matching first-round replies without the cards. Three of those four replies (A, B and C) reached the length cap. We reversed the entry, question and choice order together. The [full distributions](decision.json) cover interest, intent, objection and preference with an explicit unknown option. These calls measure sensitivity to framing. The model sees all four entries at once.

| Model | Cards, original then reversed | Replies, original then reversed |
| --- | --- | --- |
| [Clef-flash](https://developers.cloudflare.com/workers-ai/models/clef-flash/) | B → C | C → C |
| [Clef](https://developers.cloudflare.com/workers-ai/models/clef/) | B → B | C → C |

Neither result justifies a switch. The larger model was more stable on the cards in this one comparison. Both models preferred a different reply from the similarity method’s overall winner. [Jev](https://docs.typesafe.ai/models) and the paper’s external embedding route had no separate authorisation for this trial. We did not send data to them.

Eight successful batches on 28 December 2026 used 18,800 input tokens, zero output tokens and 2.730 seconds of summed request time. No retries. The [listed rates](https://developers.cloudflare.com/workers-ai/platform/pricing/) imply 237.57 neurons and US$0.0026132 before allowance. The free allocation check passed with a reserve before each pair and request. No additional spend was authorised. The invoice delta was not independently measured. The local run took 29.664 seconds including loading and checks, with 51,990 language-model input tokens and 3,524 generated tokens. Local electricity was unmetered.

| Evidence | Outcome |
| --- | --- |
| Synthetic preflight | Failed the frozen control. Keep for brainstorming only. |
| Human stated preference | Blocked. No separate consented panel or unseen validation set. |
| Actual use | Unobserved |
| Conversion | Unobserved |
| Paid purchase | Unobserved |

Agreement with people, calibration, uncertainty around human preference, false positives, missed niche choices, subgroup performance and cost per useful decision are unknown. No survey, tracking, pricing test, customer feature or recurring inference was enabled. Only reconsider with a separate consented holdout under the [frozen rule](protocol.json).

## Reproduce the evidence

From the repository root, run these commands offline. The first checks the frozen outcomes and the second prints every distribution, including both anchor sets, the controls, completion sensitivity, latency and usage.

```sh
node benchmarks/runner.mjs --suite SSR-01
node benchmarks/audience/analyse.mjs
node --test tests/audience-pilot.test.mjs
```

The [local script](pilot.py) uses Python 3.12 on Apple silicon with these [versions](versions.txt). Supply local snapshots of [SmolLM2 360M](https://huggingface.co/mlx-community/SmolLM2-360M-Instruct/tree/5d5e6fee5beb5d4d4d85e2203ef23e1230a9aac7) and [SmolLM2 135M](https://huggingface.co/mlx-community/SmolLM2-135M-Instruct/tree/422de227b90002f443a21a58b1087f6ee7632731), followed by a directory with [BGE](https://huggingface.co/BAAI/bge-base-en-v1.5/tree/a5beb1e3e68b9ab74eb54cfd186867f64f240e1a) tokenizer.json and onnx/model.onnx saved as model.onnx. Run `python benchmarks/audience/pilot.py GENERATOR JUDGE EMBEDDING > fresh.json` with those paths. A fresh sample may differ. The recorded replay uses the original bytes. No remote service is required for either command. [Decision requests](decision.mjs) are separate, restricted to the frozen synthetic inputs, with an explicit opt-in and a new output file.

The generator scores the next token conditional on the five digits. The smaller judge sees only the generated reply. The digits captured just 12.6% of its next-token mass on average, compared with 73.2% for direct scoring. Treat the forced judge choice cautiously. Both models are from the same family.

We used the [Maier et al. paper](https://arxiv.org/html/2510.08338v3) for the method. Its survey correlation on consumer goods does not establish software adoption. We wrote two original anchor sets before sampling. For each set we shifted the cosine similarities by their minimum and normalised, using equal weights across sets and abstaining on a flat set. The local BGE CLS vectors differ from the paper’s embeddings and do not test hosted embedding performance. The [reference implementation](https://github.com/pymc-labs/semantic-similarity-rating/tree/3b18dccb9bca1973ee7b63e32ef4c689dde86833) from PyMC Labs has an Apache-2.0 licence file and MIT wording in the README. We inspected its tests and checked the math independently. No upstream source or weights are redistributed.
