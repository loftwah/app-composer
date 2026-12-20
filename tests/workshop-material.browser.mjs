import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { crossword, fuses } from "../src/lib/computer-club.ts";
import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const { chromium, webkit } = await loadPlaywright();
const base = process.argv[2] || "http://127.0.0.1:4321";
const widths =
  process.argv.length > 3 ? process.argv.slice(3) : [320, 390, 1440];
const dir = process.env.CAPTURE;
if (dir) fs.mkdirSync(dir, { recursive: true });
for (const width of widths.map(Number)) {
  const browser = await (width === 390 ? webkit : chromium).launch();
  await Promise.all(
    [
      "/share/experiences/computer-club",
      "/share/face-off",
      "/share/tech-lore",
      "/play/guess-year",
      "/play/album",
      "/play/arcade-wars",
      "/play/million-question",
      "/play/five-minute-startup",
    ].map(async (path) => {
      const p = await browser.newPage({
        viewport: { width, height: 840 },
        reducedMotion: "reduce",
        extraHTTPHeaders: { "X-Composer-Verification": "1" },
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
      p.setDefaultTimeout(8000);
      const shot = (id) =>
        dir &&
        p.screenshot({
          path:
            dir +
            "/" +
            path.split("/").at(-1) +
            "-" +
            width +
            "-" +
            id +
            ".jpg",
          quality: 80,
        });
      try {
        await p.addInitScript(() => {
          Object.defineProperty(navigator, "clipboard", {
            value: {
              async writeText() {
                throw Error("Refused");
              },
            },
          });
          Object.defineProperty(window, "localStorage", {
            get() {
              throw Error("Disabled");
            },
          });
        });
        await p.goto(base + path, {
          waitUntil: "domcontentloaded",
          timeout: 22000,
        });
        const button = p.locator("[data-workshop-solid]");
        await button.waitFor({ timeout: 17000 });
        const click = (s) => p.locator(s).first().click();
        const data = [];
        const download = async (selector) => {
          const [d] = await Promise.all([
            p.waitForEvent("download"),
            click(selector),
          ]);
          const f = fs.readFileSync(await d.path());
          if (selector === "#export") assert.ok(JSON.parse(f));
          else assert.equal(f.toString("ascii", 1, 4), "PNG");
          data.push([f.length, createHash("sha256").update(f).digest("hex")]);
        };
        const wide = () =>
          p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        const sample = () =>
          button.evaluate(async (el) => {
            const times = [];
            let start = performance.now();
            for (let i = 0; i < 18; i++) {
              scrollTo(0, i * 6);
              const now = await new Promise(requestAnimationFrame);
              if (i > 1) times.push(now - start);
              start = now;
            }
            scrollTo(0, 0);
            return [
              getComputedStyle(el.parentElement).backdropFilter || "none",
              Math.round(times.sort((a, b) => a - b)[8]),
              Math.round(times.at(-1)),
            ];
          });
        const system = await sample();
        const toggle = async () => {
          await button.scrollIntoViewIfNeeded();
          const a = await button.boundingBox();
          await shot("system");
          await button.press("Space");
          assert.equal(await button.getAttribute("aria-pressed"), "true");
          assert.deepEqual(await button.boundingBox(), a);
          assert.match(
            await button.evaluate(
              (el) => getComputedStyle(el.parentElement).backgroundColor,
            ),
            /^rgb\(/,
          );
          await shot("solid");
        };
        await toggle();
        const solid = await sample();
        assert.equal(solid[0], "none");
        if (path === "/share/tech-lore") {
          const q = p.locator("#words");
          await q.fill("");
          assert.equal(await p.isDisabled("#download"), true);
          await click("#reset-question");
          await q.fill(
            "Which photo would you print if the internet switched off tomorrow?",
          );
          await click("#copy-question");
          await p.waitForSelector('#image-status:text("selected")');
          await download("#download");
        } else if (path === "/share/face-off") {
          await click("#copy");
          await p.waitForSelector("input[readonly]:visible");
          await click("#zoom");
          await click("#swap");
          await shot("expanded");
          await click("#select");
          await click("#undo");
          for (let i = 0; i < 8 && !(await p.isVisible("#export")); i++)
            await click("#tie");
          await download("#export");
        } else if (path.endsWith("computer-club")) {
          const turns = Number(
            (await p.innerText("[data-progress]")).split(" ").pop(),
          );
          for (let i = 0; i < turns; i++) {
            await click("[data-options] button");
            await click("[data-next]");
          }
          await click("[data-share-score]");
          await p.waitForSelector("[data-trivia-fallback]:visible");
          await click("[data-next]");
          const grid = p.locator("[data-crossword] input");
          const fill = async (s) => {
            for (let i = 0; i < s.length; i++) await grid.nth(i).fill(s[i]);
            await click('[data-crossword] button[type="submit"]');
          };
          await fill("X".repeat(await grid.count()));
          assert.ok(!(await p.isVisible("[data-share-grid]")));
          await fill(crossword.join("").replaceAll(".", ""));
          await click("[data-share-grid]");
          await p.waitForSelector("[data-grid-fallback]:visible");
          for (const c of new Set(fuses[0].answer))
            await p
              .locator("[data-letters]")
              .getByText(c, { exact: true })
              .click();
          await click("[data-share-fuses]");
          await p.waitForSelector("[data-fuse-fallback]:visible");
          await click("[data-next-word]");
        }
        await shot("result");
        await button.press("Space");
        if (data.length) {
          await download(path === "/share/face-off" ? "#export" : "#download");
          assert.deepEqual(data[0], data[1]);
        }
        assert.equal(await wide(), 0);
        assert.deepEqual(errors, []);
        if (width !== 390) {
          await p.emulateMedia({ forcedColors: "active" });
          assert.equal((await sample())[0], "none");
        }
        console.log(
          JSON.stringify({ width, path, data, system, solid, errors }),
        );
      } catch (e) {
        console.log("FAIL", path, width, e.message.slice(0, 210), errors);
        await shot("failed");
        process.exitCode = 1;
      } finally {
        await p.close();
      }
    }),
  );
  await browser.close();
}
