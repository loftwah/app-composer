import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const { chromium } = await import(pathToFileURL(process.env.ART_PLAYWRIGHT_MODULE).href);
const files = new URL("../../public/campaign/tinnitus-lab-20261201/", import.meta.url);
const brand = new URL("../../public/brand/", import.meta.url);
const embedded = async (name, root, type) => `data:${type};base64,${(await readFile(new URL(name, root))).toString("base64")}`;
const image = await embedded("appointment-notebook-20261201.webp", files, "image/webp");
const type = await embedded("space-latin-20261018.woff2", brand, "font/woff2");
const mark = await embedded("composer-mark-reverse-20261022b.svg", brand, "image/svg+xml");

const layouts = [
  { name: "og", width: 1200, height: 630, vertical: false },
  { name: "square", width: 1080, height: 1080, vertical: true },
  { name: "vertical", width: 1080, height: 1920, vertical: true },
  { name: "youtube", width: 1280, height: 720, vertical: false },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const layout of layouts) {
    const story = layout.name === "vertical";
    const page = await browser.newPage({ viewport: { width: layout.width, height: layout.height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      @font-face{font-family:Space;src:url(${type});font-weight:300 700}
      *{box-sizing:border-box}body{margin:0;font-family:Space,sans-serif;background:#161f32;color:#fcf4e5}
      main{position:relative;width:100vw;height:100vh;display:grid;grid-template:${layout.vertical ? "46% 54% / 1fr" : "1fr / 46% 54%"}}
      .copy{padding:${story ? "208px 86px 0" : layout.vertical ? "54px 70px 22px" : "47px 0 47px 58px"};display:flex;flex-direction:column;min-width:0}
      .brand{display:flex;gap:12px;align-items:center;font-size:25px;font-weight:600}
      .brand img{width:48px;height:48px;background:#fc5b05;border-radius:7px}
      h1{font-size:${layout.vertical ? "93px" : "85px"};line-height:.91;margin:auto 0 0;font-weight:650;letter-spacing:-.04em}
      h1 span{color:#f5a572}
      p{font-size:${layout.vertical ? "35px" : "33px"};line-height:1.2;color:#f6bf9c;font-weight:600;max-width:16ch;margin:18px 0 auto}
      .photo{width:100%;height:100%;object-fit:cover;object-position:58% 58%;min-width:0}
      .domain{font-size:${layout.vertical ? "24px" : "22px"};font-weight:620;align-self:flex-start;color:#fcf4e5}
      ${story ? ".domain{position:absolute;bottom:210px;left:86px;padding:10px 15px;background:#161f32}" : ""}
      </style><main><div class="copy"><div class="brand"><img src="${mark}" alt="">App Composer</div><h1>Tinnitus${layout.vertical ? " " : "<br>"}Lab<span>.</span></h1><p>What could AI do between appointments?</p><span class="domain">composer.loftwah.com</span></div><img class="photo" src="${image}" alt=""></main>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: new URL(`ai-roadmap-${layout.name}-20261201.jpg`, files).pathname, quality: 91, type: "jpeg" });
    await page.close();
  }
} finally {
  await browser.close();
}

execFileSync("magick", [
  new URL("ai-roadmap-og-20261201.jpg", files).pathname, "-resize", "480x252", "-quality", "86",
  new URL("ai-roadmap-thumb-20261201.webp", files).pathname,
]);
