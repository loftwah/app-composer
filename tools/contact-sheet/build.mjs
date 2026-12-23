import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const [script, image, output] = process.argv.slice(2);
const story = JSON.parse(readFileSync(script));
const bytes = readFileSync(image);
assert.equal(story.use, "local-only");
assert.equal(bytes.readUInt16BE(), 0xffd8, "Select a JPEG");
assert.equal(story.sha256, createHash("sha256").update(bytes).digest("hex"));
const text = (s) => typeof s === "string" && s.trim().length > 0;
assert(
  [story.title, story.date, story.intro, story.description, story.notes].every(
    text,
  ),
);
assert.equal(story.assignments.length, 2);
for (const a of story.assignments) {
  assert([a.label, a.task, a.ending].every(text));
  assert(a.marks.length >= 2);
  for (const { point, label } of a.marks) {
    assert(
      text(label) &&
        point.length === 2 &&
        point.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
    );
  }
  assert(
    a.width.length === 2 &&
      a.width[0] > 0 &&
      a.width[0] <= a.width[1] &&
      a.width[1] <= 1,
  );
}
const template = readFileSync(new URL("print.html", import.meta.url), "utf8");
const key = createHash("sha256")
  .update(template)
  .update(JSON.stringify(story))
  .digest("hex");
const payload = JSON.stringify({
  story,
  key,
  photo: bytes.toString("base64"),
}).replaceAll("<", "\\u003c");
writeFileSync(
  output,
  template.replace(
    /(<script type="application\/json" id="data">)\s*null\s*<\/script>/,
    (_, tag) => tag + payload + "</script>",
  ),
  { flag: "wx", mode: 0o600 },
);
console.log(key);
