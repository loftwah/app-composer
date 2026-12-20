import assert from "node:assert/strict";
import { check } from "./_checks.mjs";
import trial from "../operations/spin-copy/trial.json" with { type: "json" };

export const id = "spin-copy-01";
export const name = "Recover a Spin link after a denied copy";
export function run() {
  return [
    check("denied", "Compare the two working prototypes after a refusal", () => {
      for (const width of [390, 1440]) {
        const rows = trial.trials.filter(row => row.width === width);
        assert.deepEqual(rows.map(row => [row.arm, row.selected, row.claimedCopy]), [
          ["existing", false, false], ["stitch", false, true],
        ]);
      }
      return "Spin opened Share. The design draft reported success. Neither selected the result.";
    }),
    check("coverage", "Identify the two missing comparisons", () => {
      assert.deepEqual(trial.trials.filter(row => row.blocked).map(row => row.arm), ["origami", "combined"]);
      return "Two routes needed the desktop editor. We have no evidence to rank those routes.";
    }),
    check("retry", "Check the selected link and the next successful attempt", () => {
      assert.deepEqual(trial.repair.map(row => row.width), [1440, 390, 320]);
      assert(trial.repair.every(row => row.selected && row.latestWin));
      return "All three layouts selected the link. A delayed error left a newer success in place.";
    }),
  ];
}
