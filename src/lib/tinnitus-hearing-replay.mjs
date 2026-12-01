import { frequencies, scenarios } from "./tinnitus-lab.mjs";

export const replayLength = 8;
export const supportedFrequencies = [500, 1000, 4000];

/** @param {{level: number, heard: boolean}[]} trials */
export function nextDemoLevel(trials) {
  const last = trials.at(-1);
  if (!last) return 30;
  return Math.min(65, Math.max(5, last.level + (last.heard ? -10 : 5)));
}

/** @param {{level: number, heard: boolean}[]} trials @param {boolean} heard */
export function recordDemoResponse(trials, heard) {
  if (trials.length >= replayLength || typeof heard !== "boolean") return trials;
  return [...trials, { level: nextDemoLevel(trials), heard }];
}

/** @param {string} ear @param {number} frequency */
export function exampleTrials(ear, frequency) {
  const index = frequencies.indexOf(frequency);
  const chart = scenarios[1].chart;
  if ((ear !== "left" && ear !== "right") || !chart || !supportedFrequencies.includes(frequency)) return [];
  const threshold = chart[ear][index];
  /** @type {{level: number, heard: boolean}[]} */
  let trials = [];
  for (let i = 0; i < replayLength; i++) {
    trials = recordDemoResponse(trials, nextDemoLevel(trials) >= threshold);
  }
  return trials;
}

/** @param {string} ear @param {number} frequency @param {{level: number, heard: boolean}[]} trials */
export function exampleTrialCsv(ear, frequency, trials) {
  if ((ear !== "left" && ear !== "right") || !supportedFrequencies.includes(frequency)) return "";
  const lines = trials.map(({ level, heard }, index) =>
    ["fictional", ear, frequency, index + 1, level, heard ? "heard" : "missed"].join(","));
  return ["origin,ear,frequency_hz,trial,example_level_db_hl,response", ...lines].join("\n") + "\n";
}
