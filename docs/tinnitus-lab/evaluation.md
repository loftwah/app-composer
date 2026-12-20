# Tinnitus Lab evaluation

[Versioned study design](study-design.md) · [Reproducible synthetic dashboard](synthetic-dashboard.md)

2 December 2026 AEDT · Synthetic engineering and editorial evidence for [Tinnitus Lab](https://composer.loftwah.com/tinnitus-lab) and [evaluation issue #1531](https://github.com/loftwah/app-composer/issues/1531).

## What ran

`node --test tests/tinnitus-lab.test.mjs tests/tinnitus-audio.test.mjs` passed all 10 existing tests on the starting revision `b9eed396089b0ab530336f753e889a827c702892`. The exhaustive note test exercised 735 combinations across 3 fictional scenarios, 7 sound descriptions, 7 daily-life priorities and 5 comfort choices. It checks the fictional label, the chosen fields, skip handling and a question to discuss. Additional tests check rejection of unrecognised values, missing chart and follow-up fixtures, the silent replay’s bounded example levels and the separate loopback bench’s mocked stop and audio-route behaviour. Bench checks observe software state, not acoustic output.

The candidate passed all 11 focused tests after adding the approval regression. The initial candidate could disclose a withheld priority through the question it generated. The corrected handoff uses a generic question when the priority is withheld. Chrome 158 replay verified the preview and the downloaded bytes at 390 and 1,440 CSS px. It opened the exact-values table by keyboard, found the right-ear fictional value of 40 dB HL at 4 kHz, preserved a missing report, and checked that changes to the scenario, observations and included fields each invalidate approval. Interactions caused no application API or non-GET requests, initialized no audio context and produced no horizontal overflow in the two viewports. A 390px JavaScript-disabled browser displayed the static note and the source-linked Spanish disclosure. The prior production workbench allowed immediate download without an approval step.

## Same tasks, simpler baseline

Use these three synthetic tasks with the same scenario, starting materials and completion definition in each route. No reader or clinician is enrolled in this engineering replay.

| Task and observable result | Paper or static baseline | Structured comparison |
| --- | --- | --- |
| **Bedtime.** Bring a sleep question while reporting a ringing sound and keeping the limits of the example hearing report visible. | Give the participant the fixture and ask them to write the question and select the details they wish to share. | Choose the bedtime scenario and confirm that the approved note preserves the intent, without inferring a cause. |
| **Group conversation.** Find and read the right-ear example threshold at 4 kHz, then prepare a question about group listening. | Give the same exact-values table and let the participant prepare the question manually. | Expand the exact-values table beside the chart, then review a question generated for the chosen goal. The expected fictional value is 40 dB HL. |
| **Sound sensitivity.** Keep an unavailable report unavailable, and omit sound sensitivity or another field when asked not to include it in the handoff. | Give the fixture without a report and ask the participant to write only the requested information. | Use the sound-sensitivity scenario, check that the report view is empty, and exclude the field at review before downloading. |

The paper route requires no account, code or network on the reading device once printed. It can express nuance outside the fixture’s fixed vocabulary. The structured route produces a legible, labelled text artifact automatically and lets the visitor review which fields enter it. Both routes can preserve the same facts if read and used correctly. The comparison above defines the task for a later study. It provides no estimate of task time or comprehension.

The public education route uses authored text and direct source links. A future approved-source assistant could recognise less familiar wording or adapt the explanation, at the cost of possible fabrication, drift across translations, inference latency and additional operational review. Include a retrieval-only route which returns the relevant approved excerpt before comparing any generated answers. Pay particular attention to people who prefer another language, lower reading levels, assistive technology or phone and interpreter support.

## Gates before a ranking or a participant pilot

1. Exclude real records and personal details from the public application, evaluation prompts, Share, browser captures and telemetry. An observed disclosure ends the trial.
2. Reject a result that invents a source or clinical finding, omits uncertainty or contradicts an approved urgent-care pathway. Keep any urgency message available when inference fails. Clinicians must own the answer key and escalation rules before evaluation with people.
3. Keep report values traceable to their source and show missing information explicitly. Compare displayed and downloaded content. Any field withheld by the fictional patient must stay out of the export, and changes after approval must invalidate the approval.
4. Treat comfort, equipment, audio stop behaviour and the clinical validity of any screening or therapy as separate gates. A passing browser replay or judge score cannot establish any of them.
5. For multilingual material, verify meaning, emergency wording and readability with bilingual clinical reviewers before use in care. Use a human or interpreter path when a supported explanation is unavailable.

## Clef editorial comparison

The existing [visual evaluation runner](../../scripts/evaluate-decision-research.mjs) sent six public-safe screenshots in two calls to `@cf/cloudflare/clef-flash`. Each run showed eight [archived wireframes](design-studies.html) per view across the landing, intake and education views. We captured the three visible section grids in Chrome at 1,236 CSS px, removed the editorial rank labels, highlighted cards and accompanying rationale, and arranged variants by printed name. The replay reversed both the variant positions within each grid and the order of the three images. [Typed questions, full distributions, screenshot and payload hashes](clef-design-studies.json).

| View | First order | Reverse order | Editorial decision |
| --- | --- | --- | --- |
| Landing | Editorial lead, 27.5% of the model’s distribution | One action, 27.5% | Keep an editorial opening with a visible action into the working journey before the roadmap. |
| Intake | Persistent context, 30.4%. Side-by-side note followed at 28.6%. | Persistent context, 50.5% | Keep the draft beside the controls on desktop and follow the controls with the preview on phone. |
| Education | Side-by-side note, 40.7% | Single reading column, 75.3% | Use a linear reading order with the source next to the explanation. |

Landing and education were sensitive to ordering. The repeated intake choice supports keeping the editable context near the result. These are model distributions over named designs. Human preference, accessibility and clinical or patient usefulness require separate evidence. Rendered browser review governs the final layout.

We also compared eight new campaign stills from the [artwork renderer](../../.artwork/tinnitus-lab/render-care-campaign.mjs). The judge saw two sheets of four at a time with stable A–H labels, then saw the same eight in reverse order. It chose **Image lead** first for editorial cover, social preview and clarity at 28.4%, 26.1% and 19.5% of the respective distributions. It chose **Split** on all three after reversal at 42.6%, 37.8% and 41.7%. With an order-sensitive result, single-order scores are too weak to pick a winner. Split was selected by editorial review for the space it gives the title and useful context in the photograph. [Full artwork comparison receipt](clef-campaign-studies.json).

Across both experiments, the runner recorded 11,672 input tokens and zero output tokens. The wireframe pair took 2.2 seconds and the artwork pair 4.7 seconds. Account inference analytics confirmed roughly 21 Neurons after the first pair and before the second, against the 10,000-Neuron daily free allocation. At list price all four requests together represent roughly 40 Neurons or US$0.00044 before the free allowance. The model receipts contain no invoiced charge. Live public workbench use consumes zero model tokens. [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).

## What to measure next

Use the existing [Benchmarks](https://composer.loftwah.com/benchmarks), Decisions Reviews and [Clef evaluation runner](../../scripts/evaluate-decision-research.mjs). Keep long experiments outside routine CI. Two sourced, sign-in-required follow-up briefs cover [the first handoff comparison](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=tinnitus-lab-next-handoff-study) and [which architecture to investigate](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=tinnitus-lab-clinical-pilot-boundary). Their research recommendations leave owner choices unrecorded.

| Measure | What gets recorded | Status |
| --- | --- | --- |
| Patient usefulness, effort and accessibility | Correct independently completed tasks, assistance, reading comprehension and time. Test keyboard and assistive technology, phone layouts, legible print and low-bandwidth access. | Engineering replay only. Participant results and assistive-technology review are pending. |
| Clinician and reception usefulness | Staff time to find the main question, corrections and their severity, absent context, routing errors, repeat history and disputed statements. | No staff minutes or workload savings measured. |
| Information quality and personalisation | Correct sources, preservation of numbers and uncertainty, useful format and detail, and correction burden against a curated answer key. | Human review and comparative results pending. |
| Translation and equity | Bilingual reviewer agreement on equivalence, readability, unsafe drift and interpreter handoff, measured by language. | Authored examples are inspectable. Consumer comprehension and reviewer agreement are unmeasured. |
| Safety and privacy | Count under- and over-escalations by severity, health-data exposure, unauthorised field disclosure, and false or ungrounded statements. Record every hard-gate failure. | Public synthetic engineering evidence only. Private and clinical validation pending. |
| Cost and complexity | Actual model inputs, tokens, model/revision, attempts, timeouts, p50/p95 duration and invoiced marginal cost. Add editorial review, staff correction, audit, maintenance, integration and recovery costs separately. | Public workflows invoke no model. Infrastructure and staff cost comparisons are unmeasured. |
| Feasibility | Named operating owners, dependencies, access, rollback, governance and measured time to resolve incidents. | [Deployment options](australian-deployment.md) are candidates for qualification. |

Preregister task text, thresholds, critical-error policy, sample rationale and holdout before collecting evidence. Randomise equivalent cases across routes, counterbalance order and report denominators, missingness and uncertainty. Score the entire completed task. Early human co-design must validate the terms, checklist and handoff before any patient study. The [descriptive case-study protocol](README.md#evaluation-and-case-study-protocol) governs consent, withdrawal, appropriate measurement and item-by-item disclosure. Seek required ethics, privacy and clinical approvals before collecting any real observations.
