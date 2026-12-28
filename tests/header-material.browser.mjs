// Public, signed-out, same-origin GETs only. Sample pixels with glyphs hidden,
// leaving layout, gradients and compositing intact.
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] ?? "http://localhost:4321").origin;
const route = "/apps";
const light = (rgb) =>
  rgb
    .slice(0, 3)
    .reduce(
      (s, n, i) =>
        s +
        [0.2126, 0.7152, 0.0722][i] *
          (n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4),
      0.05,
    );
const hostile =
  "repeating-linear-gradient(42deg,#fff 0 6px,#000 6px 12px,#f0f 12px 24px)";
async function measure(page, header, backdrop) {
  await page.evaluate(
    (value) =>
      document.body.style.setProperty(
        "background",
        value + " fixed",
        "important",
      ),
    backdrop,
  );
  const samples = await header.evaluate((root) => {
    const forced = matchMedia("(forced-colors:active)").matches;
    const relative = root.getBoundingClientRect();
    return Array.from(
      root.querySelectorAll(
        ".brand span span,.site-navigation>.nav-direct,.site-menu>summary,.site-account,[data-open-apps]>span,[data-open-apps]>kbd,[data-open-apps]>svg,.theme-toggle",
      ),
    ).flatMap((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      if (!width || !height || (forced && !el.matches(".brand span span")))
        return [];
      return [
        {
          opacity: Number(getComputedStyle(el).opacity),
          x: Math.round(x - relative.x),
          y: Math.round(y - relative.y),
          width: Math.floor(width),
          height: Math.floor(height),
          label:
            el.closest("[aria-label]")?.getAttribute("aria-label") ||
            el.innerText.trim(),
          fg: getComputedStyle(el)
            .color.match(/[0-9]+/g)
            .map(Number),
        },
      ];
    });
  });
  assert(samples.some((s) => s.label === "Maestro"));
  const hide = await header.evaluateHandle((root) =>
    Array.from(root.querySelectorAll("*"), (el) => {
      const style = ["-webkit-text-fill-color", "visibility"].map((name) => [
        name,
        el.style.getPropertyValue(name),
        el.style.getPropertyPriority(name),
      ]);
      el.style.setProperty(
        "-webkit-text-fill-color",
        "transparent",
        "important",
      );
      if (el.matches("svg,.brand span")) el.style.visibility = "hidden";
      return [el, style];
    }),
  );
  const png = PNG.sync.read(
    await header.screenshot({ animations: "disabled", scale: "css" }),
  );
  await hide.evaluate((rows) =>
    rows.forEach(([el, style]) =>
      style.forEach(([name, value, priority]) =>
        el.style.setProperty(name, value, priority),
      ),
    ),
  );
  await hide.dispose();
  return samples.map(({ x, y, width, height, label, fg, opacity }) => {
    assert(label);
    let min = Infinity;
    for (let j = y + Math.ceil(height * 0.3); j < y + height * 0.7; j++)
      for (let i = x + Math.ceil(width * 0.25); i < x + width * 0.75; i++) {
        const index = (j * png.width + i) * 4;
        const bg = png.data.subarray(index, index + 3);
        const ratio =
          light(bg) /
          light(fg.map((c, k) => c * opacity + bg[k] * (1 - opacity)));
        min = Math.min(min, Math.max(ratio, 1 / ratio));
      }
    assert(
      Number.isFinite(min) && min >= 4.5,
      JSON.stringify({ label, min, fg, backdrop, width, height }),
    );
    return +min.toFixed(2);
  });
}
async function controls(page, engine) {
  const menu = page.locator(".site-menu>summary");
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
  assert(await page.locator(".site-menu-panel :focus-visible").count());
  await page.keyboard.press("Escape");
  assert(await menu.evaluate((e) => e === document.activeElement));
  const open = page.locator(".site-header [data-open-apps]");
  await open.focus();
  await page.keyboard.press("Enter");
  const dialog = page.locator("#app-navigation");
  await dialog.waitFor();
  const input = dialog.locator("input");
  await input.fill("zzzz-material-no-match-180");
  const clear = dialog.locator("[data-reset-search]");
  await clear.click();
  assert.equal(await input.inputValue(), "");
  await input.fill("Spin");
  await dialog.locator("[data-destination]:visible").first().waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert(await open.evaluate((e) => e === document.activeElement));
}
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 1440],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    for (const colorScheme of ["dark", "light"])
      for (const mode of [
        "regular",
        "contrast",
        ...(engine === chromium ? ["solid", "forced"] : []),
      ]) {
        const p = await browser.newPage({
          viewport: { width, height: 860 },
          colorScheme,
          contrast: mode === "contrast" ? "more" : "no-preference",
          forcedColors: mode === "forced" ? "active" : "none",
          reducedMotion: "reduce",
          serviceWorkers: "block",
        });
        p.setDefaultTimeout(12000);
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
        if (mode === "solid") {
          const cdp = await p.context().newCDPSession(p);
          await cdp.send("Emulation.setEmulatedMedia", {
            features: [
              { name: "prefers-reduced-transparency", value: "reduce" },
              { name: "prefers-color-scheme", value: colorScheme },
            ],
          });
        }
        await p.goto(origin + route);
        assert.equal(p.url(), origin + route);
        await p.evaluate(() => document.fonts.ready);
        const header = p.locator(".site-header");
        const blur = await header.evaluate(
          (e) => getComputedStyle(e, "::before").backdropFilter,
        );
        assert.equal(blur === "none", mode !== "regular");
        if (mode === "solid") {
          const color = await p
            .locator(".directory-tools")
            .evaluate((e) => getComputedStyle(e).backgroundColor);
          assert.match(
            color,
            /^rgb\(/,
            "The directory controls need an opaque surface, got " + color,
          );
        }
        const minimum = [];
        for (const bg of ["white", "black", hostile])
          minimum.push(Math.min(...(await measure(p, header, bg))));
        await controls(p, engine);
        console.log(
          JSON.stringify({
            origin,
            route,
            engine: engine.name(),
            width,
            colorScheme,
            mode,
            blur,
            minimum,
          }),
        );
        await p.close();
      }
  } finally {
    await browser.close();
  }
}
