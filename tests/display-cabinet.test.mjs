import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { cabinet, publicCabinet } from "../src/lib/display-cabinet.ts";
import { manageCabinet } from "../src/lib/display-cabinet-admin.ts";
const origin = "https://example.test";
const user = { id: "curator", role: 50 };
function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(readFileSync("migrations/0071_display_cabinet.sql", "utf8"));
  sql.exec(
    "CREATE TABLE users(id TEXT PRIMARY KEY,role INTEGER,disabled INTEGER);INSERT INTO users VALUES('curator',50,0)",
  );
  const db = {
    prepare(text) {
      return {
        bind(...values) {
          return { first: async () => sql.prepare(text).get(...values) };
        },
      };
    },
  };
  const call = (input, actor = user, headers = {}) =>
    manageCabinet(
      {
        user: actor,
        request: new Request(
          origin +
            "/_emdash/api/plugins/composer-stacks/cabinet" +
            (input ? "Write" : "Read"),
          {
            method: input ? "POST" : "GET",
            headers: { Origin: origin, "X-EmDash-Request": "1", ...headers },
          },
        ),
        input,
      },
      { DB: db, PUBLIC_ORIGIN: origin },
    );
  return { db, sql, call };
}
function sources(t) {
  const film = cabinet.films[0];
  const mode = {
    show: true,
    listed: true,
    title: film.title,
    media: film.media,
    poster: film.poster,
  };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.redirect, "manual");
    if (url.endsWith("share-films.json"))
      return Response.json({
        version: 1,
        films: mode.show ? [{ slug: film.slug, title: mode.title }] : [],
      });
    if (url.endsWith("sitemap.xml"))
      return new Response(
        "<urlset>" +
          (mode.listed
            ? "<loc>https://media.loftwah.com/p/" + film.slug + "</loc>"
            : "") +
          "</urlset>",
      );
    assert.equal(options.method, "HEAD");
    return new Response(null, {
      headers: {
        "Content-Type": "image/webp",
        ETag: '"' + (url.endsWith("/media") ? mode.media : mode.poster) + '"',
      },
    });
  });
  return mode;
}
test("Public release requires current source, listing and both film validators", async (t) => {
  const mode = sources(t);
  const { db } = fixture(t);
  const all = await publicCabinet(db);
  assert.equal(all.items.length, 5);
  for (const key of Object.keys(mode)) {
    const saved = mode[key];
    mode[key] = typeof saved === "string" ? "changed" : false;
    const result = await publicCabinet(db);
    assert.equal(result.items.length, 4, key);
    assert.equal(JSON.stringify(result).includes("Night Signal"), false);
    mode[key] = saved;
  }
  assert.equal(await publicCabinet(undefined), null);
  const prev = structuredClone(cabinet);
  try {
    cabinet.studio = false;
    cabinet.name = "Test prints";
    cabinet.path = "/test-prints";
    cabinet.installation = "test";
    cabinet.initial = [cabinet.initial[0]];
    assert.equal((await publicCabinet(db)).name, "Test prints");
    assert.equal((await publicCabinet(db)).items.length, 1);
    cabinet.artwork = cabinet.artwork.filter(
      (a) => a.id !== cabinet.initial[0].source,
    );
    assert.equal((await publicCabinet(db)).items.length, 0);
  } finally {
    Object.assign(cabinet, prev);
  }
});
test("Only an active administrator can preview, save, publish, edit and hide. A hidden placement leaves the work intact", async (t) => {
  sources(t);
  const { call, db, sql } = fixture(t);
  for (const role of [0, 10, 20, 30, 40])
    await assert.rejects(call(null, { ...user, role }), { code: "FORBIDDEN" });
  const before = await call();
  const w = before.works.find(
    (a) => !before.rows.some((r) => r.source === a.source),
  );
  const source = w.source;
  const placement = {
    source,
    version: w.version,
    caption: "A fictional public caption.",
    action: "art",
    position: 1,
    featured: true,
  };
  const draft = {
    operation: "draft",
    placement,
    source,
    actor: "curator",
    revision: 0,
  };
  for (const headers of [
    { Origin: "https://elsewhere.test" },
    { "X-EmDash-Request": "0" },
    { Authorization: "Bearer fictional" },
  ])
    await assert.rejects(call(draft, user, headers), { code: "FORBIDDEN" });
  for (const input of [
    { ...draft, actor: "someone" },
    { ...draft, placement: { ...placement, href: "https://invalid.test" } },
    { ...draft, operation: "publish" },
    { ...draft, placement: { ...placement, version: "another" } },
  ])
    await assert.rejects(call(input), { code: "STALE" });
  await call(draft);
  await assert.rejects(call(draft), { code: "STALE" });
  assert.equal(
    JSON.stringify(await publicCabinet(db)).includes(placement.caption),
    false,
  );
  const publish = { ...draft, revision: 1, operation: "publish" };
  await assert.rejects(
    call({
      ...publish,
      placement: { ...placement, caption: "A different caption" },
    }),
    { code: "STALE" },
  );
  await call(publish);
  assert.equal((await publicCabinet(db)).items.length, 6);
  await call({ source, operation: "hide", actor: "curator", revision: 2 });
  assert.equal((await publicCabinet(db)).items.length, 5);
  assert.ok((await call()).works.some((a) => a.source === source));
  sql.exec("UPDATE users SET disabled=1");
  await assert.rejects(call({ ...draft, revision: 3 }), { code: "FORBIDDEN" });
});
