import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  artworks,
  check,
  defaults,
  initial,
  limit,
  marks,
  preview,
  reopen,
  rights,
  source,
} from "../src/lib/identity-kit.mjs";
import catalogue from "../src/lib/maestro-brand-share.json" with { type: "json" };
const read = (path) =>
  readFileSync(new URL("../public" + path, import.meta.url));

test("every mark, sleeve and paper combination reopens with its own verified source and credit", async () => {
  const results = new Set();
  for (const [mark, asset] of Object.entries(marks)) {
    if (asset.original) {
      const item = catalogue.find((row) =>
        asset.original.endsWith("/" + row.id),
      );
      assert.equal(item.reuse, "unconfirmed");
      assert.equal(new URL(item.thumbnailUrl).pathname, asset.path);
      assert(rights.includes(item.credit));
    }
    for (const art of Object.keys(artworks)) {
      for (const theme of ["dark", "light"]) {
        const draft = {
          ...defaults,
          mark,
          art,
          theme,
          name: "Šøul & 刻",
          title: '<script> ♫ "𝄞"',
          credit: "O’Neil",
        };
        const file = await source(draft, read);
        assert(Buffer.byteLength(file) < limit);
        assert(file.includes(asset.hash));
        assert(file.includes(rights));
        assert(file.includes('id="sleeve-lettering"'));
        assert(!file.includes("<script>"));
        assert(!file.includes('href="/'));
        assert.equal(file.includes("data:image/webp;base64"), !!asset.original);
        assert.deepEqual(await reopen(file, read), draft);
        results.add(file);
      }
    }
  }
  assert.equal(results.size, 48);
});

test("unknown settings cannot choose a path, insert code, or strip credit", async () => {
  assert.deepEqual(
    initial(new URLSearchParams("mark=constructor&name=mine")),
    defaults,
  );
  const inherited = { ...defaults, unexpected: "extra" };
  delete inherited.mark;
  Object.setPrototypeOf(inherited, { mark: "cue" });
  assert.throws(() => check(inherited));
  for (const patch of [
    { mark: "__proto__" },
    { mark: "../../outside" },
    { mark: ["cue"] },
    { art: "img" },
    { name: "a".repeat(19) },
    { title: "\u202e" },
    { credit: "\ud800" },
    { raw: "javascript:" },
  ])
    assert.throws(() => check({ ...defaults, ...patch }));
  assert(
    !preview({ ...defaults, name: "</text><img>" }, '"><img>').includes("<img"),
  );
  const svg = await source(defaults, read);
  for (const unsafe of [
    svg + svg,
    svg.replace(rights, ""),
    svg.replace("<title>", '<script href="/x"/>'),
    svg.replace("Cue", "Elsewhere"),
    "<svg/>",
    "!".repeat(limit + 1),
  ])
    await assert.rejects(reopen(unsafe, read));
  await assert.rejects(
    source(defaults, () => new Uint8Array(3)),
    /changed/,
  );
  await assert.rejects(
    reopen(svg, () => new Uint8Array(3)),
    /changed/,
  );
});
