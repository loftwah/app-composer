import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const playwright = process.env.ART_PLAYWRIGHT_MODULE;
if (!playwright) throw new Error("Set ART_PLAYWRIGHT_MODULE to an installed Playwright module.");
const { chromium } = await import(pathToFileURL(playwright).href);
const publicRoot = new URL("../../public/", import.meta.url);
const destination = new URL("campaign/tinnitus-lab-20261202/", publicRoot);
const sources = {
  notebook: "campaign/tinnitus-lab-20261201/appointment-notebook-20261201.webp",
  mark: "brand/composer-mark-reverse-20261022b.svg",
  font: "brand/space-latin-20261018.woff2",
};
const encode = async (path, type) => {
  const bytes = await readFile(new URL(path, publicRoot));
  return `data:${type};base64,${bytes.toString("base64")}`;
};
const checksum = async (url) => createHash("sha256").update(await readFile(url)).digest("hex");
const [photo, mark, font] = await Promise.all([
  encode(sources.notebook, "image/webp"),
  encode(sources.mark, "image/svg+xml"),
  encode(sources.font, "font/woff2"),
]);

const brand = `<div class="brand"><img src="${mark}" alt="">App Composer</div>`;
const common = `
  @font-face{font-family:Space;src:url(${font});font-weight:300 700}
  *{box-sizing:border-box}
  body{margin:0;background:#161f32;color:#fcf4e5;font-family:Space,sans-serif}
  main{height:100vh;width:100vw}
  .brand{display:flex;align-items:center;gap:14px;font-weight:600}
  .brand img{width:45px;height:45px;background:#fc5b05;border-radius:7px}
  h1,p{margin:0}
  h1{font-weight:660;letter-spacing:-.035em}
  .peach{color:#f6ad82}
`;
const stills = [
  {
    name: "presenter-thumbnail-20261202.jpg", type: "jpeg", width: 1280, height: 720,
    alt: "Care beyond the appointment. Tinnitus Lab. Cream lettering on navy beside an open notebook with an orange pencil. App Composer. composer.loftwah.com.",
    styles: `
      main{display:grid;grid-template-columns:56% 44%}
      .copy{display:flex;min-width:0;flex-direction:column;justify-content:space-between;padding:60px 54px 60px 70px}
      .brand{font-size:25px}
      h1{font-size:74px;line-height:1.01}
      h1 span{display:block}
      .photo{width:100%;height:100%;object-fit:cover;object-position:57% 58%;min-width:0}
      .title{display:grid;gap:20px}
      .lab{font-size:34px;font-weight:620;color:#b7d2ff}
      .domain{font-size:25px;font-weight:630}
    `,
    markup: `<main><div class="copy">${brand}<div class="title"><h1>Care beyond<span>the appointment.</span></h1><p class="lab">Tinnitus Lab</p></div><p class="domain peach">composer.loftwah.com</p></div><img class="photo" src="${photo}" alt=""></main>`,
  },
  {
    name: "presenter-end-card-20261202.png", type: "png", width: 1920, height: 1080,
    alt: "Tinnitus doesn't follow appointment times. Why should support? Visit composer.loftwah.com. App Composer.",
    styles: `
      main{padding:116px 136px;display:flex;flex-direction:column;justify-content:space-between}
      .brand{font-size:35px}
      .brand img{width:62px;height:62px;border-radius:9px}
      h1{font-size:104px;line-height:1.02}
      h1 span{display:block}
      h1 .peach{margin-top:12px}
      footer{border-top:2px solid #55688c;padding-top:35px;display:flex;align-items:baseline;justify-content:space-between}
      .domain{font-size:52px;font-weight:660;letter-spacing:-.035em}
      .lab{font-size:33px;font-weight:620;color:#b7d2ff}
    `,
    markup: `<main>${brand}<h1>Tinnitus doesn't follow<span>appointment times.</span><span class="peach">Why should support?</span></h1><footer><p class="domain">composer.loftwah.com</p><p class="lab">Tinnitus Lab</p></footer></main>`,
  },
];

await mkdir(destination, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const still of stills) {
    const page = await browser.newPage({ viewport: { width: still.width, height: still.height } });
    await page.setContent(`<!doctype html><html lang="en-AU"><meta charset="utf-8"><style>${common}${still.styles}</style>${still.markup}</html>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (image) => image.decode()));
      if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) {
        throw new Error("Artwork overflows the canvas.");
      }
    });
    const path = new URL(still.name, destination);
    await page.screenshot({ path: path.pathname, type: still.type, ...(still.type === "jpeg" && { quality: 92 }) });
    await page.close();
  }
} finally {
  await browser.close();
}

const manifest = {
  project: "https://composer.loftwah.com/tinnitus-lab",
  article: "https://composer.loftwah.com/articles/tinnitus-lab",
  provenance: "Original App Composer composition. The thumbnail reuses the fictional ImageGen notebook scene from the published Tinnitus Lab roadmap. No avatar, identifiable person, patient record or partner logo appears.",
  render: ".artwork/tinnitus-lab/render-presenter-stills.mjs",
  sources: await Promise.all(Object.values(sources).map(async (path) => ({ path, sha256: await checksum(new URL(path, publicRoot)) }))),
  files: await Promise.all(stills.map(async ({ name, width, height, alt }) => ({
    name, width, height, alt, sha256: await checksum(new URL(name, destination)),
  }))),
};
await writeFile(new URL("presenter-static-assets-20261202.json", destination), `${JSON.stringify(manifest, null, 2)}\n`);
