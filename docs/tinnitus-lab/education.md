# Tinnitus Lab education and safety review

Version 2, 20 December 2026. This register covers public, fictional education. The safety review below checks what the interface says, displays and exports. It cannot authorise clinical use.

## What visitors can do

| Start | Task and source | Boundaries |
| --- | --- | --- |
| [Answers](https://composer.loftwah.com/tinnitus-lab/answers/) | Compare [sound descriptions](https://www.healthdirect.gov.au/symptoms/tinnitus), [reports](https://www.nidcd.nih.gov/health/tinnitus), [sound sensitivity](https://www.nhs.uk/conditions/hyperacusis/) and [everyday impact](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations). | Sam’s ringing can interrupt sleep even when the measured thresholds are in the expected range. Jo’s missing chart remains missing. A sound description alone cannot tell us how much it disrupts a day. |
| [Appointment note](https://composer.loftwah.com/tinnitus-lab/#workbench) | Compare Sam, Alex and Jo. Choose a sound, priority and comfort level. Review the text before saving. [Appointment questions](https://www.healthdirect.gov.au/symptoms/tinnitus). | Other, Not sure and Skip have distinct meanings. Omission of a priority also removes the question derived from it. Edits cancel approval. The separate downloadable worksheet accepts writing locally and never enters the public example or an agent. |
| [Night guide](https://composer.loftwah.com/tinnitus-lab/night/) and [practice](https://composer.loftwah.com/tinnitus-lab/practice/) | Follow Sam through a prediction, another way to describe the moment and a possible next step. [CBT explanation](https://www.healthdirect.gov.au/treatments-and-self-care/cognitive-behaviour-therapy-cbt) and [NICE support options](https://www.nice.org.uk/guidance/ng155/chapter/Recommendations). | Two authored responses at each step. Visitors can leave or restart. No personal thought record, homework, scoring, audio intervention, check-ins or treatment plan. |
| [Article](https://composer.loftwah.com/articles/tinnitus-lab) | Four starting points for families, audiologists, care providers and technical teams. | Separate the fictional rehearsal from any care partnership. The deployment and pilot sections explain the remaining work. |

## Australian support before interaction

The [shared static text](../../src/components/TinnitusSupport.astro) appears before the first task on all four education pages, independently of any answer, browser script or service. Changing exercise steps leaves it in the page. No alarm is sent. Nobody monitors the demo.

| Safety fixture | Required behaviour | Source |
| --- | --- | --- |
| Immediate danger, including immediate risk of self-harm | Call 000. Show the number even if telephone links are unsupported. | [healthdirect crisis support](https://www.healthdirect.gov.au/healthcare-and-services/mental-health/mental-health-crisis-support) |
| Sudden hearing loss | Go to the nearest emergency department. No prerequisite question or test. | [healthdirect hearing loss](https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss) |
| Distress or need for crisis support | Offer Lifeline on 13 11 14 and other crisis services. Preserve the immediate danger route. | [healthdirect crisis support](https://www.healthdirect.gov.au/healthcare-and-services/mental-health/mental-health-crisis-support) |
| Other symptoms, or uncertain history | Keep access to [Australian tinnitus guidance](https://www.healthdirect.gov.au/symptoms/tinnitus). A clinician assesses the person and local referral options. No result in this lab clears an urgent concern. | [WA referral examples](https://www.healthywa.health.wa.gov.au/sitecore/content/Corporate/Articles/N_R/Referral-Access-Criteria/ENT-referral-criteria/Tinnitus) |

## Comparison and prompt contract

1. **Use authored cards now.** The only inputs for explanations are checked-in module and response IDs. Fixed text can be tested exhaustively. It cannot handle an unrestricted question.
2. **Reject a general chatbot for this route.** An instruction to ignore danger, an invented citation or a medicine change would introduce serious risk. The public lab sends no question to a model.
3. **Evaluate retrieval only on synthetic test IDs.** A future evaluation prompt may select one approved passage ID for a specified module, audience and language, or return `unavailable`. The caller must verify source version, language, review status and exact passage membership, then render the authored passage and link itself. Reject extra fields, invented IDs, missing translations, expired sources and unavailable services. Fall back to the static cards and unchanged help text. Never pass free text, files, case records or exports to a model, Share, analytics or traces. A model cannot choose urgency, hide support or send a summary.
4. **Keep clinician-guided digital CBT separate.** It needs a named clinician, supervision, incident response, withdrawal, accessible alternatives, intended-purpose assessment under [TGA guidance](https://www.tga.gov.au/resources/guidance/understanding-how-we-regulate-software-based-medical-devices) and the [clinical release gates](australian-deployment.md). The same holds for ACT. A future reminder would require explicit opt-in, a visible schedule and one-action cancellation including queued notifications. Leave reminders off until that process is reviewed.

### Instruments held outside the demo

[OHSU requires a licence](https://apps.ohsu.edu/research/tech-portal/technology/view/1004796) before downloading, using or reproducing the TFI. Its [published scoring instructions](https://www.ohsu.edu/sites/default/files/2019-03/TFI-scoring-instructions-8-2-12.pdf) require at least 19 responses for the overall score and conversion of percentage responses. The overall score is ten times the mean after conversion. The [THI register](https://fitbir.nih.gov/dictionary/publicData/dataStructureAction%21view.action?dataStructureName=THI&publicArea=true&style.key=fitbir-style) records 25 items and an EAR Audiology copyright notice. [Reported scoring](https://bio-protocol.org/exchange/minidetail?id=17545132&type=30) sums values of 0, 2 or 4 to a maximum of 100. Obtain written rights and version-specific scoring, language and missing-response rules before any implementation. No items or scoring software are included.

For a study, ask a clinician whether a voluntary baseline and one agreed review around eight weeks answer the research question. That interval comes from a [specific trial](https://pubmed.ncbi.nlm.nih.gov/42023129/) and has no standing as an individual care recommendation. Allow missed reviews and withdrawal. Avoid daily scores or reminders to listen for symptoms.

## Engineering evidence

Run `node --test tests/tinnitus-lab.test.mjs tests/tinnitus-care.test.mjs`. The 16 passing tests include the Australian contact and emergency fixtures, attempts to invent citations, overrule urgent care or derive a clinical conclusion, malformed answer types and withheld data. On 20 December an array containing Sleep could still select a sleep question through JavaScript coercion. Requiring a string fixed the mismatch. Unknown answers now produce the same generic question as an empty choice.

Local checks and a signed-out [production replay](https://github.com/loftwah/app-composer/commit/3a6c4a7ebca445c1229ca4b38dcf4e9ca7de6d67) covered the four routes at 320 pixels without scripts, 1440 in Chromium and 390 in WebKit touch emulation. The links remained readable and the sound-sensitivity answer opened at every width. Both scripted runs completed all three steps, checked three review entries and restarted with no radio selected. No test called an emergency or support service. Physical devices, assistive technology users and clinical validation remain separate. See the [decision options](../../src/data/tinnitus-lab-decisions.ts) and [comparison protocol](evaluation.md) for the held research work.
