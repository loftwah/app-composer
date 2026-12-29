import { beatRows } from "../src/lib/drum-pattern.mjs";
import { fresh, validate } from "../public/sp16/project.js";
import { Engine } from "../public/sp16/audio.js";
import { writeFileSync } from "node:fs";
const p = fresh();
p.swing = 0;
p.patterns[0] = {
  length: 64,
  hits: beatRows.flatMap(({ steps }, i) =>
    steps.map((step) => ({
      pad: [0, 1, 2, 3, 5][i],
      step,
      velocity: (110 - i * 8) / 127,
      offset: 0,
      repeat: 1,
      chance: 1,
    })),
  ),
};
const path = "public/drum-machines/daw/Four-bars";
writeFileSync(path + ".json", JSON.stringify(validate(p), null, 2) + "\n");
writeFileSync(
  path + ".mid",
  new Uint8Array(await new Engine(() => p).exportMidi().arrayBuffer()),
);
