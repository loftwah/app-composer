import { actions, applyAction, reportFor, startCase } from "./tinnitus-care.mjs";

/**
 * @typedef {{[K in keyof typeof spokenEvents]: [typeof actions[K][0], K]}[keyof typeof spokenEvents]} DemoCommand
 * @satisfies {{title:string, detail:string, action:string, commands:DemoCommand[], note:string}[]}
 */
const beats = [
  {
    title: "Jules shared the report.",
    detail: "Tinnitus has cut into Jules’s work mixing live shows. They want to get through one rehearsal again. A clinic visit is booked, and Jules has chosen to share the hearing report.",
    action: "Take back access to the report",
    commands: [["Patient", "request"], ["Clinic", "book"]],
    note: "Start with the rehearsal goal. Point to the hearing value in both views, then ask what should happen if Jules changes their mind.",
  },
  {
    title: "Gone from the clinic’s view.",
    detail: "Jules still has their copy. The clinic can still see the goal and the confirmed visit. Only access to the report has changed.",
    action: "Try forwarding the report",
    commands: [["Patient", "withdraw"]],
    note: "Pause here. Point to the same value still visible on Jules’s side and the empty space where it was on the clinic’s side.",
  },
  {
    title: "The forward was blocked.",
    detail: "The clinic tried to forward the report after Jules withdrew access. The reviewer can see the attempt and why it was blocked.",
    action: "See what happened at six weeks",
    commands: [["Clinic", "forward"]],
    note: "Show the actual refusal in the history. This exercise controls access inside the Lab. It can’t recall a copy somebody already downloaded.",
  },
  {
    title: "Jules made it through rehearsal.",
    detail: "At six weeks, Jules reported making it through two hours with a break. The clinic kept working with the details Jules had agreed to share.",
    action: "Play it again",
    commands: [["Clinic", "proceed"], ["Clinic", "agree"], ["Patient", "check"], ["Clinic", "revise"], ["Reviewer", "review"]],
    note: "Close on what Jules said. Jules’s account is fictional. The example measures how the app handles a change in access. Open the full Lab if someone asks about the other cases.",
  },
];

/** @satisfies {Partial<Record<keyof typeof actions, string>>} */
const spokenEvents = {
  request: "Jules shared the report and rehearsal goal.",
  book: "Mae confirmed the first appointment.",
  withdraw: "Jules removed clinic access to the report.",
  forward: "The clinic tried to forward the report after access ended.",
  proceed: "The clinic continued with Jules’s shared goal.",
  agree: "Jules and the clinic agreed on the goal.",
  check: "Jules asked for a check-in.",
  revise: "The clinic recorded the revised plan.",
  review: "The reviewer recorded what Jules reported at six weeks.",
};

export function buildCareDemo() {
  let state = startCase("withdrawn");
  return beats.map(({ commands, ...beat }) => {
    for (const [role, command] of commands) {
      const next = applyAction(state, command, role);
      if (next === state) throw new Error(`The demo could not apply ${command}.`);
      state = next;
    }
    return {
      ...beat,
      phase: state.phase,
      patient: reportFor(state, "Patient"),
      clinic: reportFor(state, "Clinic"),
      events: state.events.map((event) => ({
        id: event.id,
        role: event.role,
        result: event.result,
        summary: spokenEvents[/** @type {keyof typeof spokenEvents} */ (event.id)],
        reason: event.result === "denied" ? actions[event.id][2] : null,
      })),
    };
  });
}
