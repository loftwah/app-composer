import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium, webkit } = await loadPlaywright();
const source = readFileSync(
  new URL("../public/migration-map/wxr.mjs", import.meta.url),
  "utf8",
);
const fixture = process.argv[2] && readFileSync(process.argv[2], "utf8");
const site = "https://example.invalid";
const item = (path, status = "publish", type = "post", password = "") =>
  `<item><link>${site}/${path}</link><wp:status>${status}</wp:status><wp:post_type>${type}</wp:post_type><wp:post_password><![CDATA[${password}]]></wp:post_password></item>`;
const wrap = (items) =>
  `<rss xmlns:wp="http://wordpress.org/export/1.2/"><channel><wp:wxr_version>1.2</wp:wxr_version><wp:base_blog_url>${site}</wp:base_blog_url>${items}</channel></rss>`;
const known = item("news/") + item("?page_id=42", "publish", "page");
const hidden =
  ["draft", "future", "pending", "private"]
    .map((s) => item("hidden", s))
    .join("") +
  item("hidden", "publish", "post", " ") +
  item("hidden", "inherit", "attachment") +
  item("hidden", "publish", "product") +
  '<description><![CDATA[<img src="https://example.invalid/tracker">]]></description>';
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + "_PATH"],
  });
  try {
    const page = await browser.newPage();
    let requests = 0;
    await page.route("**/*", (route) => {
      requests++;
      return route.abort();
    });
    await page.addScriptTag({
      type: "module",
      content: source + "\nglobalThis.readWxr = readWxr",
    });
    await page.waitForFunction(() => typeof globalThis.readWxr === "function");
    const parse = (xml) =>
      page.evaluate((text) => globalThis.readWxr(text), xml);
    assert.deepEqual(await parse(wrap(known + hidden)), [
      site + "/news/",
      site + "/?page_id=42",
    ]);
    const excluded = ["attachment", "product"]
      .map((type) => `<item><wp:post_type>${type}</wp:post_type></item>`)
      .join("");
    assert.deepEqual(
      await parse(wrap(known + excluded)),
      await parse(wrap(known)),
    );
    const invalid = [
      wrap(known + "<item><wp:post_type>post</wp:post_type></item>"),
      wrap(hidden),
      wrap(known).slice(0, -4),
      wrap(item("hidden?token=hidden")),
      wrap(
        item("hidden").replace(
          "<wp:status>",
          "<wp:status>private</wp:status><wp:status>",
        ),
      ),
      wrap(
        item("hidden").replace(/<wp:post_password>.*?<\/wp:post_password>/, ""),
      ),
      wrap(item("hidden").replace(site, "https://elsewhere.invalid")),
      wrap(item("a/../b")),
      wrap(item("a").repeat(201)),
      wrap(known + "é".repeat(1048576)),
      '<!DOCTYPE rss [<!ENTITY x SYSTEM "https://example.invalid/x">]>' +
        wrap(known),
      '<?xml-stylesheet href="https://example.invalid/x"?>' + wrap(known),
    ];
    for (const xml of invalid)
      await assert.rejects(parse(xml), (e) => !e.message.includes("hidden"));
    if (fixture) {
      const links = await parse(fixture);
      assert.equal(new Set(links).size, 7);
      assert.equal(links.length, 7);
      const inventory = JSON.parse(readFileSync(process.argv[3], "utf8"));
      assert.deepEqual(
        links.sort(),
        [...inventory.articles, ...inventory.pages]
          .filter((x) => x.status === "publish")
          .map((x) => x.url)
          .sort(),
      );
    }
    assert.equal(requests, 0);
    console.log(
      engine.name(),
      invalid.length,
      "rejections, no outbound requests, Weekender",
      !!fixture,
    );
  } finally {
    await browser.close();
  }
}
