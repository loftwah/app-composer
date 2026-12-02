import type { Decision } from "../lib/portfolio-decision-contract";
import { sources, tinnitusLab } from "../lib/tinnitus-lab.mjs";

const project = "Tinnitus Lab";
const brief = { label: "Research and evaluation record", url: tinnitusLab.url + "#evidence" };
const evaluation = { label: "Fictional replay and comparison protocol", url: "https://github.com/loftwah/app-composer/blob/main/docs/tinnitus-lab/evaluation.md" };
const deployment = { label: "Australian deployment options", url: "https://github.com/loftwah/app-composer/blob/main/docs/tinnitus-lab/australian-deployment.md" };

export const tinnitusLabDecisions = [
  {
    id: "tinnitus-lab-first-workflow",
    project,
    category: "Product direction",
    question: "What should Tinnitus Lab help someone do first?",
    context: "The first public milestone helps a visitor prepare a fictional appointment note. Rank options on meaningful next action, evidence, privacy and safety. There is no participant outcome data yet.",
    maxSelections: 1,
    sources: [brief, { label: sources.nice.title, url: sources.nice.url }],
    options: [
      { id: "structured-demo", title: "Fixed-choice appointment note", pitch: "Try a fictional scenario and leave with a short question to discuss.", outcome: "A tangible example and a measurable task.", pro: "Traceable, replayable and safe to publish with synthetic inputs.", con: "Usefulness and time savings still need comparison with a checklist." },
      { id: "paper-checklist", title: "Static checklist", pitch: "Read a plain-language list of questions and choose which matter.", outcome: "A useful low-tech baseline.", pro: "Easy to read, print or use with JavaScript off.", con: "The visitor has to structure the note themselves." },
      { id: "evidence-assistant", title: "Source-grounded assistant", pitch: "Compare structured guidance with answers constrained to approved sources.", outcome: "Test whether inference helps visitors find relevant information.", pro: "May handle more wording and follow-up questions.", con: "Citation failures, privacy, unintended advice and recurring costs require separate evaluation." },
    ],
  },
  {
    id: "tinnitus-lab-sound-boundary",
    project,
    category: "Workflow",
    question: "Which sound exploration belongs in the first public milestone?",
    context: "The first release uses silent drawings. The planned comparison concerns user comfort, stop behaviour and whether sound adds meaningful information. A device's digital gain does not establish sound pressure.",
    maxSelections: 1,
    sources: [brief, { label: sources.nice.title, url: sources.nice.url }, { label: sources.va.title, url: sources.va.url }],
    options: [
      { id: "silent-texture", title: "Silent descriptions and illustrations", pitch: "Explain ringing, buzzing and hissing through fictional examples.", outcome: "People can explore the interface without consuming a sound stimulus.", pro: "No dependency on device levels.", con: "Cannot test audio comfort or pitch matching." },
      { id: "clinician-reviewed", title: "Clinician-reviewed local prototype", pitch: "Study optional, deliberately started audio in a separate controlled prototype.", outcome: "Evidence on whether audio adds value for a specific research question.", pro: "Can measure stop handling and comfort after review.", con: "Requires audio safety, device and intended-purpose review before exposure." },
      { id: "browser-thresholds", title: "Measure hearing thresholds in the browser", pitch: "Explore whether consumer equipment could stand in for calibrated testing.", outcome: "A rejected path for this initiative.", pro: "Reduces equipment requirements in theory.", con: "No valid dB HL or clinical diagnosis from this proposed uncalibrated setup." },
    ],
  },
  {
    id: "tinnitus-lab-health-data",
    project,
    category: "Workflow",
    question: "What should the public workbench retain?",
    context: "Fictional choices are kept in browser memory and the visitor can explicitly download the resulting example. Any future real-record workspace requires a separate reviewed data flow.",
    maxSelections: 1,
    sources: [brief, { label: "OAIC guide to health privacy", url: "https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/health-service-providers/guide-to-health-privacy" }],
    options: [
      { id: "fiction-in-memory", title: "Fictional choices in this tab", pitch: "Rebuild the example from checked-in fixtures on every visit.", outcome: "No Tinnitus Lab profile or server record.", pro: "No private uploads, clinical identifiers or model traces.", con: "Users cannot return to previous example choices after reload." },
      { id: "consented-workspace", title: "Separate private workspace after review", pitch: "Explore optional persistence and local export under explicit consent.", outcome: "A possible private study setup.", pro: "Could support continuity over time.", con: "Requires access, deletion, consent, threat and regulatory evidence." },
    ],
  },
  {
    id: "tinnitus-lab-next-handoff-study",
    followUpTo: "tinnitus-lab-first-workflow",
    project,
    category: "Workflow",
    question: "Which appointment preparation comparison should we run first?",
    context: "The public lab can prepare an explicitly approved fictional note. Engineering replay can check omissions and downloads. We need readers and clinicians to establish whether the result beats a paper checklist. Research recommendation: compare those two routes before adding inference.",
    maxSelections: 1,
    sources: [evaluation, { label: "Fictional note workbench", url: tinnitusLab.url + "#workbench" }],
    options: [
      { id: "checklist-and-note", title: "Paper checklist versus approved structured note", pitch: "Give both routes the same fictional appointment tasks and compare the resulting notes.", outcome: "Shows whether the approval step and the ready-to-share format help patients or staff.", pro: "A zero-inference comparison with observable omissions and correction effort.", con: "Requires independent reader and clinician review to measure usefulness." },
      { id: "staff-intake", title: "Staff intake walkthrough with fictional notes", pitch: "Ask audiology and reception reviewers what they would keep, correct or route.", outcome: "Clarifies which information belongs in a clinician handoff.", pro: "Focuses on current staff workflow and avoids record-system integration.", con: "Does not measure the patient’s preparation or reading effort." },
      { id: "approved-source-assistant", title: "Approved-source assistant versus authored material", pitch: "Test constrained finding and explanation on frozen, fictional questions after the safety gates are set.", outcome: "Measures any value of inference for unfamiliar wording.", pro: "Tests attribution, abstention and translation against a deterministic baseline.", con: "Needs approved sources, bilingual review, hard safety gates and an admitted provider run." },
    ],
  },
  {
    id: "tinnitus-lab-clinical-pilot-boundary",
    followUpTo: "tinnitus-lab-health-data",
    project,
    category: "Product direction",
    question: "Which infrastructure option should a clinical partner investigate first?",
    context: "The public service uses fictional fixtures. Research recommendation: evaluate a separate clinical plane for any later approved private pilot. This brief selects a technical investigation. Legal, clinical and procurement authorities review each data flow and service before any use with real records.",
    maxSelections: 1,
    sources: [deployment, evaluation],
    options: [
      { id: "cloudflare-first", title: "Cloudflare-first for eligible workloads", pitch: "Map every candidate service to the exact region, metadata, logs, backup and inference boundary.", outcome: "A product-by-product suitability assessment and a narrower deployment if needed.", pro: "Reuses the existing public deployment and operational tooling.", con: "Regionalisation does not cover the whole Cloudflare product set." },
      { id: "hybrid", title: "Public Cloudflare and an approved Australian clinical environment", pitch: "Keep public education and fiction on the current project. Qualify the private endpoint and no-model workflow independently.", outcome: "A candidate with explicit boundaries for onboarding, data, operations and access.", pro: "Keeps the current public demo intact while clinical requirements are investigated.", con: "Operating two environments adds ownership, monitoring, integration and recovery work." },
      { id: "alternative-clinical", title: "Approved clinical infrastructure and portable Composer workflow", pitch: "Rehearse build, upgrade, recovery and evaluation with synthetic records in the partner’s approved environment.", outcome: "Evidence of the Composer workflow on a verified target without routing health information through Cloudflare.", pro: "Lets the clinical operator specify access, hosting, approvals and inference boundaries.", con: "Requires a target-specific rehearsal and documented portability gaps." },
    ],
  },
] satisfies Decision[];
