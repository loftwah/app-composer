import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const { chromium } = await import(pathToFileURL(process.env.ART_PLAYWRIGHT_MODULE).href);
const asset = new URL("../../public/campaign/tinnitus-lab-20261201/", import.meta.url);
const brand = new URL("../../public/brand/", import.meta.url);
const font = (await readFile(new URL("space-latin-20261018.woff2", brand))).toString("base64");
const mark = (await readFile(new URL("composer-mark-reverse-20261022b.svg", brand))).toString("base64");

const width = 720;
const height = 500;
const makeLine = (row) => {
  const points = [];
  for (let x = 0; x <= width; x += 4) {
    const progress = x / width;
    const centre = 3 + row * 21.5;
    const spread = 3.6 + Math.sin(progress * Math.PI) * 33;
    const crest = Math.sin(progress * 13 + row * .236) * spread;
    const swell = Math.sin(progress * 23 - row * .42) * spread * .43;
    const y = 30 + centre + crest + swell;
    points.push(`${x},${y.toFixed(1)}`);
  }
  return `<polyline points="${points.join(" ")}" stroke="${row === 10 ? "#ffac7f" : row % 3 === 0 ? "#b7d4a8" : "#779d84"}" stroke-width="${row === 10 ? 3.4 : 1.1}"/>`;
};
const art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="none">
  <defs><pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" stroke="#557364" stroke-width=".55"/></pattern></defs>
  <rect x="0" y="0" width="720" height="500" fill="url(#grid)"/>
  ${Array.from({length: 21}, (_, i) => makeLine(i)).join("\n  ")}
  <path d="M0 250H720" stroke="#b7d4a8" stroke-width=".65" stroke-dasharray="5 7"/>
  <path d="M0 0H20M0 0V20M720 0H700M720 0V20M0 500H20M0 500V480M720 500H700M720 500V480" stroke="#b7d4a8" stroke-width="3"/>
</svg>`;
await writeFile(new URL("signal-20261201.svg", asset), art);

const editions = [
  { name: "og", w: 1200, h: 630, title: 104, stack: false },
  { name: "square", w: 1080, h: 1080, title: 128, stack: true },
  { name: "vertical", w: 1080, h: 1920, title: 132, stack: true },
  { name: "youtube", w: 1280, h: 720, title: 117, stack: false },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const edition of editions) {
    const page = await browser.newPage({ viewport: { width: edition.w, height: edition.h }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      @font-face { font-family: Space; src:url(data:font/woff2;base64,${font}); font-weight:300 700; }
      * { box-sizing:border-box; } body { background:#112c25; color:#f8f4e5; margin:0; font-family:Space,sans-serif; }
      main { height:100vh; display:grid; grid-template-rows: auto 1fr auto; padding: ${edition.name === "vertical" ? "210px 86px 246px" : "60px 66px"}; }
      header, footer { display:flex; align-items:center; justify-content:space-between; gap:20px; border-color:#779d84; color:#d9ead3; font-size:27px; font-weight:600; }
      header { border-bottom:1px solid #779d84; padding-bottom:14px; } footer { border-top:1px solid #779d84; padding-top:19px; }
      header div { display:flex; align-items:center; gap:14px; }
      header img { width:54px; height:54px; background:#fc5b05; border-radius:7px; }
      section { display:grid; align-content:center; position:relative; }
      .graphic { position:absolute; ${edition.stack ? "inset:50% 0 5%; opacity:.94" : "inset:12% 0 12% 48%; opacity:.86"}; }
      .graphic svg { display:block; width:100%; height:100%; }
      .title { position:relative; align-self:center; ${edition.stack ? "margin-bottom: 22%;" : ""} }
      h1 { margin:0; font-size:${edition.title}px; line-height:.92; font-weight:650; letter-spacing:-.045em; }
      .wide { max-width: 58%; }
      p { color:#c3ddaf; font-size:${edition.stack ? "49px" : "41px"}; font-weight:650; margin:20px 0 0; letter-spacing:-.03em; }
      footer strong { color:#ffac7f; }
      </style><main><header><div><img src="data:image/svg+xml;base64,${mark}" alt="">App Composer</div></header>
      <section><div class="graphic">${art}</div><div class="title ${edition.stack ? "" : "wide"}"><h1>Tinnitus Lab</h1><p>Between appointments.</p></div></section>
      <footer><strong>Silent, fictional demo</strong><span>composer.loftwah.com</span></footer></main>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: new URL(`${edition.name}-20261201.jpg`, asset).pathname, type: "jpeg", quality: 92 });
    await page.close();
  }
} finally {
  await browser.close();
}
execFileSync("magick", [
  new URL("og-20261201.jpg", asset).pathname, "-resize", "480x252", "-quality", "87",
  new URL("thumbnail-20261201.webp", asset).pathname,
]);
