import { sources } from "../lib/tinnitus-lab.mjs";

const privacy = {
  title: "OAIC guidance on health privacy",
  url: "https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/health-service-providers/guide-to-health-privacy",
};
const devices = {
  title: "TGA guidance on software and medical devices",
  url: "https://www.tga.gov.au/resources/guidance/understanding-how-we-regulate-software-based-medical-devices",
};
const guidedTrial = {
  title: "Audiologist-guided online CBT trial",
  url: "https://pubmed.ncbi.nlm.nih.gov/35156936/",
};

export const tinnitusLabRoadmap = [
  {
    id: "language", title: "Start with words and paperwork",
    intro: "These are small things people already do on their own. AI could save effort when the notes are messy, the language is unfamiliar or the report is hard to read.",
    entries: [
      {
        id: "history", title: "Tell the story once",
        brief: "Turn a jumble of observations into a short note you can edit and take to an appointment.",
        why: "A first draft is easy to check against what you actually wrote. Pinning down a date or guessing a cause is a different job, especially when you’re unsure.",
        could: "Group your own words by what changed, what’s getting in the way and what you want to ask. Quote the lines behind each point. If you say “maybe late winter”, keep that uncertainty in the note.",
        needs: "An edit screen with the original beside the draft, a save and share choice you control, and a private place to process any real notes.",
        test: "Give people the same fictional notes. Compare AI and a simple form on time, invented details and whether a clinician finds the result useful.",
        evidence: [sources.nice, privacy],
      },
      {
        id: "audiogram", title: "Make the hearing report readable",
        brief: "Show how the dots, symbols and numbers in a report relate to one another.",
        why: "A file can be re-expressed. It’s easy to make a dangerous mess if a scan flips the ears, reads an axis backwards or turns a blank into a measurement.",
        could: "Extract the figures from a clinician’s report, let you inspect each point against the original, and explain the chart in plain language. When data is ambiguous, leave it blank and show the source crop.",
        needs: "A supported set of report formats, an accessible exact-values view, an audiologist-checked test set and permission to handle the file privately.",
        test: "Measure errors by ear, unit and marker type on held-out reports. Require an explicit ‘can’t read this’ for degraded scans.",
        evidence: [sources.nice, privacy],
      },
      {
        id: "education", title: "Find a straight answer",
        brief: "Get an explanation you can read, hear from your own reader, translate or take back to your clinician.",
        why: "Explaining the same published guidance in different words can help. A model can also make an unsupported answer sound reassuring. Counselling needs a person who can hear your concerns and respond to them.",
        could: "Answer ‘Can tinnitus happen with normal hearing thresholds?’ by finding reviewed guidance first, quoting its basis and offering a version in everyday language. Show when sources disagree.",
        needs: "A small maintained library with an owner and review date, clickable citations, and a fallback that offers the original reading when the answer isn’t supported.",
        test: "Ask the same questions of an evidence page and the assistant. Check factual accuracy, citation fit, translations and how often each helps someone find an answer.",
        evidence: [sources.nice, sources.va],
      },
      {
        id: "daily-life", title: "Work on what’s getting in the way",
        brief: "Make room for sleep, conversation or focus as goals in their own right.",
        why: "A tool can help you name a goal. Deciding why you’re sleeping badly or which treatment might help requires more context than a few check-ins provide.",
        could: "Help turn ‘evenings are getting harder’ into something you can discuss, like what makes settling down difficult. Bring back the plan you agreed on when you ask for it.",
        needs: "User-chosen goals, opt-in reminders with a clear off switch, and a vetted library if the tool displays advice or exercises.",
        test: "Compare a goal-first note with a symptom log. Ask which takes less effort and leads to a more useful conversation. Measure longer-term benefit separately.",
        evidence: [sources.nice],
      },
    ],
  },
  {
    id: "care", title: "Build alongside a care team",
    intro: "The best version connects to a real person or service. Software can look after information and follow-through while a qualified team owns the decisions.",
    entries: [
      {
        id: "referral", title: "Help someone get to the right service",
        brief: "Show where to go and give the person a short summary they can bring along.",
        why: "A fluent answer can still miss a time-sensitive detail. The right next step depends on timing, symptoms and local services.",
        could: "Explain unfamiliar terms, surface the current local care route and prepare a handoff the person can check. Reviewed rules would set the urgent advice before any model response is shown.",
        needs: "Clinician-owned Australian referral rules, regularly checked service information, a path to human help, and tests showing that an unclear answer or model failure cannot hide urgent advice.",
        test: "Have clinicians review missed and unnecessary referrals on fictional edge cases, including missing information and changes in phrasing.",
        evidence: [sources.healthdirect, sources.hearingLoss, devices],
      },
      {
        id: "examination", title: "Help a clinician review an ear exam",
        brief: "A remote clinician could get a usable image and the context needed to review it.",
        why: "A chat or ordinary selfie doesn’t capture the view an ear examination needs. Incomplete images can look clear enough to invite the wrong conclusion.",
        could: "With compatible imaging equipment, check whether the operator captured a readable view, organise it with relevant history and flag an unreadable image for another capture or an in-person exam.",
        needs: "Purpose-built hardware, a suitable capture pathway, consent, representative labelled examples and a clinician who reviews the result.",
        test: "Check image quality and missed findings against an in-person reference, including failures across operators and devices.",
        evidence: [sources.nice, devices],
      },
      {
        id: "therapy", title: "Support a therapist-led programme",
        brief: "Make it easier to return to the exercises and goals you agreed on with a professional.",
        why: "Studies of structured digital CBT tell us about those programmes and their support. They don’t establish that a general chatbot can safely deliver CBT or ACT.",
        could: "Show one approved exercise at a time, explain its wording, and draft a check-in you choose to share with the practitioner. Escalation and changes to care would stay with the team.",
        needs: "A licensed or independently authored programme, trained oversight, a plan for distress, adverse-event review, evidence for the specific intervention and an Australian intended-purpose assessment.",
        test: "Compare against the same programme without AI. Check adherence, accessibility, practitioner effort, harms and patient-relevant outcomes.",
        evidence: [sources.nice, guidedTrial, devices],
      },
      {
        id: "follow-up", title: "Remember what changed",
        brief: "Walk into a follow-up with a clear record of what you tried, what mattered and what you still want to ask.",
        why: "Missing entries mean we don’t know. Changes in a diary can have many explanations. Scoring a questionnaire or declaring an improvement is a different task from summarising your notes.",
        could: "Bring together a few opt-in observations, quote examples from difficult and easier days, and draft questions for the next conversation.",
        needs: "Consent, retention limits, export and deletion, named gaps in the record, and permission plus correct scoring for any formal measure.",
        test: "Check whether both people can trace a summary to the original entries. Count missingness and compare useful follow-ups with paper notes.",
        evidence: [sources.nice, privacy],
      },
    ],
  },
  {
    id: "sound", title: "Get the measurement right first",
    intro: "An AI model can help interpret or explain a trustworthy input. It can’t calibrate your headphones by looking at the volume slider.",
    entries: [
      {
        id: "hearing-tests", title: "Make hearing checks easier to access",
        brief: "Help someone tell whether a validated screening tool or a full hearing assessment answers their question.",
        why: "A screen and a hearing threshold answer different questions. A defined, tested device setup can measure thresholds. A browser volume control by itself gives you no calibration.",
        could: "Guide someone to a validated speech-in-noise screen such as hearWHO. If they have a supported Apple setup, explain how to find its hearing test and bring the report to an appointment.",
        needs: "Validated screening for its intended setting. Clinical threshold testing additionally needs calibrated equipment, appropriate conditions and qualified interpretation.",
        test: "Compare results with the right clinical reference. Check referral accuracy and whether the approach works across devices and listening environments.",
        evidence: [sources.who, sources.appleHearing, sources.nice, devices],
      },
      {
        id: "sound-character", title: "Find words for the sound and what feels comfortable",
        brief: "Describe buzzing, ringing, hiss, a mixture or a sound you’re still trying to explain.",
        why: "Descriptions can help someone feel understood. An approximate pitch match doesn’t establish why tinnitus is happening. Repeated or uncomfortable comparisons can also get in the way.",
        could: "Offer words, images and a way to say ‘none of these’. With appropriate oversight, a separate research tool could test whether short, self-controlled comparisons help a person communicate how it feels.",
        needs: "A silent route, a no-match option, a clear research question, clinician and participant input, and verified sound levels and reliable stop controls before any audio study.",
        test: "Compare ordinary language, silent illustrations and reviewed sound comparisons on usefulness and comfort. Participation and stopping must stay voluntary.",
        evidence: [sources.nice, sources.va],
      },
      {
        id: "sound-support", title: "Find sound options a person can actually use",
        brief: "Help someone keep track of what feels comfortable and bring that information to their hearing team.",
        why: "What a person can tolerate varies. Guidelines take different positions on sound therapy, and professional hearing devices come with fitting and device-specific controls.",
        could: "Start with a short, deliberate A/B of neutral background textures and an easy Stop button. Help someone put their own preference into words. Clinical programmes and fitted hearing devices would need their own workflow.",
        needs: "Evidence for the specific use, compatible equipment, safe output and stop behaviour, human fitting where required, and a defined decision about what the software is claiming to do.",
        test: "Measure comfort, withdrawal, stop reliability and daily-life impact. Test any therapeutic claim separately against an appropriate comparison.",
        evidence: [sources.nice, sources.va, devices],
      },
    ],
  },
] as const;
