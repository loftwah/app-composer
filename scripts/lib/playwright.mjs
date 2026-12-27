import { readFileSync, readdirSync, statSync } from "node:fs";

export async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_MODULE)
    return import(process.env.PLAYWRIGHT_MODULE);
  const base = `${process.env.HOME}/.npm/_npx`;
  const cache =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    `${process.env.HOME}/Library/Caches/ms-playwright`;
  const candidates = [];
  try {
    for (const entry of readdirSync(base)) {
      const path = `${base}/${entry}/node_modules/playwright/index.mjs`;
      try {
        candidates.push([
          statSync(path).mtimeMs,
          path,
          chromiumInstalled(
            `${base}/${entry}/node_modules/playwright-core`,
            cache,
          ),
        ]);
      } catch {}
    }
  } catch {}
  candidates.sort((a, b) => Number(b[2]) - Number(a[2]) || b[0] - a[0]);
  for (const [, path] of candidates) {
    try {
      return await import(path);
    } catch {}
  }
  return import("playwright");
}

function chromiumInstalled(coreDir, cache) {
  try {
    const browsers = JSON.parse(
      readFileSync(`${coreDir}/browsers.json`, "utf8"),
    ).browsers;
    const revision = browsers.find(
      (browser) => browser.name === "chromium",
    )?.revision;
    return (
      Boolean(revision) && readdirSync(cache).includes(`chromium-${revision}`)
    );
  } catch {
    return false;
  }
}

export async function launchLayoutBrowser() {
  const { chromium, webkit } = await loadPlaywright();
  if (process.env.WEBKIT_PATH)
    return webkit.launch({ executablePath: process.env.WEBKIT_PATH });
  return chromium.launch({ channel: "chrome" });
}
