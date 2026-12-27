// Rebuild the offline edition after editing the scene sources or controls.
import { readFileSync, writeFileSync } from "node:fs";
import { zip } from "../lib/launch-kit/archive.mjs";
const read = file => readFileSync(file, "utf8");
const page = read("src/pages/share/tide-pool.astro");
const loop = read("src/lib/tide-pool/loop.mjs").replace("export async function", "async function");
const player = read("src/lib/tide-pool/player.mjs").replace("export function", "function");
const sources = Object.fromEntries(["reef", "transit", "ridge", "limpet", "satin"].map(name => [name, read("src/lib/tide-pool/"+name+".frag")]));
const css = page.split("<style>")[1].split("</style>")[0];
const controls = page.slice(page.indexOf('<article'),page.indexOf('</article>')+10)
  .replace('href="/share"', 'href="https://composer.loftwah.com/share"')
  .replace('href="/launch-kit"', 'href="https://composer.loftwah.com/launch-kit"')
  .replace('/share/tide-pool.png','reef.png')
  .replace(/<a href="\/share\/tide-pool.zip".*?<\/a>/,'');
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Tide Pool</title>
<style>body{margin:1rem;background:#081525;color:white;font:17px/1.5 system-ui}a{color:#9ff8dd}${css}</style>
${controls}
<script>${loop}
${player}
startPool(document.querySelector('#pool'),${JSON.stringify(sources)},renderLoop);
</script></html>`;
const files = new Map([["index.html", Buffer.from(html)],["reef.png",readFileSync("public/share/tide-pool.png")]]);
for (const [key,value] of Object.entries(sources)) files.set(key+".frag",Buffer.from(value));
files.set("readme.txt",Buffer.from("Open index.html offline. The five GLSL ES 3.00 sources are also embedded at the end of index.html. To make a new version edit the embedded code, or use the .frag files with your own WebGL 2 host. uSize is in pixels, uTime in seconds, uPointer in normalised coordinates and uSeed from 1 to 99. Each loop lasts six seconds.\n"));
writeFileSync("public/share/tide-pool.zip",zip(files));
