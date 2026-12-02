import { readFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const playwright = process.env.ART_PLAYWRIGHT_MODULE;
if (!playwright) throw new Error("Set ART_PLAYWRIGHT_MODULE to an installed Playwright module.");
const { chromium } = await import(pathToFileURL(playwright).href);
const publicRoot = new URL("../../public/", import.meta.url);
const campaign = new URL("campaign/tinnitus-lab-20261202/", publicRoot);
const embedded = async (path, type) =>
  `data:${type};base64,${(await readFile(new URL(path, publicRoot))).toString("base64")}`;
const [photo, type, mark] = await Promise.all([
  embedded("campaign/tinnitus-lab-20261201/appointment-notebook-20261201.webp", "image/webp"),
  embedded("brand/space-latin-20261018.woff2", "font/woff2"),
  embedded("brand/composer-mark-reverse-20261022b.svg", "image/svg+xml"),
]);

const directions = {
  "split": "",
  "paper": "body{background:#fbf3e4;color:#202e47}.copy{color:#202e47}footer,.campaign{color:#994124}",
  "image-lead": "main{grid-template-columns:56% 44%}.photo{order:-1}.copy{padding-left:55px}",
  "quiet-crop": "main{grid-template-columns:62% 38%}.photo{object-position:82% 68%}.copy{padding-right:45px}",
  "full-bleed": "main{grid-template-columns:1fr}.photo{position:absolute;inset:0;z-index:-1}.copy{width:53%;background:#161f32ed}",
  "contact-sheet": "main{padding:30px;grid-template-columns:1fr 1fr;border:18px solid #25344b}.copy{padding:18px 18px 18px 25px}.photo{height:100%;border:1px solid #879bb4}",
  "caption-band": "main{grid-template-columns:1fr;grid-template-rows:58% 42%}.photo{order:-1}.copy{display:grid;grid-template-columns:1fr 1fr;align-items:center;padding:16px 44px}.copy h1{font-size:64px}.campaign{margin:0}",
  "deep-blue": "body{background:#243a61}.photo{filter:brightness(.84)}.campaign{color:#ffbe98}",
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
async function render({ name, width, height, css = "", target = campaign }) {
  const vertical = height >= width;
  const story = height > width;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      @font-face{font-family:Space;src:url(${type});font-weight:300 700}
      *{box-sizing:border-box}
      body{margin:0;background:#161f32;color:#fcf4e5;font-family:Space,sans-serif}
      main{width:100vw;height:100vh;display:grid;position:relative;isolation:isolate;
      grid-template:${vertical ? (story ? "42% 58% / 1fr" : "49% 51% / 1fr") : "1fr / 50% 50%"}}
      .copy{min-width:0;display:flex;flex-direction:column;justify-content:space-between;
      padding:${story ? "135px 76px 44px" : vertical ? "38px 63px 27px" : "38px 25px 39px 52px"}}
      .brand{display:flex;align-items:center;gap:11px;font-size:${vertical ? "26px" : "22px"};font-weight:600}
      .brand img{width:40px;height:40px;background:#fc5b05;border-radius:7px}
      h1{font-size:${vertical ? "86px" : "78px"};line-height:.95;font-weight:650;letter-spacing:-.04em;margin:0}
      .campaign{font-size:${vertical ? "36px" : "32px"};color:#f6ad82;font-weight:580;margin:14px 0 0}
      .photo{width:100%;height:100%;min-width:0;min-height:0;object-fit:cover;object-position:59% 58%}
      footer{font-size:22px;font-weight:620}
      ${story ? "footer{position:absolute;bottom:173px;left:76px;background:#161f32;padding:11px 14px}" : ""}
      ${css}
      </style><main><div class="copy">
      <div class="brand"><img src="${mark}" alt="">App Composer</div>
      <div><h1>Tinnitus${vertical ? " " : "<br>"}Lab</h1><p class="campaign">Care beyond the appointment</p></div>
      <footer>composer.loftwah.com</footer>
      </div><img class="photo" src="${photo}" alt=""></main>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: new URL(name, target).pathname, quality: 90, type: "jpeg" });
  } finally {
    await page.close();
  }
}

try {
  if (process.env.ART_STUDIES_DIR) {
    const target = pathToFileURL(process.env.ART_STUDIES_DIR + "/");
    await mkdir(target, { recursive: true });
    for (const [direction, css] of Object.entries(directions)) {
      await render({ name: `${direction}.jpg`, width: 1200, height: 630, css, target });
    }
  }
  const chosen = process.env.ART_DIRECTION ?? "split";
  if (!Object.hasOwn(directions, chosen)) throw new Error(`Unknown direction: ${chosen}`);
  await render({ name: "care-og.jpg", width: 1200, height: 630, css: directions[chosen] });
  await render({ name: "care-square.jpg", width: 1080, height: 1080 });
  await render({ name: "care-vertical.jpg", width: 1080, height: 1920 });
} finally {
  await browser.close();
}

execFileSync("magick", [
  new URL("care-og.jpg", campaign).pathname, "-resize", "480x252", "-quality", "86",
  new URL("care-thumb.webp", campaign).pathname,
]);
