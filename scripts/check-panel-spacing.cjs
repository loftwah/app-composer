const assert = require("node:assert/strict");

const panels = [
  ["/", ".home-case"],
  ["/activity"],
  ["/projects"],
  ["/apps"],
  ["/articles"],
  ["/activity?days=7", ".activity-hero .button"],
  ["/activity/portfolio", ".portfolio-controls"],
  ["/discover", ".discover-action", ".more-tools > summary"],
  ["/learn", ".lesson-toolbar"],
  ["/manage", ".manage-jump"],
  ["/ready", "#agent-start.agent-request"],
  ["/media-studio", ".art-hero-figure"],
  ["/init", ".draft-toolbar"],
  ["/init/content", ".model-toolbar"],
  ["/tinnitus-lab/care", ".care-toolbar"],
  ["/share/compare/palette", ".bench-tools"],
  ["/release/profile-and-guestbook", "figure.hub-shot"],
  ["/jobs/pdf", ".job-context", ".job-context summary"],
  ["/spin", ".replay-tools", "button[data-share]"],
];
function panelTargets(args) {
  const paths = args[0] === "--" ? args.slice(1) : [...args];
  const base =
    paths.length && !paths[0].startsWith("/")
      ? paths.shift()
      : "http://127.0.0.1:4321";
  if (!URL.canParse(base))
    throw Error("Supply a server origin or paths beginning with /.");
  const url = new URL(base);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error(
      "Supply an HTTP(S) server origin without credentials or a path.",
    );
  const targets = new Map(panels.map((panel) => [panel[0], panel]));
  for (const path of paths) {
    if (
      !path.startsWith("/") ||
      path.startsWith("//") ||
      path.includes("\\") ||
      new URL(path, url).origin !== url.origin
    )
      throw Error("Each additional route must be a path on the same server.");
    if (!targets.has(path)) targets.set(path, [path]);
  }
  return { origin: url.origin, routes: [...targets.values()] };
}

module.exports = { panelTargets };

function measure(required) {
  const failures = [];
  const cards = new Set(required ? document.querySelectorAll(required) : []);
  if (required && !cards.size)
    failures.push({ panel: required, reason: "missing" });
  for (const el of document.querySelectorAll("main *, dialog[open] *")) {
    if (
      el.clientWidth < 110 ||
      el.clientHeight < 38 ||
      el.matches("input, select, textarea, button, pre, code")
    )
      continue;
    const style = getComputedStyle(el);
    if (parseFloat(style.borderTopLeftRadius) < 8) continue;
    if (
      style.backgroundImage !== "none" ||
      style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      style.boxShadow !== "none"
    )
      cards.add(el);
  }
  for (const card of cards) {
    const panel = card.id
      ? "#" + card.id
      : [card.localName, ...card.classList].join(".");
    const box = card.getBoundingClientRect();
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    const range = new Range();
    let inset = Infinity;
    while (walker.nextNode()) {
      const text = walker.currentNode;
      if (
        !text.textContent.trim() ||
        text.parentElement.closest(
          "script, style, svg, [hidden], .sr-only, pre, code",
        )
      )
        continue;
      if (!text.parentElement.checkVisibility({ visibilityProperty: true }))
        continue;
      range.selectNodeContents(text);
      for (const rect of range.getClientRects()) {
        if (rect.width && rect.height)
          inset = Math.min(inset, rect.left - box.left, box.right - rect.right);
      }
    }
    const tracked = required && card.matches(required);
    if (inset === Infinity && !tracked) continue;
    const overflow = card.scrollWidth - card.clientWidth;
    if (
      !Number.isFinite(inset) ||
      inset < (tracked ? 8 : 4) ||
      (tracked && overflow > 1)
    ) {
      failures.push({ panel, inset: Math.floor(inset), overflow });
    }
  }
  return failures;
}

async function check() {
  const { origin, routes } = panelTargets(process.argv.slice(2));
  const { launchLayoutBrowser } = await import("./lib/playwright.mjs");
  const browser = await launchLayoutBrowser();
  const failures = [];
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true });
    page.setDefaultTimeout(15000);
    await page.setContent(`
      <style>section, figure { background: silver; border-radius: 16px; min-height: 60px }</style>
      <main>
        <section id="flush"><span>Missing inset</span></section>
        <figure>
          <div style="height:80px;background:navy"></div>
          <figcaption style="padding:16px">Inset caption</figcaption>
        </figure>
      </main>
    `);
    assert.deepEqual(
      (await page.evaluate(measure)).map((hit) => hit.panel),
      ["#flush"],
    );
    for (const [path, selector, trigger] of routes) {
      try {
        await page.setViewportSize({ width: 390, height: 844 });
        const response = await page.goto(new URL(path, origin).href, {
          waitUntil: "domcontentloaded",
        });
        assert.ok(response.ok(), `HTTP ${response.status()}`);
        if (trigger) await page.locator(trigger).click();
        if (selector) await page.locator(selector).first().waitFor();
        else await page.locator("main").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        for (const width of [390, 320, 768, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            `Page overflows at ${width}px`,
          );
          const wrapped = await page
            .locator(".metric-unavailable, [data-copy-link-label]:visible")
            .evaluateAll((labels) =>
              labels.some((label) => {
                const range = document.createRange();
                range.selectNodeContents(label);
                return range.getClientRects().length > 1;
              }),
            );
          assert.ok(!wrapped, `Label wraps at ${width}px`);
          for (const theme of ["dark", "light"]) {
            await page.evaluate(
              (value) => (document.documentElement.dataset.theme = value),
              theme,
            );
            const results = await page.evaluate(measure, selector);
            for (const result of results)
              failures.push({ path, width, theme, ...result });
          }
        }
      } catch (error) {
        failures.push({ path, error: error.message.split("\n")[0] });
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length) console.table(failures);
  assert.equal(failures.length, 0);
  console.log(
    `${routes.length} routes passed at four widths in light and dark themes`,
  );
}
if (require.main === module) {
  check().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
