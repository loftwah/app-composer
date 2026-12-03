import type { Decision } from "../lib/portfolio-decision-contract";

const room = { label: "Play Signal Room", url: "https://composer.loftwah.com/activity/portfolio/room" };
const research = { label: "First-use study", url: "https://github.com/loftwah/app-composer/issues/7#issuecomment-7379357114" };

export const signalRoomDecisions = [
  {
    id: "maestro-first-minute", project: "App Composer", category: "Product direction",
    question: "What should someone get to do in their first minute with Maestro?",
    context: "Try the working reference in each choice. Pick the one you would show a friend to explain what Maestro does.",
    maxSelections: 1, sources: [
      room,
      { label: "Try the Paperwork sample", url: "https://paperwork.loftwah.com/?sample=garden" },
      { label: "Play the release replay", url: "https://maestro.loftwah.com/share/project-map" },
      research,
    ],
    options: [
      { id: "play-activity", title: "Play a week of real project activity", pitch: "Switch projects, play the week and inspect a day’s source in Signal Room.",
        outcome: "A visitor can see how Maestro connects the projects and their evidence.", pro: "Real current data, no account to start.", con: "It shows operation more directly than creating an app." },
      { id: "make-sample", title: "Change a working example", pitch: "Try Paperwork’s sample, make an edit and see it immediately.",
        outcome: "A visitor leaves with something they changed.", pro: "The action and result are on the same screen.", con: "A PDF alone tells only part of the Maestro story." },
      { id: "check-release", title: "Verify that a real change shipped", pitch: "Follow the Project Map replay from a real issue to its source and serving build.",
        outcome: "A visitor can explain how work moves into production.", pro: "A concrete example of running a project.", con: "The current replay walks a historical record. A guest action needs its own playable example." },
    ],
  },
  {
    id: "maestro-agent-return", project: "App Composer", category: "Workflow",
    question: "When you come back after asking an agent to help, what should you see first?",
    context: "The activity room shares dated readings with its API. Project Map links GitHub work and release evidence. The next pass can use those same records to help you resume.",
    maxSelections: 1, sources: [room, { label: "Playable Maestro delegation", url: "https://github.com/loftwah/app-composer/issues/1792" }],
    options: [
      { id: "result-first", title: "Show the result and the proof", pitch: "Start with what changed, its source and the relevant test or receipt.",
        outcome: "Check the effect quickly and open details if needed.", pro: "Useful when you trust the job and want the result.", con: "A summary can hide the reason for a surprising change." },
      { id: "replay-first", title: "Replay the important steps", pitch: "Walk through what the agent found, tried and changed.",
        outcome: "See how the result came about.", pro: "Useful for a surprising decision or a demo.", con: "More time to review routine work." },
      { id: "needs-you-first", title: "Show only what needs a decision", pitch: "Open on the choices and blockers you can actually resolve.",
        outcome: "Give direction and get out again quickly.", pro: "Works well when you have limited time.", con: "Completed work needs a clear place you can return to." },
    ],
  },
  {
    id: "maestro-share-payoff", project: "App Composer", category: "Creative review",
    question: "What would make you want to show someone Maestro?",
    context: "Choose the presentation you would actually send. You can name a specific moment from Signal Room or the public walkthroughs in your note.",
    maxSelections: 1, sources: [room, { label: "Creator Hub walkthrough", url: "https://composer.loftwah.com/creator-hub" }],
    options: [
      { id: "invite-to-play", title: "An example they can play themselves", pitch: "One direct link to a working example with an immediate action.",
        outcome: "The other person can discover the result for themselves.", pro: "Shows the actual product.", con: "They have to spend time interacting." },
      { id: "one-take-tour", title: "A short tour of one real outcome", pitch: "Show the starting state, the action and the result in one take.",
        outcome: "A shareable clip with a complete story.", pro: "Fast to understand in a feed.", con: "Needs a live example beside it for deeper interest." },
      { id: "before-after", title: "A before-and-after they can inspect", pitch: "Show what changed in a real project and let them open its evidence.",
        outcome: "A compact story with a verifiable payoff.", pro: "Easy to discuss and compare.", con: "It may appeal more to builders than to first-time visitors." },
    ],
  },
] satisfies Decision[];
