import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import assert from "node:assert/strict";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] ?? "http://localhost:4321").origin;
const route = "/share/artwork/composer-spin-arcade-all";
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch();
  try {
    for (const colorScheme of ["dark", "light"])
      for (const contrast of ["no-preference", "more"]) {
        const p = await browser.newPage({
          viewport: { width, height: 856 },
          colorScheme,
          contrast,
          reducedMotion: "reduce",
          serviceWorkers: "block",
        });
        p.setDefaultTimeout(10000);
        await p.route("**/*", (r) =>
          r.request().method() === "GET" &&
          new URL(r.request().url()).origin === origin
            ? r.continue()
            : r.abort(),
        );
        await p.addInitScript(
          (theme) => localStorage.setItem("composer-theme", theme),
          colorScheme,
        );
        await p.goto(origin + route);
        const open = p.locator("[data-gallery-focus-open]");
        await open.focus();
        await p.keyboard.press("Enter");
        const dialog = p.getByRole("dialog", { name: /Focus mode/ });
        await dialog.waitFor();
        const bars = await dialog
          .locator(".gallery-focus-bar,.gallery-focus-footer")
          .evaluateAll((nodes) =>
            nodes.map((el) => {
              const css = getComputedStyle(el);
              return [css.backdropFilter, css.backgroundColor];
            }),
          );
        assert.equal(bars.length, 2);
        const regular =
          contrast === "no-preference" &&
          (await p.evaluate(
            () =>
              matchMedia("(prefers-reduced-transparency:no-preference)")
                .matches,
          ));
        for (const [filter, bg] of bars) {
          assert.equal(filter === "none", !regular, JSON.stringify(bars));
          if (!regular) assert.match(bg, /^rgb\(/);
        }
        const zoom = dialog.locator("[data-focus-zoom]");
        await zoom.click();
        assert.equal(await zoom.getAttribute("aria-pressed"), "true");
        await p.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        assert(await open.evaluate((e) => document.activeElement === e));
        console.log(
          JSON.stringify({ route, width, colorScheme, contrast, bars }),
        );
        await p.close();
      }
  } finally {
    await browser.close();
  }
}
