import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { boardDownload, boardExamples, boardMarkup, readBoardFile } from "../src/lib/noticeboard.mjs";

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
