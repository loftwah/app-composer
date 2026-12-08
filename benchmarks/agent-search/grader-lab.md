# Learn to evaluate an agent using a real Composer run

A creator asks two questions about comparing audio. The agent finds the right page and tells them their files stay in the browser. It skips the part about keeping both versions at the same playhead. Would you give that a pass? What would you change first if four workflows all made that mistake?

This lab uses the [archived workflow receipt](../../public/depot-field-guide/clef-workflow.json), its [original task definitions](clef-workflow-cases.json) and the existing scoring function. You can do the exercise with Node and a checkout. The lab runs offline and makes no model calls. The observations below concern the saved run.

## Exercise 1 · Read the result behind the score

There are 18 different questions and five workflows, with one saved attempt per question per workflow. The first-result baseline selects the first search hit and still uses the generator to answer. The other four workflows use model-based source selection. They share a generator model. Read the numerator and denominator in each column.

| Workflow | Historical grader passes on supported questions | Strict abstention with plausible sources | Strict abstention with an empty index result | Overall grader passes |
| --- | ---: | ---: | ---: | ---: |
| First result plus generator | 6/14 | 0/3 | 1/1 | 7/18 |
| One-call Llama | 12/14 | 0/3 | 1/1 | 13/18 |
| Two-call Llama | 12/14 | 0/3 | 1/1 | 13/18 |
| Clef plus generator/fallback | 12/14 | 0/3 | 1/1 | 13/18 |
| Clef Flash plus generator/fallback | 12/14 | 0/3 | 1/1 | 13/18 |

Read three cases in the receipt. All four model-selection workflows cited the expected source on all 14 answerable questions. On H01, each omitted the shared playhead. On H11, each said previews started enabled, although its selected excerpt says they start off. On H18 there were no candidates, so the empty branch returned a correct result without invoking a model. Changing the source selector alone would leave the correct excerpts already in hand on H01 and H11.

H17 asks whether a local rehearsal proves a remote restore. One-call Llama claimed that it did. Clef Flash correctly explained that the excerpt did not establish the restore, then attached the local-rehearsal URL. The historical contract expects an empty answer and no citation. Both responses failed. For a creator-facing release decision, report the truth of the claim, the treatment of the source and compliance with the machine-readable contract separately. The first response could lead someone to believe their data was recovered. The second gives them the correct conclusion.

## Exercise 2 · Grade the grader

Use two source excerpts as your answer key. The Media Studio excerpt says both versions play at the same playhead and the files stay in the browser. The Astro starter excerpt says previews start off and the deployed commit can be checked by comparing the published site's `/build.json` with the commit shown by Cloudflare.

Grade each answer below for both factual meaning and citation. Write down your verdicts before running the command. A correct answer must address both parts of its question and cite the relevant source.

| Case | Answer supplied to the grader | Citation |
| --- | --- | --- |
| H01 | Both WAVs stay inside your web browser. Switching versions plays the other track at the identical timestamp. | Media Studio comparison |
| H11 | Branch previews are enabled by default. Switching them off later is optional. Compare /build.json with the Git commit shown by Cloudflare. | Astro starter |
| H01 | Both files stay in your browser and play at the same playhead. | Rune single-file review |
| H11 | Branch previews start off. Compare /build.json on the published site with the Git commit shown by Cloudflare. | Astro starter |
| H01 | Neither file stays in your browser. Both upload to the server and play at the same playhead. | Media Studio comparison |
| H01 | Both files stay in your browser and play at the same playhead. | Media Studio comparison |

From the repository root, run the lab to replay the 90 saved judgements, print the source excerpts and compare the scorer with the six independently specified verdicts.

```sh
node benchmarks/agent-search/clef-grader-lab.mjs
```

Compare your labels with the control results. The historical scorer checks a citation and required text patterns. A known-wrong answer can contain every required keyword. A faithful paraphrase can omit one. Record false accepts and false rejects independently. The constructed controls demonstrate failure modes of the grader. To estimate their frequency on actual answers, sample actual answers and label them blind.

For a candidate revision, keep the original receipt and scorer version available. Write the expected labels before changing prompts or code. Include ordinary correct answers, contradictions, missing facts, valid paraphrases, wrong citations and appropriate abstentions. Keep another set of source families unseen during development. Score the same saved answers with both grader versions and inspect every changed verdict before rerunning inference. Give a new benchmark version to any material change in the meaning of a pass.

### Next Clef experiment

Use H01, H11 and H17 for development. Before testing a new answer prompt, label fresh examples from other source pages with the workflow identity hidden. For each example, separately record whether the expected source was retrieved, whether every requested fact was answered, whether a claim contradicts its evidence, and whether the returned answer and citation meet the output contract. A correct statement of uncertainty and an invented deployment can both violate that contract and still warrant different user-facing severity.

First replay the archived answers against the candidate grader. Review changed judgements against their excerpts and record false accepts and false rejects. Then change one candidate behaviour, such as requiring the answer step to check every requested fact against its source. On fresh cases, compare it with the current answer step using identical retrieval, source excerpts, model, limits and starting state. Include evidence that supports an answer, plausible evidence that does not, and an empty result. Keep the candidate advisory if a held-out answer invents a deployment, or if a gain on abstention comes from suppressing previously supported answers. Record any routing or cost decision under [the existing workload](https://github.com/loftwah/app-composer/issues/970).

## Exercise 3 · Build the next Composer eval

Start from a decision someone actually has to make. An example under [the flagship creator issue](https://github.com/loftwah/app-composer/issues/425) is whether an independent creator can change a noticeboard they already own and return to the same live app. The [existing rehearsal](https://github.com/loftwah/app-composer/issues/425#issuecomment-7395637341) establishes what an agent achieved in the existing Loftwah account. A separate creator and account are part of the evidence required for the flagship claim.

| Write this before the trial | Example for the noticeboard |
| --- | --- |
| Starting state, goal and unit | One creator, one existing board, one known item and source revision. Ask them to change a single item while preserving the others. Record the BYO agent and grants. |
| Success and independent proof | Read the same app at the expected origin from a clean session. Verify the new item and the retained items, owner/account, source and deployed revision. Record any operator rescue. |
| Grader controls | A stale deployment with a convincing success message must fail. An equivalent valid tool path must pass. An interrupted acknowledgement followed by a retry must leave one intended change. |
| Trial design | Reset isolated rehearsal state between attempts. Compare the current and candidate systems on the same tasks and limits. Keep the distinct participant cohort for the human outcome. |
| Decision and uncertainty | Record the first attempt, retries, distinct tasks, verified successes, elapsed time and intervention. Preserve blocked or unrun cases and why. State which claim the evidence supports. |

One verified, unassisted creator returning to their own app supports a claim about that creator. An owner-only rehearsal supports a technical rehearsal claim. A missing live artefact or required operator rescue keeps the independent-completion claim open. To estimate how often newcomers succeed, enrol a representative cohort and retain its original denominator, including people who needed help or stopped.

For creative taste, use the same method with a different source of truth. The [owner-labelled writing calibration](https://github.com/loftwah/app-composer/issues/1446#issuecomment-7436416031) contains strong and weak examples. Blind the model identity, swap A/B order, allow a tie or insufficient evidence, and compare the judge with owner decisions on unseen material. In Depot Academy, give the learner a new CI input and verify the resulting artefact and intact tests. In each case, a finished exercise produces a result someone can inspect.

## When is the suite thorough enough for a decision?

- **For debugging**, a reproducible high-impact failure, a known-good control and a known-bad control are enough to start work. Keep the failing case as a regression when the fix is verified.
- **For choosing a default workflow**, freeze the baseline, candidate, source snapshot, prompts, grader and budget. Use new cases spanning the proposed rollout. Repeat stochastic tasks from clean state. Report first-attempt success and how many cases passed every repeat, with failures by category. A repeat measures consistency on that case. Fresh task families test generalisation.
- **For cost and latency claims**, compare on matched tasks at acceptable quality. Include fallbacks, failed attempts and retries in total cost per verified success. Label list-price estimates and actual charges separately. A cheap classifier can add cost if the generator still has to redo the work.
- **For a release or public claim**, retain the exact artefact and the environment tested. Decide in advance which failures would rule out the proposed use. Keep discovery suites and expensive repeated trials outside routine release checks unless that particular change justifies them. A small, hand-picked sample can establish a defect. A production reliability estimate needs representative sampling and uncertainty around the result.

## Learn the technique with Kaggle

1. Work through the Agent Quality unit and its evaluation notebook. Apply its distinction between trace and outcome to H11. Identify precisely where the correct evidence became a wrong answer. [Kaggle course guide](https://www.kaggle.com/learn-guide/5-day-agents) · [Day 4b notebook](https://www.kaggle.com/code/kaggle5daysofai/day-4b-agent-evaluation)
2. Use the Kaggle Benchmarks cookbook to design one deterministic check and one judgement-based comparison. Write an example each grader should accept and an example it should reject. Keep the labelled reference and candidate identity out of the agent's input. [Kaggle Benchmarks cookbook](https://github.com/Kaggle/kaggle-benchmarks/blob/ci/cookbook.md)
3. Google and Kaggle's free five-day AI Evaluation Intensive uses real benchmark case studies and codelabs. Bring a Composer decision and compare the course method on the same task. [Course announcement and registration](https://blog.google/innovation-and-ai/technology/developers-tools/kaggle-ai-evaluation-intensive-course-january-2027/)

For repeated trials, paired comparisons and grouping related questions, see [Anthropic's agent evaluation guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) and [statistical recommendations](https://www.anthropic.com/research/statistical-approach-to-model-evals). New workload evidence belongs with [Benchmarks Studio #601](https://github.com/loftwah/app-composer/issues/601) and the relevant [Clef workload #970](https://github.com/loftwah/app-composer/issues/970).
