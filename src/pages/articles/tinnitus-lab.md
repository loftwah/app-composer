---
layout: ../../layouts/Article.astro
title: "What happens between tinnitus appointments?"
description: "A field note on hearing care, useful questions and the limits of self-service. Includes a silent App Composer demonstration built entirely from fictional examples."
cover: "/campaign/tinnitus-lab-20261201/ai-roadmap-og-20261201.jpg"
coverAlt: "Tinnitus Lab. What could AI do between appointments? Cream lettering on navy beside an open notebook and orange pencil in late-afternoon light. App Composer. composer.loftwah.com."
coverCaption: "Editorial artwork for Tinnitus Lab. The notebook scene was generated with ImageGen."
published: "2026-12-01"
ownerFeedback: false
---

At bedtime, a fictional person called Sam notices a steady ring. Sam’s hearing report shows thresholds in the expected range at the frequencies tested, but settling for sleep can still take effort. Alex has a different problem. Group conversation is tiring, and the fictional report shows higher thresholds at higher frequencies. Jo finds ordinary sounds uncomfortable and doesn’t have a report. Each person could bring a different question to the same appointment.

That is the starting point for [Tinnitus Lab](/tinnitus-lab), an App Composer research project. We’re starting with the work people already do between visits: explaining what they notice, putting a report in context, and deciding what to ask next.

## The short version

**For anyone curious about tinnitus.** Try a fictional example. Choose what the person notices and what matters in their day, then take a look at the note you could prepare for an appointment. The example with a missing report is as important as the examples with charts.

**For builders.** This release uses Astro and Composer’s existing Cloudflare deployment. Versioned synthetic fixtures render on the page. Fixed-choice interaction and the text-file export run in the browser. The public workbench has no submission endpoint, health-record storage, audio engine or model calls. [Open the technical boundary and evaluation plan](https://github.com/loftwah/app-composer/tree/main/docs/tinnitus-lab).

## How a hearing appointment can unfold

1. **History and impact.** A clinician can ask about onset, whether it affects one or both ears, whether it follows the pulse, noise exposure, medicine history, ear symptoms, jaw or neck symptoms and changes in hearing. Ask about sleep, concentration, conversation and the effect on daily life as well.
2. **Examination and assessment.** A clinician can examine the ear, interpret calibrated air- and bone-conduction thresholds and choose additional tests where indicated. Tympanometry can help when a middle-ear problem is suspected. Speech or speech-in-noise testing answers a different question about listening. Extended high-frequency testing is a research question for specified situations. [NICE assessment guidance](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) · [healthdirect hearing-loss guidance](https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss).
3. **Explanation and options.** Compare the report with the person’s experience. Hearing devices may be appropriate when hearing loss is present. Discuss counselling, sound options and tinnitus-focused psychological support according to need, preferences and evidence. Sound sensitivity changes what feels tolerable.
4. **Follow-up.** Agree a goal and a useful time to revisit it. The outcome might be how manageable a conversation or evening routine feels. If a clinician uses a validated instrument, keep its intended use and scoring intact. A blank diary entry means there was no observation.

Public pathways illustrate where clinical care and software already meet. Hearing Australia describes remote support through its app and telehealth services. Its app can work with compatible hearing devices and some features depend on professional fitting. DVA publishes a separate tinnitus treatment pathway and an eligibility-limited pilot delivered with Hearing Australia. These are public service descriptions. [Hearing Australia app](https://www.hearing.com.au/hearing-products/app) · [Hearing Australia telehealth](https://www3.hearing.com.au/adult-hearing-services/telehealth-services/) · [DVA pilot](https://www.dva.gov.au/news/latest-stories/tinnitus-treatment-and-support-how-early-intervention-can-make-a-real-difference).

For sudden hearing loss in Australia, go to your local emergency department. If tinnitus is persistent, occurs in one ear or follows your pulse, discuss it with a clinician. Timing and other symptoms can change where to seek care. [healthdirect hearing loss](https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss) · [healthdirect tinnitus](https://www.healthdirect.gov.au/symptoms/tinnitus) · [NICE referral guidance](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations).

## What the evidence supports

**A hearing report offers part of the picture.** Conventional thresholds in the expected range can coexist with tinnitus. A missing report is a separate case. Neither tells us a cause or establishes hidden hearing loss. In contrast, a calibrated report can help a clinician discuss documented loss and whether amplification is appropriate. NICE advises against offering amplification for tinnitus when hearing loss is absent. [NICE recommendations](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) · [NIDCD overview](https://www.nidcd.nih.gov/health/tinnitus).

**A description can be useful without a pitch number.** A word like buzzing, ringing, hissing, mixed or “I’m not sure” can start a conversation. NICE recommends against using routine pitch and loudness matching to assess tinnitus. A consumer browser and headphones do not establish calibrated hearing thresholds. The workbench uses silent illustrations and examples with fictional dB HL values that come from fixtures. [NICE recommendations](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations).

**Tinnitus distress and the perceived sound are different outcomes.** NICE’s stepped psychological care includes tinnitus-related CBT and, in group settings, options including acceptance and commitment therapy. One trial randomised 92 participants to guided internet CBT or usual face-to-face clinical care. A second compared audiologist-guided internet CBT with weekly monitoring. These findings concern structured interventions and their study populations. They do not establish how a general-purpose chatbot would perform. [NICE psychological approaches](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) · [Face-to-face comparison](https://pubmed.ncbi.nlm.nih.gov/30286238/) · [Audiologist-guided trial](https://pubmed.ncbi.nlm.nih.gov/35156936/).

**Sound support depends on the intervention.** NICE did not make a practice recommendation for sound therapy based on its evidence review. The VA/DoD guideline suggests therapeutic sound for self-care with a weak recommendation. We would measure comfort and usability before drawing any conclusion about a future sound feature. [NICE sound therapy section](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) · [VA/DoD guideline](https://www.healthquality.va.gov/guidelines/CD/tinnitus/index.asp).

## What already exists

| Route | What it offers | What we would compare |
| :--- | :--- | :--- |
| A clinician and a paper checklist | Individual assessment and a low-tech way to prepare | Time to prepare, what the note adds, and whether the person can ask their question |
| Hearing Australia app and telehealth | Device-dependent controls and remote hearing-care support | Setup, equipment, professional fitting, service eligibility and out-of-pocket costs |
| WHO hearWHO | A digits-in-noise hearing screen | Accessibility, devices and follow-up pathways. Screening results belong in a separate study from tinnitus education |
| Tinnibot and other structured tools | Research exists on an app-based conversational intervention for tinnitus distress | Independent replication, reporting of harms, privacy, licensing and the differences between the evaluated version and current offerings |
| Tinnitus Lab | Open public reading and a silent fictional workbench | Compare against static instructions for understanding, effort and note quality |

[Hearing Australia app](https://www.hearing.com.au/hearing-products/app) · [WHO hearWHO](https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-hearing-checks-and-the-hearwho-app) · [App-based conversational agents trial](https://pubmed.ncbi.nlm.nih.gov/42023129/).

The costs of real workflows depend on eligibility, hardware, clinician time, pricing and ongoing support. Those costs, Australian register status of individual products, and comparable completion rates have yet to be verified. The workbench makes zero model calls. We have no measured estimate of clinical minutes saved, automation percentage or treatment benefit.

## What we’d want AI to do

Give someone a messy page of notes and return a draft they can check line by line. Explain a hearing report in everyday language, with the original chart and values still in view. If support spans several appointments, help the person recall what they agreed to try and what they still want to ask. A useful assistant would preserve uncertainty as carefully as it preserves dates and numbers.

The harder ideas need different things. Referral needs a current local pathway, clinician-owned rules and a reliable way to get urgent advice even when a model fails. Hearing measurements need validated methods and the right equipment. A therapist-led programme needs qualified oversight, a safety plan and evidence for the actual intervention. The [AI roadmap](/tinnitus-lab#evidence) sets out the best case, the prerequisites and a way to test each idea.

## What to test next

Start with a simple comparison. Give both groups the same fictional appointment goal. One gets a static checklist. The other uses the workbench. Check whether each note preserves uncertainty, includes a useful question and avoids diagnostic claims. Measure time, assistance, task completion and accessibility separately. Log failures in the research record with a source revision and an explanation.

An agent might later help navigate approved sources. First compare it with structured cards and human review. Require traceable citations and a fixed, reviewed approach to escalation. Never pass health records into the public project or use model confidence as a clinical probability. A private descriptive case study, if consented to and reviewed, could tell us whether the tools fit one person’s routine. It could not establish that a treatment worked.

[Try the fictional workbench](/tinnitus-lab#workbench) · [See the capability heat map and roadmap](/tinnitus-lab#evidence) · [Follow the public project](https://github.com/loftwah/app-composer/issues/1526).
