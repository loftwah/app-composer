// Private inputs only. Print counts, never raw OCR or private receipt paths.
import { readFileSync } from "node:fs";
import { measure } from "../src/lib/share-visual.ts";
import signatures from "../src/data/share-visual.json" with { type: "json" };
const [data, observed] = process.argv.slice(2);
const load = (path) => JSON.parse(readFileSync(path));
const { tasks, corpus } = load(data);
const trial = load(observed);
const words = (x) =>
  x
    .toLowerCase()
    .replace(/[’']/g, "")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
function report(label, runs) {
  const ranked = runs
    .filter((x) => x.target)
    .map((x) => x.ids.indexOf(x.target));
  console.log(label, {
    tasks: runs.length,
    targets: ranked.length,
    top1: ranked.filter((x) => x === 0).length,
    recall3: ranked.filter((x) => x >= 0 && x < 3).length,
    ndcg10: Number(
      (
        ranked.reduce(
          (s, r) => s + (r >= 0 && r < 10 ? 1 / Math.log2(2 + r) : 0),
          0,
        ) / ranked.length
      ).toFixed(3),
    ),
    wrongFirstOnTarget: runs.filter(
      (x) => x.target && x.ids.length && x.ids[0] !== x.target,
    ).length,
    falseHitsOnEmpty: runs.filter((x) => !x.target && x.ids.length).length,
    abstain: runs.filter((x) => !x.ids.length).length,
  });
}
const images = corpus.filter(
  (m) => m.kind === "image" && trial[m.id] && signatures[m.id],
);
console.log(
  "Current listed image IDs",
  images.length,
  "of",
  corpus.filter((m) => m.kind === "image").length,
);
for (const split of ["dev", "blind"]) {
  const result = tasks
    .filter((t) => t.split === split)
    .map(({ target, kind, project, q }) => ({
      target,
      kind,
      ids: images
        .filter(
          (m) =>
            m.project === project &&
            kind === m.kind &&
            words(q).every((word) => words(trial[m.id].ocr).includes(word)),
        )
        .map((m) => m.id),
    }));
  report(split + " OCR", result);
  report(
    split + " OCR images",
    result.filter((x) => x.kind === "image"),
  );
}
const spin = images.filter((m) => m.project === "spin");
for (const by of ["both", "colour", "light"]) {
  const times = [];
  const pairs = spin
    .filter((m) => trial[m.id].query)
    .map((m) => {
      const start = performance.now();
      const hits = spin
        .filter((x) => trial[x.id].sha !== trial[m.id].querySha)
        .map((x) => ({
          id: x.id,
          distance: measure(trial[m.id].query, signatures[x.id], by).distance,
        }))
        .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
      times.push(performance.now() - start);
      return { target: m.id, ids: hits.map((x) => x.id) };
    });
  report("Thumbnail → original " + by, pairs);
  times.sort((a, b) => a - b);
  console.log(
    "Local ranking p50 / p95 (ms)",
    ...[0.5, 0.95].map((p) =>
      times[Math.ceil(times.length * p) - 1].toFixed(2),
    ),
  );
}
