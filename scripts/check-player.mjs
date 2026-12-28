import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { validateManifest } from "./contracts.mjs";
import pin from "../lib/player/source.json" with { type: "json" };

const origin = "https://app-composer-player.loftwah.workers.dev/";
const bytes = readFileSync(
  new URL("../lib/player/app.manifest.json", import.meta.url),
);
export function checkPlayer(source = pin, manifestBytes = bytes) {
  assert.equal(
    source.repository,
    "https://github.com/loftwah/app-composer-player",
  );
  assert.equal(source.origin, origin);
  assert.equal(source.manifestFile, "lib/player/app.manifest.json");
  assert.equal(source.manifestPath, "app.manifest.json");
  assert.match(source.commit, /^[a-f0-9]{40}$/);
  assert.match(source.releaseFileSha256, /^[a-f0-9]{64}$/);
  assert.equal(hash("sha256", manifestBytes), source.manifestFileSha256);
  const manifest = validateManifest(JSON.parse(manifestBytes));
  assert.equal(manifest.id, "player");
  assert.equal(manifest.repository, source.repository);
  assert.equal(manifest.runtime, "static-assets");
  assert.equal(manifest.entry, "index.html");
  assert.deepEqual(manifest.routes, ["/player"]);
  assert.deepEqual(manifest.configuration, {});
  assert.deepEqual(manifest.interaction, {
    protocol: "player-card/1",
    storage: "device-local",
    consumerOrigin: "https://composer.loftwah.com",
    games: ["guess-year", "arcade-wars"],
    fields: ["id", "name"],
    sessionSeconds: 900,
    permission: "display-only",
    consent: "per-window",
  });
  return manifest;
}
// Read public release files only. No cookies, account, link request or dynamic path.
export async function verifyRelease(request = fetch) {
  const manifest = checkPlayer();
  const read = async (path, digest) => {
    const result = await request(origin + path, {
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    assert.equal(result.status, 200, path);
    const content = Buffer.from(await result.arrayBuffer());
    assert.equal(hash("sha256", content), digest, path + " changed");
    assert.match(
      result.headers.get("Content-Security-Policy") || "",
      /connect-src 'none';/,
    );
    assert.equal(result.headers.get("X-Frame-Options"), "DENY");
    assert.equal(result.headers.get("Cache-Control"), "no-store");
    assert.equal(result.headers.get("Referrer-Policy"), "no-referrer");
    if (path.endsWith(".mjs"))
      assert.match(
        result.headers.get("Content-Type") || "",
        /^(application|text)\/javascript(;|$)/,
      );
    return content;
  };
  const receipt = JSON.parse(await read("build.json", pin.releaseFileSha256));
  assert.equal(receipt.schema, "player.release/1");
  assert.equal(receipt.source, pin.commit);
  assert.equal(receipt.sha256["app.manifest.json"], pin.manifestFileSha256);
  for (const file of [
    "index.html",
    "player.mjs",
    "model.mjs",
    "style.css",
    "mark.svg",
    "app.manifest.json",
  ]) {
    await read(file === "index.html" ? "" : file, receipt.sha256[file]);
  }
  return { origin, source: pin.commit, interaction: manifest.interaction };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await verifyRelease(), null, 2));
