import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  analyse,
  bulk,
  checkPlan,
  example,
  parseCSV,
  row,
  version,
  columns,
} from "../public/migration-map/plan.js";
const old = "https://old.example",
  next = "https://new.example";
const plan = (...rows) => ({ version, oldSite: old, newSite: next, rows });
const move = (id, source, target) =>
  row(id, source, target, "move", "Replacement article");
const load = (text) => parseCSV(text, old, next);

test("strict TypeScript output matches the offline distribution", () => {
  execFileSync(process.execPath, ["scripts/migration-map.mjs"], {
    stdio: "inherit",
  });
});

test("quoted commas, multiline evidence, escaped quotes, BOM, Unicode and exact Bulk columns", () => {
  const p = load(
    "\uFEFF" +
      columns.join(",") +
      '\r\n"/old,route","/café,week",move,308,drop,"Renamed ""story""","Old sitemap\r\npage 2",fr\r\n',
  );
  assert.equal(p.rows[0].current.reason, 'Renamed "story"');
  assert.equal(p.rows[0].current.evidence, "Old sitemap\r\npage 2");
  assert.equal(
    bulk(p),
    '"https://old.example/old,route","https://new.example/caf%C3%A9,week",308,FALSE,FALSE,FALSE,FALSE\r\n',
  );
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
  for (const status of ["301", "302", "307", "308"]) {
    p.rows[0].current.status = status;
    assert(bulk(p).includes('",' + status + ",FALSE,FALSE,FALSE,FALSE"));
  }
  assert.equal(p.rows[0].original.status, "308");
});

test("schema changes, malformed CSV and unsafe defaults are refused", () => {
  for (const text of [
    "from,to\n",
    "from,to\n/x,/y,/z",
    '"from,to"\n/x,/y',
    'from,to\n"x"junk,y',
    'from,to\n"unterminated,y',
    "from,to\n" + "a,b\n".repeat(201),
    "from,to\n" + "x".repeat(524288) + ",/a",
    columns.join(",") + "\n/a,/b,move,303,drop,a,b,",
  ])
    assert.throws(() => load(text));
  const p = load("from,to\n/old,\n/other,/new");
  assert.equal(analyse(p).blocked, 2);
  assert.throws(() => bulk(p));
  for (const broken of [
    { ...p, version: 2 },
    { ...p, unknown: true },
    { ...p, rows: [p.rows[0], p.rows[0]] },
    { ...p, rows: [] },
  ])
    assert.throws(() => checkPlan(broken));
  p.rows[0].original.query = "automatic";
  assert.throws(() => bulk(p));
});

test("the plan preserves original values, excludes only with a reason and reports non-redirect outcomes", () => {
  const p = example();
  assert.equal(analyse(p).blocked, 2);
  p.rows[2].current.to = "/about/editorial-policy/";
  p.rows[3].current.action = "exclude";
  p.rows[3].current.reason = "";
  assert.throws(() => bulk(p));
  p.rows[3].current.reason = "Reviewed by Worker operator";
  p.rows.reverse();
  const report = analyse(p);
  assert.equal(report.ready, true);
  assert.deepEqual(report.counts, {
    review: 0,
    keep: 1,
    move: 2,
    404: 0,
    410: 1,
    exclude: 1,
  });
  assert.equal(report.rows[0].id, 5);
  assert.equal(p.rows[2].original.to, "");
  assert.equal(bulk(p).split("\r\n").length, 3);
  assert.doesNotMatch(bulk(p), /winter|\?p=|410/);
  assert.equal(bulk(JSON.parse(JSON.stringify(p))), bulk(p));
});

test("source restrictions apply even when URL would silently normalize user input", () => {
  for (const bad of [
    "/?p=123",
    "/hello?",
    "/x#top",
    "/one%2Ftwo",
    "/foo%252f",
    "/foo%81",
    "/a%zz",
    "/foo%0a",
    "/foo bar",
    "ftp://old.example/file",
    "javascript:alert(1)",
    "https://old.example:443/",
    "https://user:pw@old.example/",
    "//other.example/",
    "/../path",
    "/%2e%2e/path",
    "/\\bad",
    "/a//b",
    "/draft/*",
    "=cmd",
    "",
  ]) {
    assert.throws(() => bulk(plan(move(1, bad, "/new"))), undefined, bad);
  }
  for (const bad of [
    "/",
    "/?q=x",
    "http://new.example/downgrade",
    "https://user@new.example/a",
    "/p?preview=true",
    "/p?access_token=private",
    "/p?%6Eonce=secret",
    "/p?password=secret",
    "/a#\n",
    "",
  ])
    assert.throws(() => bulk(plan(move(1, "/a", bad))), undefined, bad);
  const r = move(1, "/old", "/new?ref=site");
  assert.match(bulk(plan(r)), /new\?ref=site/);
  r.current.query = "preserve";
  assert.match(analyse(plan(r)).rows[0].errors.join(" "), /conflicts/);
  assert.throws(() => bulk(plan(r)));
});

test("self redirects, loops, conflicting keeps, retired destinations and prior chains block export", () => {
  const a = "https://old.example/a",
    b = "https://old.example/b";
  for (const rows of [
    [move(1, "/a", a + "?ref=1")],
    [move(1, a, b), move(2, b, a)],
    [move(1, a, b), move(2, b, "/c")],
    [move(1, a, b), row(2, b, "", "410", "Retired")],
    [move(1, a, b), row(2, a, "", "keep")],
    [move(1, a, "/c"), move(2, "/%61", "/c")],
    [move(1, a, "/c"), move(2, "https://OLD.example/a", "/other")],
  ])
    assert.throws(() => bulk(plan(...rows)));
  assert.equal(analyse(plan(move(1, a, b), row(2, b, "", "keep"))).ready, true);
});

test("explicit HTTP, www, path case and slash variants are distinct and flagged, not silently merged", () => {
  const rows = [
    "/Article",
    "http://www.old.example/article/",
    "/article",
    "/article/",
  ].map((value, i) => move(i + 1, value, "/new"));
  const r = analyse(plan(...rows));
  assert(r.ready);
  for (const line of r.rows)
    assert.match(line.warnings.join(" "), /variants.*Several moves/);
  assert.match(
    bulk(plan(move(1, "https://münchen.example/alt", "/neu"))),
    /xn--mnchen-3ya/,
  );
});
