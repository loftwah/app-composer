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

import {
  parseInventory,
  comparePlans,
  assignOrigin,
  exactKeeps,
  inventoryVersion,
  assessEvidence,
  evidenceTemplate,
} from "../public/migration-map/plan.js";
const inventory = (text) => parseInventory("url,locale,kind\n" + text);
const withInventory = (base, rows) => ({
  ...base,
  version: inventoryVersion,
  destinations: inventory(rows),
});
const french = () => {
  const p = withInventory(
    plan(move(1, "/a", "/fr/guide"), row(2, "/b", "", "410", "Removed")),
    "https://new.example/fr/guide,fr,page",
  );
  p.rows[0].current.locale = "fr";
  return p;
};

test("Supplied destinations gate moves, locale, unavailable content and exact keeps", () => {
  const p = french();
  assert.equal(analyse(p).ready, true);
  for (const change of [
    { locale: "en" },
    { locale: "" },
    { kind: "error" },
    { kind: "redirect" },
    { kind: "protected" },
    { url: "https://new.example/fr/Guide/" },
    { url: "https://other.example/fr/guide" },
  ]) {
    const candidate = structuredClone(p);
    Object.assign(candidate.destinations[0], change);
    assert.throws(() => bulk(candidate));
    assert.equal(analyse(candidate).destinations.issues, 1);
  }
  p.destinations.push({
    url: "https://old.example/a",
    kind: "page",
    locale: "fr",
  });
  assert.match(analyse(p).rows[0].errors.join(" "), /collision/);
  assert.throws(() => bulk(p));
  for (const invalid of [
    "url,locale,kind",
    "x,y,z",
    "https://new.example/a,,bogus",
    "https://new.example/a,,page\nhttps://new.example/%61,,asset",
    "https://new.example/a?preview=1,,page",
    "/relative,en,page",
    "https://user:pw@new.example/a,,page",
    "https://new.example/x,=cmd,page",
  ]) {
    assert.throws(() => inventory(invalid));
  }
  assert.throws(() => checkPlan({ ...p, version }));
  assert.throws(() => checkPlan({ ...p, version: "maestro.migration-map/3" }));
  assert.throws(() => checkPlan({ ...p, destinations: [] }));
  assert.deepEqual(
    inventory('"https://new.example/a,b",fr-CA,asset')[0].locale,
    "fr-CA",
  );
});

test("A local WXR origin can be explicitly reassigned without losing original links or inferring moves", () => {
  const local = "http://localhost:51234";
  const p = {
    ...plan(
      row(1, local + "/a/"),
      row(2, local + "/a/?p=1"),
      row(3, local + "/b/"),
    ),
    oldSite: local,
  };
  const reassigned = assignOrigin(p, "https://weekender.example");
  assert.equal(reassigned.rows[0].original.from, local + "/a/");
  assert.equal(reassigned.rows[0].current.from, "https://weekender.example/a/");
  assert.equal(p.rows[0].current.from, local + "/a/");
  assert.deepEqual(
    exactKeeps(withInventory(reassigned, "https://weekender.example/a/,,page")),
    [1],
  );
  for (const bad of [
    "https://weekender.example/subpath",
    "http://weekender.example",
    "https://localhost:51234",
  ])
    assert.throws(() => assignOrigin(p, bad));
  p.rows[1] = row(2, "https://other.example/t");
  assert.throws(() => assignOrigin(p, next));
});

test("Prior decisions join by full address, never by row index, ambiguous source or new origin", () => {
  const earlier = plan(
    move(1, "/x", "/new"),
    move(2, "/y", "/next"),
    row(3, "/gone"),
  );
  const current = plan(move(3, "/y", "/next"), row(2, "/x"), row(1, "/unseen"));
  const diff = comparePlans(current, earlier);
  assert.deepEqual(
    diff.rows.map((x) => x.state),
    ["same", "changed", "new"],
  );
  assert.equal(diff.rows[1].prior.decision.to, "https://new.example/new");
  assert.equal(diff.removed[0].source, "https://old.example/gone");
  assert.equal(
    comparePlans({ ...current, oldSite: next }, earlier).rows[1].prior,
    null,
  );
  earlier.rows.push(row(4, "/x"));
  assert.equal(comparePlans(current, earlier).rows[1].state, "ambiguous");
});

test("Receipt checks content, locale, canonical, retired responses, hop count, digest and identity", () => {
  const p = french();
  const input = evidenceTemplate(p, "a".repeat(64));
  Object.assign(input, {
    account: "demo",
    environment: "preview",
    release: "rev-42",
    checkedAt: "2026-01-01T00:00:00Z",
  });
  const [a, b] = input.routes;
  Object.assign(a, {
    canonical: a.hops[1].url,
    content: "equivalent",
    locale: "fr",
  });
  a.hops[0].status = 301;
  a.hops[1].status = 200;
  b.hops[0].status = 410;
  b.content = "absent";
  const evaluate = (receipt, hash = input.planSHA256) =>
    assessEvidence(p, hash, receipt);
  assert.deepEqual(
    evaluate(input).results.map((x) => x.errors),
    [[], []],
  );
  assert.throws(() => evaluate(input, "b".repeat(64)));
  assert.throws(() => evaluate({ ...input, routes: [a, a] }));
  assert.throws(() =>
    evaluate({ ...input, routes: [{ ...a, source: "https://else.example" }] }),
  );
  for (const invalid of [
    { locale: "en" },
    { canonical: "" },
    { content: "error" },
    { content: "unrelated" },
    { hops: [a.hops[0], ...a.hops] },
    { hops: [{ ...a.hops[0], status: 302 }, a.hops[1]] },
  ]) {
    const result = evaluate({ ...input, routes: [{ ...a, ...invalid }] });
    assert.ok(result.results[0].errors.length);
    assert.deepEqual(result.missing, [2]);
  }
  b.hops[0].status = 200;
  assert.ok(evaluate(input).results[1].errors.length);
});

test("Destination language and protected source conflicts stay visible independently", () => {
  const p = french();
  p.rows[0].current.locale = "";
  p.destinations[0].locale = "en";
  const receipt = evidenceTemplate(p, "c".repeat(64));
  Object.assign(receipt, {
    account: "demo",
    environment: "demo",
    release: "r1",
    checkedAt: "2026-01-01T00:00:00Z",
  });
  const [entry] = receipt.routes;
  receipt.routes = [entry];
  Object.assign(entry, {
    canonical: entry.hops[1].url,
    locale: "fr",
    content: "equivalent",
  });
  entry.hops[0].status = 301;
  entry.hops[1].status = 200;
  const outcome = assessEvidence(p, receipt.planSHA256, receipt).results[0];
  assert.deepEqual(outcome.errors, ["Language differs."]);
  for (const field of ["source", "hops", "locale", "canonical", "content"])
    assert.deepEqual(outcome[field], entry[field]);
  p.destinations.push({
    url: "https://old.example/a",
    kind: "protected",
    locale: "",
  });
  const { rows, destinations } = analyse(p);
  assert.equal(rows[0].collision, true);
  assert.equal(destinations.matched, 0);
  assert.equal(destinations.issues, 1);
  assert.throws(() => bulk(p));
});

import { verifyExport } from "../scripts/check-migration-export.mjs";
import { createHash } from "node:crypto";
test("A second Bulk reader rejects altered columns even with a recomputed file hash", () => {
  const p = plan(move(1, "/a,b", "/c,d"), row(2, "/e", "", "410", "Gone"));
  const hash = (text) => createHash("sha256").update(text).digest("hex");
  const text = JSON.stringify(p),
    csv = bulk(p);
  const report = (candidate) =>
    JSON.stringify({
      plan: p,
      format: "maestro.bulk-review/1",
      review: analyse(p),
      execution: { format: "cloudflare-bulk-exact/1", onlyMoveIds: [1] },
      planSHA256: hash(text),
      csvSHA256: hash(candidate),
    });
  assert.equal(verifyExport(text, report(csv), csv).moves, 1);
  for (const changed of [
    csv.replace("301", "302"),
    csv.replace("FALSE", "TRUE"),
    csv.replace("/a,b", "/a"),
    csv.replace("/c,d", "/d"),
    csv + csv,
    csv.trim(),
  ])
    assert.throws(() => verifyExport(text, report(changed), changed));
  assert.throws(() => verifyExport(text + " ", report(csv), csv));
});

test("Routing evidence never carries preview or credential parameters into the checked report", () => {
  const p = french(),
    snapshot = evidenceTemplate(p, "a".repeat(64));
  Object.assign(snapshot, {
    account: "lab",
    environment: "demo",
    release: "one",
    checkedAt: "2026-01-01T00:00:00Z",
  });
  const route = snapshot.routes[0];
  snapshot.routes = [route];
  route.content = "equivalent";
  route.locale = "fr";
  route.hops[0].status = 301;
  route.hops[1].status = 200;
  route.canonical = route.hops[1].url + "?preview=1";
  assert.throws(() => assessEvidence(p, snapshot.planSHA256, snapshot));
  route.canonical = route.hops[1].url;
  route.hops[1].url += "#access_token=private";
  assert.throws(() => assessEvidence(p, snapshot.planSHA256, snapshot));
});

import {
  staticRules,
  parseStaticRules,
  staticExample,
  sourceOffExample,
  tutorialReceipt,
} from "../public/migration-map/plan.js";
test("a static plan preserves path-only moves and reproduces the independent Weekender receipt", () => {
  const p = staticExample(),
    rules = staticRules(p);
  assert.equal(
    rules,
    "/weekender-demo/guide/ https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/weekend-guide/?via=archive 301\n/weekender-demo/policy/ https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/about/editorial-policy/?via=archive 308\n",
  );
  assert.throws(() => bulk(p));
  assert.throws(() => staticRules(example()));
  assert.throws(() => checkPlan({ ...p, mode: "bulk" }));
  const hash = (s) => createHash("sha256").update(s).digest("hex");
  const text = JSON.stringify(p);
  assert.equal(hash(text), tutorialReceipt.planSHA256);
  const checks = assessEvidence(p, hash(text), tutorialReceipt);
  assert.deepEqual(
    checks.results.map((r) => r.errors),
    [[], []],
  );
  const report = (rules) =>
    JSON.stringify({
      plan: p,
      format: "maestro.static-review/1",
      review: analyse(p),
      execution: { format: "workers-static-exact/1", onlyMoveIds: [1, 2] },
      planSHA256: hash(text),
      rulesSHA256: hash(rules),
      suppliedChecks: checks,
    });
  assert.equal(verifyExport(text, report(rules), rules).moves, 2);
  for (const changed of [
    rules.replace("301", "302"),
    rules.replace("https:", "http:"),
    rules.replace(p.newSite, ""),
    rules.replace("archive", "leak"),
    rules.trim(),
    rules + rules,
    rules.replace("/guide/", "/guide/*"),
  ])
    assert.throws(() => verifyExport(text, report(changed), changed));
  const keeps = analyse(sourceOffExample());
  assert.equal(keeps.counts.keep, 7);
  assert.equal(keeps.blocked, 0);
});
test("Workers rejects unsafe or ambiguous forwarding and distinguishes status defaults from Bulk", () => {
  for (const patch of [
    { to: "/new/" },
    { to: "/new/?" },
    { to: "/new/?preview=demo" },
    { to: "/new/?via=archive#anything" },
    { from: "/?p=123" },
    { from: "/old/:id" },
    { from: "/old/*" },
    { from: "/a%20b" },
    { from: "https://www.example.com/old/" },
    { from: "http://app-composer-migration-map.loftwah.workers.dev/guide/" },
    { query: "preserve" },
    { from: "/" + "a".repeat(990) },
  ]) {
    const p = staticExample();
    delete p.destinations;
    Object.assign(p.rows[0].current, patch);
    assert.throws(() => staticRules(p), undefined, JSON.stringify(patch));
  }
  for (const status of ["301", "302", "303", "307", "308"]) {
    const p = staticExample();
    p.rows[0].current.status = status;
    assert.equal(parseStaticRules(staticRules(p))[0].status, status);
  }
  assert.equal(
    parseStaticRules("/old https://site.example/new?via=archive")[0].status,
    "302",
  );
  assert.throws(() =>
    parseStaticRules(
      "/old https://site.example/new?via=archive 301\n/old https://site.example/other?via=archive 302\n",
    ),
  );
  for (const invalid of [
    "/old /new?via=archive",
    "/old http://site.example/new?via=archive",
    "/a https://site.example/new?via=archive\n/b https://other.example/new?via=archive",
  ])
    assert.throws(() => parseStaticRules(invalid));
  const limit = "/a https://site.example/new?via=archive 301";
  const sized = (n) => limit.replace("/a", "/a" + "b".repeat(n - limit.length));
  assert.equal(parseStaticRules(sized(1000)).length, 1);
  assert.throws(() => parseStaticRules(sized(1001)));
  const list = (n) =>
    Array.from(
      { length: n },
      (_, i) => "/a" + i + " https://site.example/new?via=archive 301",
    ).join("\n");
  assert.equal(parseStaticRules(list(2000)).length, 2000);
  assert.throws(() => parseStaticRules(list(2001)));
});
