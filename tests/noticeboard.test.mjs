import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { boardDownload, boardExamples, boardFragment, boardHtml, boardMarkup, readBoardFile, readBoardFragment } from "../src/lib/noticeboard.mjs";

import { unzip } from "../lib/launch-kit/archive.mjs";
import { noticeboardDeployment } from "../src/lib/noticeboard-deployment.mjs";

test("the noticeboard export carries the same editable text, checkboxes and palette without dependencies", () => {
  const draft = {
    ...boardExamples.market,
    title: 'Night market <script>alert("x")</script>',
    items: 'One\n\nTwo\nThree\nFour\nFive\nSix',
    theme: 'night',
  };
  const css = readFileSync(new URL("../src/styles/noticeboard-app.css", import.meta.url), "utf8");
  const url = boardDownload(draft, css);
  assert.ok(url.startsWith("data:text/html;charset=utf-8,"));
  const file = decodeURIComponent(url.split(",")[1]);
  assert.ok(file.includes(boardMarkup(draft).replace("<h3>", "<h1>").replace("</h3>", "</h1>")));
  assert.match(file, /data-board-theme="night"/);
  assert.match(file, /Night market &lt;script&gt;/);
  assert.equal((file.match(/type="checkbox"/g) ?? []).length, 5);
  assert.doesNotMatch(file, /<script|<img|<link|>Six</i);
});

test("an emoji at the length limit survives export", () => {
  const item = "a".repeat(79) + "🎈";
  const download = boardDownload({ ...boardExamples.market, items: item }, "");
  assert.ok(decodeURIComponent(download.split(",")[1]).includes(item));
});


test("an exported board can reopen with escaped text intact", () => {
  const draft = { ...boardExamples.market, title: 'The <Moon> & "Co."', note: "Dinner’s at six 🎈", items: "Tea & toast\n<a> literal", theme: "field" };
  const html = decodeURIComponent(boardDownload(draft, "").split(",")[1]);
  assert.deepEqual(readBoardFile(html), draft);
  assert.equal(readBoardFile(html.replace("Tea &amp; toast", '<img src="https://example.invalid/pixel">')), null);
  assert.equal(readBoardFile(html.replace('data-board-theme="field"', 'data-board-theme="other"')), null);
  assert.equal(readBoardFile("anything else"), null);
});

test("a share fragment preserves the visible board and rejects noncanonical input", () => {
  const draft = { title: 'The <Moon> & "Co."', note: "Doors at six 🎈", items: "1\n2\n3\n4\n5\n6", theme: "field" };
  const hash = boardFragment(draft);
  assert.match(hash, /^#board-v1=[\w-]+$/);
  assert.deepEqual(readBoardFragment(hash), { ...draft, items: "1\n2\n3\n4\n5" });
  assert.equal(readBoardFragment(hash + "="), null);
  assert.equal(readBoardFragment("#board-v1=" + "a".repeat(8192)), null);
  assert.equal(readBoardFragment("#board-v1=" + btoa('["a","b","c","invented"]')), null);
  assert.equal(readBoardFragment("#board-v1=_w"), null);
});

test("the deployment archive serves the exact offline file and excludes the kit instructions", () => {
  const draft = { ...boardExamples.release, title: "A second release", items: "Check sound\nOpen the room" };
  const files = unzip(noticeboardDeployment(draft, ""));
  const decoder = new TextDecoder();
  assert.equal(decoder.decode(files.get("index.html")), boardHtml(draft, ""));
  assert.deepEqual(readBoardFile(decoder.decode(files.get("index.html"))), draft);
  const config = JSON.parse(decoder.decode(files.get("wrangler.jsonc")));
  assert.deepEqual(config.assets, { directory: "./site" });
  assert.equal(config.name, "<your-worker-name>");
  assert.match(decoder.decode(files.get("prepare.mjs")), /readdirSync\(site/);
});

test("a shared draft survives the same HTML and ZIP round trip for every example", () => {
  for (const draft of Object.values(boardExamples)) {
    const shared = readBoardFragment(boardFragment(draft));
    assert.deepEqual(shared, draft);
    const html = boardHtml(shared, "");
    const files = unzip(noticeboardDeployment(shared, ""));
    assert.equal(new TextDecoder().decode(files.get("index.html")), html);
    assert.deepEqual(readBoardFile(html), draft);
  }
});

test("a share fragment rejects non-text fields before normalizing a board", () => {
  for (const field of [null, 1, {}, ["market"]]) {
    const payload = JSON.stringify(["Example", "", "", field]);
    assert.equal(readBoardFragment("#board-v1=" + Buffer.from(payload).toString("base64url")), null);
  }
});
