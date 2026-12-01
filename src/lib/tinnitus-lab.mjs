// Versioned fictional fixtures. Null audiograms mean no report in the example.
export const scenarios = [
  {
    id: "sleep", name: "Ringing at bedtime", description: "Sam notices a steady ring when getting ready to sleep. The example hearing report shows thresholds in the expected range at the frequencies tested.",
    character: "Ringing", priority: "Sleep", comfort: "Ordinary sound feels comfortable", shape: "Steady tone",
    chart: { left: [10, 10, 5, 10, 10, 15], right: [10, 5, 10, 15, 15, 15] },
    question: "What support is available if tinnitus is disrupting sleep?",
    diary: ["Uninterrupted evening routine", null, "Harder to settle at bedtime"],
  },
  {
    id: "conversation", name: "Buzzing during conversation", description: "Alex notices a buzz and finds group conversation tiring. The fictional report shows higher thresholds at higher frequencies.",
    character: "Buzzing", priority: "Conversation", comfort: "Ordinary sound feels comfortable", shape: "Irregular buzz",
    chart: { left: [15, 20, 25, 35, 45, 55], right: [15, 15, 20, 30, 40, 50] },
    question: "Can we review the hearing results and discuss options for group conversations?",
    diary: ["Managed a quiet conversation", "Group conversation took extra effort", null],
  },
  {
    id: "comfort", name: "Hissing and sound sensitivity", description: "Jo describes a hiss and finds some everyday sounds uncomfortable. No hearing report is available in this example.",
    character: "Hissing", priority: "Sound comfort", comfort: "Some everyday sounds feel uncomfortable", shape: "Broad texture",
    chart: null,
    question: "How can we talk about sound sensitivity and make the appointment comfortable?",
    diary: [null, "Left a noisy room early", "Stayed for a quiet visit"],
  },
];

export const choices = {
  character: ["Ringing", "Buzzing", "Hissing", "Mixed", "Other", "Not sure", "Skip"],
  priority: ["Sleep", "Conversation", "Concentration", "Sound comfort", "Other", "Not sure", "Skip"],
  comfort: ["Ordinary sound feels comfortable", "Some everyday sounds feel uncomfortable", "Other", "Not sure", "Skip"],
};
export const frequencies = [250, 500, 1000, 2000, 4000, 8000];
export const defaultScenario = scenarios[0];

const labels = { character: "Sound description", priority: "Daily-life priority", comfort: "Sound comfort" };
const questions = {
  Sleep: scenarios[0].question,
  Conversation: scenarios[1].question,
  Concentration: "What support is available if tinnitus makes it harder to concentrate?",
  "Sound comfort": scenarios[2].question,
};

/** @param {typeof defaultScenario} scenario @param {Partial<Record<keyof typeof choices, string>>} observations */
export function appointmentNote(scenario, observations) {
  const lines = /** @type {Array<keyof typeof choices>} */ (Object.keys(choices))
    .flatMap((key) => {
      const value = observations[key];
      return value && value !== "Skip" && choices[key].includes(value) ? [`${labels[key]}: ${value}`] : [];
    });
  const priority = observations.priority ?? "";
  const question = Object.hasOwn(questions, priority)
    ? questions[/** @type {keyof typeof questions} */ (priority)]
    : "What would be helpful to cover in this appointment?";
  return ["Tinnitus Lab · fictional example", `Example: ${scenario.name}`, "", ...lines,
    "", `Question to discuss: ${question}`].join("\n");
}

export const capabilities = /** @type {const} */ ([
  { name: "History & daily impact", path: "History, context, what matters to the person", decision: "Build", fit: "High", evidence: "Guideline", next: "Test note usefulness and time to prepare.", source: "nice" },
  { name: "Referral & escalation", path: "GP, emergency care, audiology or ENT as appropriate", decision: "Link out", fit: "Limited", evidence: "Australian guidance", next: "Validate fixed referral copy with a clinician before personalised rules.", source: "healthdirect" },
  { name: "Ear examination", path: "Otoscopy and tympanometry when indicated", decision: "Clinician", fit: "None", evidence: "Guideline", next: "Keep examination and interpretation in care.", source: "nice" },
  { name: "Hearing tests", path: "Calibrated air/bone, speech or speech-in-noise as indicated", decision: "Clinician", fit: "None", evidence: "Guideline", next: "Compare validated screening separately. Reject browser threshold claims.", source: "who" },
  { name: "Reading an audiogram", path: "Review a clinician’s report and confirm both ears and units", decision: "Prototype", fit: "High", evidence: "Guideline", next: "Prove label comprehension using fictional reports.", source: "nice" },
  { name: "Sound character & comfort", path: "Describe sound and sensitivity in ordinary language", decision: "Prototype", fit: "Partial", evidence: "Guideline", next: "Study visual examples first. Defer pitch, bandwidth and audio A/B.", source: "nice" },
  { name: "Education & counselling", path: "Explain results, agree priorities and plan a follow-up", decision: "Build", fit: "High", evidence: "Guideline", next: "Compare sourced cards with a static guide.", source: "va" },
  { name: "CBT & ACT", path: "Qualified support for tinnitus-related distress", decision: "Research", fit: "Limited", evidence: "Guideline + trials", next: "Compare guided workflows with clinician review. Keep treatment out of the demo.", source: "trial" },
  { name: "Sound support & devices", path: "Comfortable sound choices and hearing devices when appropriate", decision: "Defer", fit: "Limited", evidence: "Guidelines differ", next: "Review output safety and the evidence for each intended use.", source: "va" },
  { name: "Sleep & concentration", path: "Discuss functional goals and other factors with a clinician", decision: "Build", fit: "High", evidence: "Guideline", next: "Test a goal-first note without daily symptom prompts.", source: "nice" },
  { name: "Follow-up & outcomes", path: "Agree review intervals and suitable validated measures", decision: "Research", fit: "Partial", evidence: "Guideline", next: "Check TFI/THI licensing and avoid replacing missing values with zero.", source: "nice" },
]);

export const sources = {
  healthdirect: { title: "healthdirect · Tinnitus", url: "https://www.healthdirect.gov.au/symptoms/tinnitus" },
  hearingLoss: { title: "healthdirect · Hearing loss", url: "https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss" },
  nice: { title: "NICE NG155 · Assessment and management", url: "https://www.nice.org.uk/guidance/ng155/chapter/Recommendations" },
  va: { title: "VA/DoD · Tinnitus guideline", url: "https://www.healthquality.va.gov/guidelines/CD/tinnitus/index.asp" },
  who: { title: "WHO · hearWHO", url: "https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-hearing-checks-and-the-hearwho-app" },
  trial: { title: "Beukes et al. · Guided internet CBT trial", url: "https://pubmed.ncbi.nlm.nih.gov/30286238/" },
};

export const tinnitusLab = {
  id: "tinnitus-lab", title: "Tinnitus Lab", path: "/tinnitus-lab",
  url: "https://composer.loftwah.com/tinnitus-lab",
  issue: "https://github.com/loftwah/app-composer/issues/1526",
  description: "Explore what happens between noticing tinnitus and talking to a clinician. Try a silent, fictional appointment-prep workbench and read the research behind it.",
  article: "/articles/tinnitus-lab",
  cover: "/campaign/tinnitus-lab-20261201/og-20261201.jpg",
  coverAlt: "Tinnitus Lab. Between appointments. Fine orange and sage signal lines on pine green, with the App Composer mark and composer.loftwah.com.",
};
