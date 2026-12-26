import test from "node:test";
import assert from "node:assert/strict";
import {
  choiceId,
  publicChoices,
  pack,
  selection,
} from "../src/lib/media-selection.ts";
const item = { id: "1".repeat(64), tags: ["Café"] };
test("keep local tags, discard foreign URLs and reject damaged lists as a whole", () => {
  assert.deepEqual(
    selection(pack([{ ...item, href: "https://example.org" }])),
    [item],
  );
  for (const bad of [
    [item, item],
    [{ id: "", tags: [] }],
    Array.from({ length: 25 }, (_, i) => ({
      ...item,
      id: String(i).padStart(64, "0"),
    })),
    [null],
    ...[
      ["<a>"],
      ["A", "A"],
      [false],
      ["a".repeat(33)],
      Array.from({ length: 13 }, (_, i) => String(i)),
    ].map((tags) => [{ ...item, tags }]),
  ])
    assert.throws(() => selection(pack(bad)));
  assert.throws(() => selection(" ".repeat(65537) + pack([])));
  assert.throws(() => selection('{"format":"v2","items":[]}'));
});
test("separate posters and films, omit web files, invalidate moved and replaced references", async () => {
  const film = {
    title: "Tide",
    project: "camp",
    kind: "video",
    category: "Films",
    file: "/a",
    href: "/watch",
    thumb: "/p",
  };
  const rows = publicChoices([
    film,
    { ...film, category: "Web files", file: "/other" },
  ]);
  assert.equal(rows.length, 2);
  const digests = new Map([["/a", "old"]]);
  const key = await choiceId(film, digests);
  assert.notEqual(key, await choiceId(rows[1], digests));
  assert.notEqual(key, await choiceId({ ...film, file: "/new" }, digests));
  digests.set("/a", "new");
  assert.notEqual(key, await choiceId(film, digests));
  digests.set("/a", "old");
  assert.equal(key, await choiceId(film, digests));
});
