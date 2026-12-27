import { postcardGuide } from "../src/lib/linkarooie-illustration.ts";
// The owner's private coverage export for this clean production checkout.
// No network, account data, publication or assumption about bucket contents.
import { randomUUID } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { releaseFiles } from "./share-release-files.mjs";
import { watchReleasePaths } from "../src/lib/watch-files.ts";
import { releaseArtwork } from "../src/lib/share-catalogue-asset.ts";
import { publishedMedia } from "../src/lib/share-library.ts";
import { releaseCoverage } from "../src/lib/share-coverage.ts";

export function shareRelease(revision) {
  const index = releaseFiles();
  if (index.revision !== revision)
    throw Error("Share source revision changed.");
  const art = releaseArtwork();
  return {
    revision,
    rows: releaseCoverage(
      index.paths,
      index,
      watchReleasePaths,
      art,
      publishedMedia(art, []),
      [postcardGuide],
    ),
  };
}

// Keep successive releases separate. A withdrawal in the current snapshot
// supersedes an earlier listing even when its digest is unchanged.
export function registerShare({ revision, rows }, verifiedRevision) {
  if (!/^[a-f0-9]{40}$/.test(revision) || revision !== verifiedRevision)
    throw Error("Share inventory does not match the verified release.");
  const dir = join(".release", "share");
  for (const folder of [".release", dir]) {
    if (!lstatSync(folder, { throwIfNoEntry: false }))
      mkdirSync(folder, { mode: 0o700 });
    if (!lstatSync(folder).isDirectory())
      throw Error("Use a local release directory for Share evidence.");
  }
  const path = join(dir, revision + ".json");
  const temporary = join(dir, "." + randomUUID());
  try {
    writeFileSync(temporary, JSON.stringify({ revision, rows }), {
      mode: 0o600,
      flag: "wx",
    });
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
  return path;
}
