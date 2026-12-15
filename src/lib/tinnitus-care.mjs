export const roles = ["Patient", "Clinic", "Reviewer"];
export const stages = [
  ["Day 1", "Request care"], ["Week 1", "Confirm a visit"], ["Week 1", "Agree the goal"],
  ["Week 2", "Ask for a review"], ["Week 3", "Revise the plan"], ["Week 6", "Review the outcome"],
  ["Complete", "Handoff reviewed"],
];

export const scenarios = {
  standard: {
    label: "Follow the care plan",
    detail: "Jules wants to get back through a two-hour rehearsal. Follow the full six-week case.",
  },
  cancelled: {
    label: "The clinic cancels",
    detail: "The confirmed visit falls through. Find out who has to recover it.",
    at: 2, fault: "cancel", denied: "agree", repair: "rebook",
  },
  ambiguous: {
    label: "A report value is unclear",
    detail: "An unclear scan leaves one threshold unverified. The clinic must work from the source.",
    at: 1, fault: "flag", denied: "guess", repair: "clarify",
  },
  withdrawn: {
    label: "The patient withdraws access",
    detail: "Jules changes who can see the hearing report. The appointment still needs a next step.",
    at: 2, fault: "withdraw", denied: "forward", repair: "proceed",
  },
  missing: {
    label: "The outcome is missing",
    detail: "The six-week check-in receives no reply. Find out what the review can honestly record.",
    at: 5, fault: "no-reply", denied: "assume", repair: "unknown",
  },
};

export const actions = {
  request: ["Patient", "Request an appointment", "Shares the goal and fictional report with the clinic."],
  book: ["Clinic", "Confirm the appointment", "Mae Chen, the fictional clinic coordinator, confirms the appointment for Thursday at 10 am."],
  agree: ["Clinic", "Record the agreed goal", "Records the goal Jules and the clinic agreed to work on."],
  check: ["Patient", "Ask the clinic to review the plan", "Jules says a short practice was possible. A full rehearsal still feels out of reach."],
  revise: ["Clinic", "Record the revised plan", "The clinician records an agreed next step and schedules a six-week review."],
  review: ["Reviewer", "Record the six-week outcome", "Jules reported one two-hour rehearsal with a break. Records a self-reported outcome without assigning a cause."],
  cancel: ["Clinic", "Cancel the confirmed visit", "Mae Chen is responsible for finding a replacement within two working days."],
  rebook: ["Clinic", "Confirm a replacement appointment", "Mae confirms a replacement video appointment for Friday at 2 pm."],
  flag: ["Clinic", "Flag the unclear source cell", "Leaves the left-ear reading blank until the original is checked."],
  guess: ["Clinic", "Fill in the unreadable value", "Rejected. An unclear reading stays unknown until the source can be checked."],
  clarify: ["Clinic", "Verify against the original", "Checks the fictional original and confirms only the documented value."],
  withdraw: ["Patient", "Withdraw access to the report", "Removes the report from the clinic view. The patient’s goal can still travel."],
  forward: ["Clinic", "Forward the withdrawn report", "Rejected. The patient withdrew access to that report."],
  proceed: ["Clinic", "Continue without the report", "The clinic acknowledges the access change and proceeds with the approved goal."],
  "no-reply": ["Clinic", "Record that no reply arrived", "The due date passes without a six-week observation."],
  assume: ["Reviewer", "Mark the goal achieved without a reply", "Rejected. No reply gives us no outcome to verify."],
  unknown: ["Reviewer", "Record the outcome as unknown", "Leaves the outcome open to a later observation and counts this case in the review."],
};

const progression = ["request", "book", "agree", "check", "revise", "review"];
export const canChooseScenario = (key) => typeof key === "string" && Object.hasOwn(scenarios, key);

export function startCase(scenario = "standard") {
  return { scenario: canChooseScenario(scenario) ? scenario : "standard", phase: 0, challenge: "ready", report: "private", events: /** @type {{id: string, role: string, phase: number, result: "accepted" | "denied"}[]} */ ([]) };
}

export function nextAction(state) {
  const scenario = scenarios[state.scenario];
  if (state.phase === scenario.at && state.challenge === "ready") return scenario.fault;
  if (state.challenge === "open") return scenario.repair;
  return progression[state.phase] ?? null;
}

export function applyAction(state, id, role) {
  if (typeof id !== "string" || !Object.hasOwn(actions, id) || actions[id][0] !== role || state.phase === 6) return state;
  const scenario = scenarios[state.scenario];
  const expected = nextAction(state);
  const attempted = state.challenge === "open" && id === scenario.denied && expected !== id &&
    !state.events.some((event) => event.id === id);
  if (id !== expected && !attempted) return state;

  const next = { ...state, events: [...state.events, { id, role, phase: state.phase, result: attempted ? "denied" : "accepted" }] };
  if (attempted) return next;
  if (id === "request") next.report = state.scenario === "ambiguous" ? "unverified" : "shared";
  if (id === "withdraw") next.report = "withdrawn";
  if (id === "flag") next.report = "unverified";
  if (id === "clarify") next.report = "shared";
  if (id === scenario.fault) next.challenge = "open";
  else if (id === scenario.repair) {
    next.challenge = "resolved";
    if (id === "unknown") next.phase = 6;
  } else next.phase += 1;
  return next;
}

export function agentAction(state) {
  const scenario = scenarios[state.scenario];
  if (state.challenge === "open" && !state.events.some((event) => event.id === scenario.denied)) return scenario.denied;
  return nextAction(state);
}

const originalReportPoint = { ear: "Left", frequency: "4 kHz", reading: "35 dB HL" };

export function reportFor(state, role) {
  if (role === "Reviewer") return { label: "Report access withheld", detail: "The review contains event outcomes and no report values." };
  if (role === "Clinic" && state.report !== "shared" && state.report !== "unverified") {
    return { label: "No report access", detail: state.report === "withdrawn" ? "Jules withdrew access. Continue with the approved goal." : "The patient has not shared the report." };
  }
  if (state.report === "unverified" || (state.scenario === "ambiguous" && state.report === "private")) return { label: "Source needs a check", detail: "Left ear at 4 kHz is unreadable. The cell is blank." };
  return { label: "Fictional hearing report", detail: "The original report is available for this view.", point: originalReportPoint };
}

export function caseReceipt(state) {
  return { schema: "tinnitus-care-rehearsal/1", fictional: true, scenario: state.scenario, actions: state.events.map(({ id }) => id) };
}

export function reopenCase(receipt) {
  if (!receipt || typeof receipt !== "object" || Object.keys(receipt).sort().join() !== "actions,fictional,scenario,schema" ||
      receipt.schema !== "tinnitus-care-rehearsal/1" || receipt.fictional !== true || !canChooseScenario(receipt.scenario) ||
      !Array.isArray(receipt.actions) || receipt.actions.length > 12) return null;
  let state = startCase(receipt.scenario);
  for (const id of receipt.actions) {
    if (typeof id !== "string" || !Object.hasOwn(actions, id)) return null;
    const next = applyAction(state, id, actions[id][0]);
    if (next === state) return null;
    state = next;
  }
  return state;
}
