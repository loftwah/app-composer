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

test("private caption drafts stay editable without accepting URLs or rights from a file", () => {
  const entry = { ...item, draft: "My draft\n#ceramics" };
  assert.deepEqual(
    selection(pack([{ ...entry, approved: true, href: "//other" }])),
    [entry],
  );
  for (const draft of [123, {}, null, "x".repeat(221)])
    assert.throws(() => selection(pack([{ ...entry, draft }])));
  const full = Array.from({ length: 24 }, (_, i) => ({
    id: String(i).padStart(64, "0"),
    draft: "\u0000".repeat(220),
    tags: Array.from({ length: 12 }, (_, j) => String(j).padStart(32, "棚")),
  }));
  assert.ok(Buffer.byteLength(pack(full)) <= 65536);
  assert.deepEqual(selection(pack(full)), full);
});

test("links resolve only ordered public picks and leave all annotations behind", async () => {
  const { picksPath, resolvePicks } = await import("../src/lib/media-selection.ts");
  const a = { title:"One", href:"/one", kind:"image" };
  const b = { title:"Two", href:"/two", kind:"audio" };
  const privateFile = { title:"Hidden", href:"/hidden", category:"Web files" };
  const published = [a,b,privateFile], digests = new Map();
  const refs = await Promise.all([b,a,privateFile].map(async m => ({
    id:await choiceId(m,digests), tags:["secret"], draft:"private",
  })));
  const path = picksPath(refs.slice(0,2));
  assert.match(path,/^\/share\/picks\/[0-9a-f]{16}-[0-9a-f]{16}$/);
  const key = path.split("/").pop();
  assert.deepEqual(await resolvePicks(key,published,digests),[b,a]);
  for (const value of ["",key+"-"+key,"https://example.org",picksPath(refs).split("/").pop()])
    assert.deepEqual(await resolvePicks(value,published,digests),[]);
  assert.deepEqual(await resolvePicks(key,[a],digests),[]);
});

test("a poster pair cannot silently follow a replacement, withdrawal or ambiguous reference", async () => {
  const { picksPath, resolvePicks } = await import("../src/lib/media-selection.ts");
  const films = ["wide", "tall"].map((name) => ({
    title: name, kind: "video", href: "/" + name, thumb: "/" + name + ".jpg",
    file: "/" + name + ".mp4", posterEvidence: {sha256: "a".repeat(64)},
  }));
  const ids = new Map();
  const [wide, tall] = publicChoices(films).slice(2);
  const refs = await Promise.all([tall, wide].map(async m => ({id: await choiceId(m, ids)})));
  const key = picksPath(refs).split("/").pop();
  assert.deepEqual(await resolvePicks(key, films, ids), [tall, wide]);
  assert.notEqual(refs[0].id, await choiceId(films[1], ids));
  const changed = {...films[0], posterEvidence: {sha256:"b".repeat(64)}};
  for (const rows of [[changed, films[1]], [films[1]], [...films, films[0]]])
    assert.deepEqual(await resolvePicks(key, rows, ids), []);
  const local = new Map([[wide.file, "web digest"]]);
  assert.equal(await choiceId(wide, local), await choiceId({...wide, sha256: undefined}, local));
});

test("only the exact preview receives the catalogue original's revision", async () => {
  const { nativeShareArtwork } = await import("../src/lib/share-catalogue-asset.ts");
  const { publishedMedia } = await import("../src/lib/share-library.ts");
  const item = nativeShareArtwork().find(a => !a.hiddenFromGallery);
  const revision = async (url, version) => {
    const original = {...item.original, url, version, sha256: undefined};
    const row = publishedMedia([{...item, original}], []).find(m => m.href === "/share/artwork/" + item.assetId);
    return choiceId(row, new Map());
  };
  assert.notEqual(await revision(item.previewUrl, "A"), await revision(item.previewUrl, "B"));
  assert.equal(await revision("/other", "A"), await revision("/other", "B"));
});
