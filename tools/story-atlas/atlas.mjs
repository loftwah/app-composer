import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import assert from "node:assert/strict";

export function atlas(project, workspace) {
  assert(
    workspace &&
      project.workspace === workspace &&
      project.access === "private",
  );
  const ids = new Set();
  for (const e of project.events) {
    assert(!ids.has(e.id) && typeof e.id === "string" && e.id.length > 0);
    ids.add(e.id);
    assert(e.people.length && e.sources.length);
    if (e.point)
      assert(
        e.point.length === 2 &&
          e.point.every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
      );
    for (const source of e.sources) {
      assert(
        source.workspace === workspace &&
          source.access === "private" &&
          source.label &&
          source.note,
      );
      if (source.file)
        assert(/^[\w.-]+\.(jpg|jpeg|txt|md|json|png)$/i.test(source.file));
    }
    if (e.draft) assert(/^[\w-]+\.(html|txt|md)$/.test(e.draft));
  }
  const layout = readFileSync(new URL("atlas.html", import.meta.url), "utf8");
  const version = createHash("sha256")
    .update(JSON.stringify(project))
    .digest("hex");
  const page = layout.replace(
    /(<script id="archive" type="application\/json">)\s*null/,
    (_, tag) =>
      tag + JSON.stringify({ ...project, version }).replaceAll("<", "\\u003c"),
  );
  assert(page !== layout);
  return page;
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  const [workspace, input, output] = process.argv.slice(2);
  writeFileSync(output, atlas(JSON.parse(readFileSync(input)), workspace), {
    flag: "wx",
    mode: 0o600,
  });
}
