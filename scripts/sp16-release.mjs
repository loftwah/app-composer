// Keep one running instrument on one copy of the controller, synth, catalogue,
// sampler and protocol. Use the compiler already pinned by Wrangler.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { buildSync } = createRequire(require.resolve("wrangler/package.json"))(
  "esbuild",
);

export function packInstrument(directory) {
  const file = (name) => join(directory, name);
  const digest = (name) =>
    "sha384-" +
    createHash("sha384")
      .update(readFileSync(file(name)))
      .digest("base64");
  const styles = Object.fromEntries(
    ["studio.css", "play.css"].map((name) => [name, digest(name)]),
  );
  const revision = createHash("sha256");
  const result = buildSync({
    entryPoints: ["public/sp16/studio.js"],
    format: "esm",
    target: "es2022",
    bundle: true,
    write: false,
    minify: true,
    define: { SP16_STYLES: JSON.stringify(styles) },
  });
  const bytes = result.outputFiles[0].contents;
  revision.update(bytes);
  writeFileSync(file("studio.js"), bytes);
  const version = revision.digest("hex").slice(0, 16);
  const manifest = { version, integrity: {} };
  for (const name of [
    "index.html",
    "boot.js",
    "standalone.css",
    "studio.js",
    "studio.css",
    "play.css",
    "bridge.css",
    "clock.js",
    "finishes.webp",
    ...Array.from({ length: 8 }, (_, i) => "skin-" + i + ".webp"),
    "follower.js",
    "follow.html",
    "follow.css",
  ]) {
    // Cloudflare adds request-specific challenge markup to HTML. Keep the
    // document in the atomic cache batch and pin its scripts and styles.
    manifest.integrity[name === "index.html" ? "" : name] = name.endsWith(
      ".html",
    )
      ? ""
      : digest(name);
  }
  writeFileSync(file("release.json"), JSON.stringify(manifest));
  console.log("SP-16", version, bytes.length, "bytes");
  return manifest;
}
