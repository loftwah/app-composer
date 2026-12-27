import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { experiences } from "../src/lib/share-experiences.ts";
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] || "http://127.0.0.1:4321";
const width = Number(process.argv[3] || 390);
const b = await (width === 390 ? webkit : chromium).launch();
const dir = process.env.CAPTURE && process.env.CAPTURE + "/" + width;
if (dir) fs.mkdirSync(dir, { recursive: true });
const list =
  process.argv.length > 4 ? process.argv.slice(4) : Object.keys(experiences);
let failed = 0;
try {
  const work = async () => {
    for (;;) {
      const game = list.shift();
      if (!game) return;
      const p = await b.newPage({
        viewport: { width, height: 844 },
        hasTouch: width < 500,
        reducedMotion: "reduce",
        extraHTTPHeaders: { "X-Composer-Verification": "1" },
      });
      p.setDefaultTimeout(6000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
      p.on("dialog", (d) => d.accept());
      await p.addInitScript(() =>
        Object.defineProperty(navigator, "clipboard", {
          value: {
            async writeText() {
              throw Error("Refused");
            },
            async write() {
              throw Error("Refused");
            },
          },
        }),
      );
      try {
        const url = origin + "/share/experiences/" + game;
        await p.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
        const loc = (s) => p.locator(s + ":visible").first(),
          click = (s) => loc(s).click();

        const shot = (n) =>
          dir &&
          p.screenshot({
            path: dir + "/" + game + "-" + n + ".jpg",
            quality: 76,
          });
        await p.waitForFunction(
          () =>
            document.querySelector("[data-share-material-choice]")?.hidden ===
            false,
          null,
          { timeout: 18000 },
        );
        const dims = () =>
          p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        const before = await dims();
        const loop = async (n, s) => {
          for (let i = 0; i < n; i++) await click(s);
        };
        switch (game) {
          case "pick-a-door":
            await click("[data-door]");
            await click("[data-ending]:enabled");
            await click("[data-restart]");
            await click("[data-door]");
            await click("[data-ending]:enabled");
            break;
          case "top-nine":
            await click("[data-nine-paste-shortcut]");
            await loc("[data-list-text]").fill(
              Array.from({ length: 9 }, (_, i) => "Track " + (i + 1)).join(
                "\n",
              ),
            );
            await click("[data-list-fill]");
            await p.waitForSelector("[data-download]:enabled", {
              timeout: 9000,
            });
            break;
          case "tech-bingo":
            await click("[data-tile]");
            await click("[data-tile]");
            for (let i = 0; i < 5; i++) await click('[data-tile="' + i + '"]');
            break;
          case "this-or-that":
            await click("[data-choice]");
            await click("[data-tot-undo]");
            await loop(5, "[data-choice]");
            break;
          case "twenty-one-questions":
            await click("[data-tq-finish]");
            await click("[data-tq-resume]");
            await loc("[data-tq-answer]").fill("Under the paper moon");
            await click("[data-tq-finish]");
            break;
          case "language-type":
          case "developer-type":
            await click("[data-persona-choice]");
            await click("[data-persona-back]");
            await loop(8, "[data-persona-choice]");
            break;
          case "tier-list":
            await click('[data-tier-starter="general"]');
            break;
          case "one-must-go":
            await click("[data-omg-choice]");
            await click("[data-omg-next]");
            await click("[data-omg-choice]");
            break;
          case "wrong-answers":
            await loc("[data-wa-answer]").fill("A shoebox");
            await click("[data-wa-clear]");
            await loc("[data-wa-answer]").fill("A shoebox for commas");
            break;
          case "hot-take-factory":
            await loc("[data-ht-answer]").fill("Edit this");
            await click("[data-ht-clear]");
            await loc("[data-ht-answer]").fill("Try one less meeting.");
            break;
          case "red-flag-court":
            await click("[data-rfc-verdict]");
            await click("[data-rfc-verdict=green]");
            break;
          case "tech-tournament":
            await click("[data-tt-pick]:enabled");
            await click("[data-tt-undo]");
            await loop(7, "[data-tt-pick]:enabled");
            break;
          case "cursed-choices":
            await click("[data-cc-choice]");
            await click("[data-cc-clear]");
            await click("[data-cc-choice]");
            break;
        }
        const material = p.locator("[data-share-material-choice]");
        await material.waitFor();
        const downloadCard = async (mode) => {
          let trigger = "[data-download]";
          if (game.endsWith("-type")) {
            if (!(await loc("[data-persona-save]").count()))
              await click("[data-reveal-download]");
            trigger = "[data-persona-save]";
          }
          if (game === "twenty-one-questions") {
            if (!(await loc("[data-tq-downloads] a").count()))
              await click("[data-download]");
            trigger = "[data-tq-downloads] a";
          }
          await loc(trigger).scrollIntoViewIfNeeded();
          const [d] = await Promise.all([
            p.waitForEvent("download", { timeout: 11000 }),
            click(trigger),
          ]);
          const file = fs.readFileSync(await d.path());
          assert.equal(file.toString("ascii", 1, 4), "PNG");
          if (dir)
            fs.writeFileSync(dir + "/" + game + "-" + mode + ".png", file);
          return [
            file.readUInt32BE(16),
            file.readUInt32BE(20),
            file.length,
            createHash("sha256").update(file).digest("hex"),
          ];
        };
        const first = await downloadCard("system");
        assert.deepEqual(first.slice(0, 2), [1080, 1350]);
        const sample = () =>
          material.evaluate(async (el) => {
            const times = [];
            let start = performance.now();
            for (let i = 0; i < 18; i++) {
              scrollBy(0, i % 2 ? 5 : -5);
              const now = await new Promise(requestAnimationFrame);
              if (i > 1) times.push(now - start);
              start = now;
            }
            return [
              getComputedStyle(el.parentElement).backdropFilter || "none",
              Math.round(times.sort((a, b) => a - b)[8]),
              Math.round(times.at(-1)),
            ];
          });
        const system = await sample();
        await material.scrollIntoViewIfNeeded();
        const base = await material.boundingBox();
        await shot("system");
        await material.focus();
        await material.press("Space");
        assert.equal(await material.getAttribute("aria-pressed"), "true");
        const alt = await material.boundingBox();
        await shot("solid");
        const solid = await sample();
        assert.equal(solid[0], "none");
        const other = await downloadCard("solid");
        assert.deepEqual(first, other);
        const [action, manual] = game.endsWith("-type")
          ? ["persona-caption-copy", "persona-caption-manual"]
          : game === "twenty-one-questions"
            ? ["tq-copy-answers", "tq-copy-answers-manual"]
            : ["pick-a-door", "tech-bingo"].includes(game)
              ? ["copy", "manual-copy"]
              : ["copy-alt", "manual-alt"];
        await click("[data-" + action + "]");
        const fallback = loc("[data-" + manual + "]");
        await fallback.waitFor();
        assert.ok((await fallback.inputValue()).length > 0);
        const after = await dims();
        assert.deepEqual([before, after, errors], [0, 0, []]);
        assert.equal(Math.round(alt.y - base.y), 0);
        if (width !== 390) {
          await p.emulateMedia({ forcedColors: "active" });
          await material.press("Space");
          assert.equal((await sample())[0], "none");
        }
        console.log(
          JSON.stringify({
            game,
            width,
            before,
            after,
            first,
            system,
            solid,
            delta: Math.round(alt.y - base.y),
            errors,
          }),
        );
      } catch (e) {
        failed++;
        console.log(
          "FAIL",
          game,
          e.message.slice(0, 214).replaceAll("\n", " "),
          errors,
        );

        if (dir)
          await p
            .screenshot({
              path: dir + "/" + game + "-failure.jpg",
              quality: 76,
            })
            .catch(() => {});
      } finally {
        await p.close();
      }
    }
  };
  await Promise.all([work(), work(), work()]);
} finally {
  await b.close();
}
process.exitCode = failed ? 1 : 0;
