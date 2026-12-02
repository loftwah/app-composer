---
layout: ../../layouts/Article.astro
title: "Tinnitus Lab — care beyond the appointment"
description: "Tinnitus doesn’t follow appointment times. Why should support? An independent proposal for extending the reach of hearing care in Australia."
cover: "/campaign/tinnitus-lab-20261202/care-og.jpg"
coverAlt: "Tinnitus Lab: Care beyond the appointment. An open notebook and orange pencil beside the campaign title."
coverCaption: "Tinnitus Lab, an independent App Composer case study. Notebook artwork originally generated with ImageGen."
published: "2026-12-02"
ownerFeedback: false
---

Sam wakes in the middle of the night and hears a steady ring. The hearing report says the thresholds were in the expected range at the frequencies tested. There’s still a question the report can’t answer: what can Sam bring to the next appointment so this conversation starts with sleep? Sam is fictional. The gap between appointments is the premise of this case study.

**In brief.** A phone could make it easier to revisit approved information, understand a hearing report and prepare one useful question when a clinic is closed. The patient chooses what to share. The audiologist still assesses the person and makes care decisions. A phone or interpreter-assisted option matters as much as the web version. This is an independent proposal, with no Hearing Australia affiliation or endorsement.

**For builders.** [The working lab](/tinnitus-lab) is an Astro research surface in App Composer’s existing Cloudflare and EmDash deployment. The public app uses synthetic data, browser-side templates, fixed educational text and an explicit approval step before exporting a fictional note. There’s no health-record upload or model inference. A future private pilot would need approved infrastructure, verified data flows, constrained retrieval, clinical review and a measured comparison with the current non-AI flow.

## The night before the next appointment

Hearing Australia already offers phone and video appointments, tinnitus counselling and support, and remote hearing-aid help through its app. That gives this idea a starting point: something useful to do between those contacts, with a clear way back to a person. A low-bandwidth page and printable resources would help in places with intermittent connectivity. A patient should also have a phone or interpreter pathway if that’s easier than reading or typing. [Hearing Australia telehealth](https://www.hearing.com.au/adult-hearing-services/telehealth-services) · [Hearing Australia app](https://www.hearing.com.au/hearing-products/app/).

<figure>
  <img src="/campaign/tinnitus-lab-20261202/journey.svg" width="960" height="423" alt="Four steps: find information during the night, choose what to note, approve what to share, and agree on a goal with the clinician." loading="lazy">
  <figcaption>A fictional path from a late-night question to a clinician-led follow-up.</figcaption>
</figure>

Sam can [read the night guide](/tinnitus-lab/night) or wait until morning, then select a sleep goal and check the wording of an appointment note. Alex, who finds group conversations tiring, might instead bring a question about a report. Jo might bring a sound-comfort preference and no report at all. Missing information stays missing, and a blank follow-up entry never means the person improved.

Someone with sudden hearing loss should go to their local emergency department. Persistent tinnitus, tinnitus in one ear, or a sound that follows the pulse is worth discussing with a clinician. The lab offers information and links. It has no monitored inbox or staffed after-hours service. [healthdirect hearing loss](https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss) · [healthdirect tinnitus](https://www.healthdirect.gov.au/symptoms/tinnitus) · [NICE referral guidance](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations).

## What the audiologist gets

The patient sees exactly what goes into the handoff. An audiologist could begin with the question, review the patient’s wording and consult the original clinical report in the clinical system. Reception could use a separately authorised appointment preference, such as a request for an interpreter, without seeing the whole note. A psychologist or counsellor would own any structured psychological programme and its follow-up. The workbench sends nothing to a clinic.

<figure>
  <img src="/campaign/tinnitus-lab-20261202/handoff.webp" width="1160" height="762" alt="The actual Tinnitus Lab interface showing example patient choices next to a clinician preview. Sound description is omitted and a question about sleep is included." loading="lazy">
  <figcaption>The live teaching interface with fictional inputs. The two columns show what the patient chose and what the exported note contains.</figcaption>
</figure>

Reviewing the patient’s account, checking the ear, choosing tests and explaining findings all remain clinical work. A hearing test and the person’s description answer different questions. A report with thresholds in the expected range can coexist with tinnitus. It doesn’t identify a cause. Where hearing loss is documented, amplification may be appropriate after assessment. [NICE guidance](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) · [NIDCD tinnitus overview](https://www.nidcd.nih.gov/health/tinnitus).

## What belongs in the lab

| Need | Working today | What a pilot would have to prove |
| --- | --- | --- |
| Find an explanation | Fixed English and Spanish education examples with source links and an English detail version | Clinician and translator review, comprehension, and useful phone or interpreter alternatives |
| Prepare a note | Fictional scenarios, field-by-field inclusion, approval, local download | With consent, can a real patient correct and transfer a note safely? Does it save any staff time? |
| Read a hearing report | Fictional chart, exact values, missing-report example and a silent trial replay | Import fidelity by ear, units and test method; opt-in review; no causal inference |
| Explore sound or screening | Silent illustrations, loopback engineering bench, and external screening options | Measured device safety and clinical validation for the precise intended use |
| Sleep, coping and follow-up | Sourced night guide and a fictional visit history | Clinician-led design, validated outcomes, and agreed intervals that avoid excessive monitoring |

The WHO’s hearWHO uses a validated digits-in-noise method to screen hearing. An uncalibrated browser cannot reproduce clinical thresholds. NICE recommends against routine tinnitus pitch or loudness matching. Digital CBT trials studied structured programmes, including an audiologist-guided intervention. NICE includes CBT and, in group settings, ACT among psychological options for tinnitus-related distress. Evidence on sound support depends on the specific approach. NICE gave no practice recommendation for sound therapy and the VA/DoD guideline gives therapeutic sound a weak recommendation for self-care. These findings concern particular interventions and populations. [WHO hearWHO](https://www.who.int/teams/noncommunicable-diseases/sensory-functions-disability-and-rehabilitation/hearwho) · [NICE recommendations](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations) · [Guided internet CBT trial](https://pubmed.ncbi.nlm.nih.gov/35156936/) · [VA/DoD guideline](https://www.healthquality.va.gov/guidelines/CD/tinnitus/index.asp).

## Give AI one job at a time

Start with the fixed template and glossary. Then test whether a constrained assistant can take an approved set of observations, explain a reviewed source in someone’s preferred language or detail level, and produce a draft they can correct. Show the original source and wording alongside the draft. A missing value stays blank. If the source or requested translation is unavailable, provide the reviewed text and a way to seek human help. Escalation stays with a reviewed, deterministic pathway. A model never clears a warning sign.

<figure class="portrait-film">
  <img src="/campaign/tinnitus-lab-20261202/education-phone.webp" width="700" height="1394" alt="The actual phone view with plain English, more detail and Español. The Spanish explanation is open with a MedlinePlus source link." loading="lazy">
  <figcaption>The public <a href="/tinnitus-lab#education-preview">language and detail preview</a> on a phone. It uses fixed text in this release.</figcaption>
</figure>

<figure>
  <img src="/campaign/tinnitus-lab-20261202/evidence.svg" width="960" height="470" alt="Capability matrix showing which workflows are available as fictional demonstrations, which have a proposed AI use, and where clinical validation is required." loading="lazy">
  <figcaption>The strongest candidates start with information and preparation. Clinical assessment, treatment and regulated measurement need separate validation.</figcaption>
</figure>

Measure patient effort, comprehension and accessibility, including with interpreters and assistive technology. Give clinicians and reception staff equivalent fictional records and measure correction time, routing errors and burden. Compare source fidelity, translation drift, missed escalation, latency, tokens and cost against a static checklist and a deterministic template. A clinician must be able to trace any forwarded statement to what the patient approved. There are no measured patient outcomes or clinician minutes saved in this release. [Evaluation protocol and results](https://github.com/loftwah/app-composer/blob/main/docs/tinnitus-lab/evaluation.md).

## Where the service could run

<figure>
  <img src="/campaign/tinnitus-lab-20261202/architecture.svg" width="960" height="486" alt="Three deployment options. A uses Cloudflare for public or expressly approved workloads. B separates Cloudflare public content from an Australian clinical environment. C hosts the service entirely in an approved clinical environment while Composer remains in development." loading="lazy">
  <figcaption>Three deployment options. Patient records only enter a separately approved clinical workflow.</figcaption>
</figure>

- **A · Cloudflare-first.** Workers can serve public education and the fictional lab. Workers AI is a candidate for an explicitly approved public knowledge workload. Australian Workers regional execution has scope conditions. Workers AI is outside Regional Services, Customer Metadata Boundary is listed for the US and EU, and an Oceania D1 location hint is best effort. Document storage, inference, operational metadata, support and egress for each SKU before allowing a sensitive workload. [Workers regional scope](https://developers.cloudflare.com/data-localization/how-to/workers/) · [Cloudflare compatibility](https://developers.cloudflare.com/data-localization/compatibility/) · [Metadata boundary](https://developers.cloudflare.com/data-localization/metadata-boundary/) · [D1 location](https://developers.cloudflare.com/d1/configuration/data-location/).
- **B · Hybrid.** Keep the public and fictional workload on Cloudflare. Use a separate origin, identity, keys, data stores, observability and backups in an approved Australian clinical environment. Clinician review and deterministic summaries are viable starting points. If inference gains approval, verify exact AWS Bedrock model, direct in-region or Australia-only geographic profile, retention, support and recovery paths. [AWS Bedrock regional compatibility](https://docs.aws.amazon.com/bedrock/latest/userguide/models-region-compatibility.html).
- **C · Approved clinical infrastructure.** Host the whole clinical service in a buyer-approved Australian cloud or private environment. App Composer can still author the interface, fixtures, content, tests and evidence. Prove deployment, identity, storage, restore, incident handling and adapter behaviour in the chosen environment before claiming portability. [Deployment and control register](https://github.com/loftwah/app-composer/blob/main/docs/tinnitus-lab/australian-deployment.md).

Australian hosting is one control. A pilot needs a privacy impact assessment, a lawful basis for handling sensitive information, a data and subprocessor map, retention, access and correction procedures, and an eligible breach response. Confirm APP 8 cross-border obligations, APP 11 security, applicable state or territory requirements, accessibility, and any government procurement and security terms. For Hearing Services Program client records, the current schedule requires prior approval for new or changed cloud storage, Australian servers, specified encryption and no overseas disclosure. Check DVA eligibility and funding separately for the proposed pathway. Determine TGA intended purpose feature by feature. Screening, patient-specific clinical recommendations and digital therapeutic programmes need review of the claimed use, clinical evidence and any applicable exclusion, exemption or inclusion pathway. [OAIC health privacy guide](https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/health-service-providers/guide-to-health-privacy) · [Hearing Services Program schedule](https://www.legislation.gov.au/F2026N00662/asmade/2026-07-01/text/original/epub/OEBPS/document_1/document_1.html) · [TGA software guidance](https://www.tga.gov.au/resources/guidance/understanding-how-we-regulate-software-based-medical-devices).

## A pilot worth running

<figure>
  <img src="/campaign/tinnitus-lab-20261202/roadmap.svg" width="960" height="334" alt="Public prototype, co-design, approved private pilot and validated clinical rollout. Advancement depends on evidence and review at each stage." loading="lazy">
  <figcaption>Prove the information and handoff workflows first. Each later stage has its own approval.</figcaption>
</figure>

Start with consumers, audiologists, reception, clinical governance and privacy teams in a synthetic co-design session. Include people in regional or remote communities, people with and without hearing loss, and people who prefer another language. If a simple handoff improves the visit, secure approvals for a restricted private pilot. Consider clinically validated screening or therapy as separate release decisions. Where a workflow adds effort or introduces risk, keep the simpler path.

If you work in hearing care, try [making a fictional note](/tinnitus-lab#workbench). What would you keep before an appointment? What would you leave out? Explore the work at [composer.loftwah.com](/).
