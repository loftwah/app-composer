export const beatRows = [
  { sound: "Kick", steps: [0, 7, 10, 16, 23, 26, 32, 34, 39, 42, 48, 55, 58] },
  { sound: "Snare", steps: [4, 12, 20, 28, 36, 44, 52, 60, 61, 63] },
  { sound: "Closed hat", steps: [16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 48, 50, 52, 54, 56, 58, 60, 62] },
  { sound: "Open hat", steps: [46] },
  { sound: "Rim", steps: [62] },
];

/** @param {number} step */
export function countStep(step) {
  return (Math.floor(step / 4) + 1) + ["", " e", " and", " a"][step % 4];
}
