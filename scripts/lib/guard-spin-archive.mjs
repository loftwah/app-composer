// Run only on the generated asset tree. Remove stale static bytes as well
// as gating Worker requests, including alternate encodings of the path.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { hash } from "node:crypto";
import {
  archiveHash,
  archivePath,
  archiveCurrent,
} from "../../src/lib/spin-archive.mjs";
const owned = new Set(
  "fast-food sunbury torquay essendon rockingham baldivis kwinana desserts takeaway dine-in cafes all footscray south-yarra subiaco victoria-park joondalup mandurah parramatta bondi-beach wide".split(
    " ",
  ),
);
const folder = "/campaign/spin/arcade/";
function pruneWithdrawn(assets, records) {
  // Hiding a public item from discovery does not revoke its direct URL.
  // Only these named placements belong to this campaign. Never trust file
  // paths from a record as deletion instructions.
  const keep = new Set();
  for (const r of records.filter((r) => r.visibility === "public")) {
    const files = [r.original, ...(r.formats ?? []), ...(r.versions ?? [])];
    for (const ref of [
      r.previewUrl,
      r.thumbnailUrl,
      ...files.map((f) => f?.url),
    ]) {
      const url = ref && URL.parse(ref, "https://composer.loftwah.com");
      if (url?.origin === "https://composer.loftwah.com")
        keep.add(url.pathname);
    }
  }
  const removed = new Set();
  for (const r of records) {
    if (
      r.visibility === "public" ||
      !r.visibility ||
      !r.id.startsWith("composer-spin-arcade-")
    )
      continue;
    const name = r.id.slice("composer-spin-arcade-".length);
    if (!owned.has(name)) continue;
    for (const stem of name === "wide"
      ? ["wide", "square", "portrait", "story"]
      : [name]) {
      const base = folder + stem;
      if (keep.has(base + ".jpg")) continue;
      removed.add(base + ".jpg");
      for (const p of [base + ".jpg", base + "-thumb.webp"]) {
        if (!keep.has(p) && existsSync(assets + p)) unlinkSync(assets + p);
      }
    }
  }
  const source = assets + folder + "artwork.json";
  if (removed.size && existsSync(source)) {
    const index = JSON.parse(readFileSync(source, "utf8"));
    index.artwork = index.artwork.filter(
      (f) => !removed.has(new URL(f.url).pathname),
    );
    unlinkSync(source);
    writeFileSync(source, JSON.stringify(index, null, 2) + "\n", {
      flag: "wx",
    });
  }
}
export async function guardSpinArchive(assets, records) {
  pruneWithdrawn(assets, records);
  const legacy = assets + archivePath;
  if (!existsSync(legacy)) return;
  const matches = (f) => {
    if (!f?.url) return false;
    const path = assets + new URL(f.url).pathname;
    return existsSync(path) && hash("sha256", readFileSync(path)) === f.sha256;
  };
  if (
    !(await archiveCurrent(records)) ||
    !records
      .filter((a) => a.id.startsWith("composer-spin-arcade-"))
      .every((a) => [a.original, ...(a.formats ?? [])].every(matches)) ||
    hash("sha256", readFileSync(legacy)) !== archiveHash
  )
    unlinkSync(legacy);
}
