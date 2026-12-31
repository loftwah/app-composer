import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sample from "./sample.json" with { type: "json" };
import pair from "./pair.json" with { type: "json" };
import layout from "./observed/layout.json" with { type: "json" };

function owned(link) {
  const { hostname, pathname, protocol } = new URL(link);
  return (
    protocol === "https:" &&
    (["composer.loftwah.com", "maestro.loftwah.com"].includes(hostname) ||
      (hostname === "github.com" &&
        /^\/loftwah\/app-composer(?:\/|$)/.test(pathname)))
  );
}
assert(!owned("https://maestro.loftwah.com.example.org/"));
assert(!owned("https://github.com/loftwah/app-composer-other"));
assert.equal(sample.length, 5);
assert.equal(layout.length, 15);
assert.equal(new Set(layout.map((r) => r.commit)).size, 1);
assert.equal(pair.runs.length, 2);
const labels = sample.map((r) => r.q);
for (const [i, run] of pair.runs.entries()) {
  const { questions } = pair.requests[i];
  const expected = i === 0 ? labels : labels.toReversed();
  assert.deepEqual(Object.keys(run.answers), [
    "developer",
    "creator",
    "recall",
    "speech",
  ]);
  for (const [id, answer] of Object.entries(run.answers)) {
    const options = questions[id].criteria;
    assert.deepEqual(Object.values(options), expected);
    assert(Object.hasOwn(options, answer.choice));
    console.log(run.order, id, options[answer.choice]);
  }
}
for (const { q, urls } of sample) {
  assert.equal(new Set(urls).size, 5);
  const cases = layout
    .filter((r) => r.label === q)
    .sort((a, b) => a.width - b.width);
  assert.deepEqual(
    cases.map((r) => r.width),
    [320, 390, 1440],
  );
  for (const row of cases) {
    assert.match(row.file, /^(Chromium|WebKit)\d+-\d\.png$/);
    const image = readFileSync(
      new URL("./observed/" + row.file, import.meta.url),
    );
    assert.equal(image.readUInt32BE(16), row.width);
    assert.equal(image.readUInt32BE(20), 94);
  }
  console.log(
    q,
    urls.filter(owned).length,
    "of five direct",
    cases.map((r) => r.gapPx),
  );
}
assert(layout.some((r) => r.gapPx < 0 && !r.pageOverflow));
