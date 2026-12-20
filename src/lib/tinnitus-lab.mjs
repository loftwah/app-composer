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

/** @param {Partial<Record<keyof typeof choices, string>>} observations @param {Set<string>} [included] */
function observationLines(observations, included) {
  return /** @type {Array<keyof typeof choices>} */ (Object.keys(choices))
    .flatMap((key) => {
      const value = observations[key];
      return (!included || included.has(key)) && value && value !== "Skip" && choices[key].includes(value)
        ? [`${labels[key]}: ${value}`] : [];
    });
}

/** @param {typeof defaultScenario} scenario @param {Partial<Record<keyof typeof choices, string>>} observations */
export function appointmentNote(scenario, observations) {
  return ["Tinnitus Lab · fictional example", `Example: ${scenario.name}`, "", ...observationLines(observations),
    "", `Question to discuss: ${appointmentQuestion(observations.priority)}`].join("\n");
}

/** @param {string} [priority] */
function appointmentQuestion(priority = "") {
  return typeof priority === "string" && Object.hasOwn(questions, priority)
    ? questions[/** @type {keyof typeof questions} */ (priority)]
    : "What would be helpful to cover in this appointment?";
}

/** @param {Partial<Record<keyof typeof choices, string>>} observations @param {Set<string>} included */
export function appointmentHandoff(observations, included) {
  const lines = observationLines(observations, included);
  if (included.has("question")) {
    const priority = included.has("priority") ? observations.priority : undefined;
    lines.push(`Question to discuss: ${appointmentQuestion(priority)}`);
  }
  return {
    hasDetails: lines.length > 0,
    text: ["Tinnitus Lab · fictional example", "", ...lines].join("\n"),
  };
}

export const education = [
  {
    id: "plain", lang: "en", label: "Plain English", title: "What is tinnitus?",
    body: "Tinnitus is hearing a sound, like ringing or buzzing, when there’s no sound around you causing it. The sound can be different for different people. It can make it harder to sleep or concentrate.",
    source: { label: "healthdirect · Tinnitus", url: "https://www.healthdirect.gov.au/symptoms/tinnitus" },
  },
  {
    id: "detail", lang: "en", label: "More detail", title: "What does the hearing report tell me?",
    body: "An audiogram records hearing thresholds at specific frequencies. Tinnitus can occur with or without measured hearing loss. Thresholds in the expected range do not establish the cause of tinnitus. A clinician interprets the report alongside the person’s experience and other findings.",
    source: { label: "NIDCD · Tinnitus", url: "https://www.nidcd.nih.gov/health/tinnitus" },
  },
  {
    id: "spanish", lang: "es", label: "Español", title: "¿Qué es el tinnitus?",
    body: "El tinnitus es oír un sonido, como un pitido o un zumbido, sin que haya un sonido externo que lo produzca. Cada persona puede oír un sonido distinto. A algunas personas les cuesta dormir o concentrarse.",
    source: { label: "MedlinePlus · Tinnitus", url: "https://medlineplus.gov/spanish/tinnitus.html" },
  },
];

export const sources = {
  healthdirect: { title: "healthdirect · Tinnitus", url: "https://www.healthdirect.gov.au/symptoms/tinnitus" },
  crisis: { title: "healthdirect · Mental health crisis support", url: "https://www.healthdirect.gov.au/healthcare-and-services/mental-health/mental-health-crisis-support" },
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
  description: "Tinnitus doesn’t follow appointment times. Why should support? Try the fictional workbench and explore a proposal for hearing care in Australia.",
  article: "/articles/tinnitus-lab",
  cover: "/campaign/tinnitus-lab-20261202/care-og.jpg",
  coverAlt: "Tinnitus Lab. Care beyond the appointment. An open notebook and orange pencil beside the campaign title.",
};

export const tinnitusLabMedia = {
  path: "/tinnitus-lab/watch/",
  title: "Tinnitus Lab — Care beyond the appointment",
  description: "Dean Lofts shares his experience of tinnitus and demonstrates fictional tools for the hours between hearing-care appointments.",
  film: "/media-studio/watch/tinnitus-lab-care-beyond-the-appointment-eee130ea.mp4",
  poster: "/campaign/tinnitus-lab-20261202/care-film-poster-v2.jpg",
  captions: "/campaign/tinnitus-lab-20261202/care-film.en-AU.vtt",
  transcript: "/campaign/tinnitus-lab-20261202/care-film-transcript.txt",
  revision: "eee130ea811eb651a0394e08394d82d214ab32a7bebf968c3bafff82586d3d22",
};
