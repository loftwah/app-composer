// Versioned fictional fixtures. Null audiograms mean no report in the example.
export const scenarios = [
  {
    id: "sleep", name: "Ringing at bedtime", description: "Sam notices a steady ring when getting ready to sleep. The example hearing report shows thresholds in the expected range at the frequencies tested.",
    character: "Ringing", priority: "Sleep", comfort: "Mostly comfortable", shape: "Steady tone",
    chart: { left: [10, 10, 5, 10, 10, 15], right: [10, 5, 10, 15, 15, 15] },
    question: "What support is available if tinnitus is disrupting sleep?",
    diary: ["Uninterrupted evening routine", null, "Harder to settle at bedtime"],
  },
  {
    id: "conversation", name: "Buzzing during conversation", description: "Alex notices a buzz and finds group conversation tiring. The fictional report shows higher thresholds at higher frequencies.",
    character: "Buzzing", priority: "Conversation", comfort: "Mostly comfortable", shape: "Irregular buzz",
    chart: { left: [15, 20, 25, 35, 45, 55], right: [15, 15, 20, 30, 40, 50] },
    question: "Can we review the hearing results and discuss options for group conversations?",
    diary: ["Managed a quiet conversation", "Group conversation took extra effort", null],
  },
  {
    id: "comfort", name: "Hissing and sound sensitivity", description: "Jo describes a hiss and finds some everyday sounds uncomfortable. No hearing report is available in this example.",
    character: "Hissing", priority: "Sound comfort", comfort: "Some feel uncomfortable", shape: "Broad texture",
    chart: null,
    question: "How can we talk about sound sensitivity and make the appointment comfortable?",
    diary: [null, "Left a noisy room early", "Stayed for a quiet visit"],
  },
];

export const choices = {
  character: ["Ringing", "Buzzing", "Hissing", "Mixed", "Other", "Not sure", "Skip"],
  priority: ["Sleep", "Conversation", "Concentration", "Sound comfort", "Other", "Not sure", "Skip"],
  comfort: ["Mostly comfortable", "Some feel uncomfortable", "Other", "Not sure", "Skip"],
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

export const sources = {
  healthdirect: { title: "healthdirect · Tinnitus", url: "https://www.healthdirect.gov.au/symptoms/tinnitus" },
  hearingLoss: { title: "healthdirect · Hearing loss", url: "https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss" },
  nice: { title: "NICE NG155 · Assessment and management", url: "https://www.nice.org.uk/guidance/ng155/chapter/Recommendations" },
  va: { title: "VA/DoD · Tinnitus guideline", url: "https://www.healthquality.va.gov/guidelines/CD/tinnitus/index.asp" },
  who: { title: "WHO · hearWHO", url: "https://www.who.int/news-room/questions-and-answers/item/deafness-and-hearing-loss-hearing-checks-and-the-hearwho-app" },
  appleHearing: { title: "Apple · Check your setup and take a hearing test", url: "https://support.apple.com/en-au/120991" },
  trial: { title: "Beukes et al. · Guided internet CBT trial", url: "https://pubmed.ncbi.nlm.nih.gov/30286238/" },
};

export const tinnitusLab = {
  id: "tinnitus-lab", title: "Tinnitus Lab", path: "/tinnitus-lab",
  url: "https://composer.loftwah.com/tinnitus-lab",
  issue: "https://github.com/loftwah/app-composer/issues/1526",
  description: "Imagine better support between tinnitus appointments. See what AI could realistically do, what it would take, and try the silent appointment-note demo.",
  article: "/articles/tinnitus-lab",
  cover: "/campaign/tinnitus-lab-20261201/ai-roadmap-og-20261201.jpg",
  coverAlt: "Tinnitus Lab. What could AI do between appointments? Cream lettering on navy beside an open notebook and orange pencil in late-afternoon light. App Composer. composer.loftwah.com.",
};
