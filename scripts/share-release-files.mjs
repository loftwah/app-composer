// The release guard builds from a clean checkout. Do not traverse untracked
// files, symlinks or private exports when preparing the owner inventory.
import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function releaseFiles(cwd = process.cwd()) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
  // Documents and editable sources belong in the owner report only. The
  // preview library would otherwise try to render them as images.
  const attachment = /\.(?:zip|vtt|srt|ass|pdf|docx|pptx|excalidraw|d2|mmd)$/i;
  const paths = [],
    digests = [],
    extras = [];
  const revision = git("rev-parse", "HEAD").trim();
  for (const path of git(
    "ls-tree",
    "-r",
    "-z",
    "--name-only",
    revision,
    "--",
    "public",
  ).split("\0")) {
    if (!/^public\/[a-z0-9_./-]+$/i.test(path)) continue;
    const reportOnly =
      attachment.test(path) ||
      path === "public/creator-hub/workshop-film-20261117.txt" ||
      /^public\/media-studio\/watch\/(?:overview|walkthrough)\.txt$/.test(path);
    if (
      !reportOnly &&
      !/\.(?:png|webp|jpe?g|svg|gif|mp4|mp3|wav|webm|ogg|m4a|mov|avif|flac|opus|aac)$/i.test(path)
    )
      continue;
    const file = join(cwd, path);
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) continue;
    const digest = hash("sha256", readFileSync(file), "base64");
    if (reportOnly) extras.push([path.slice(6), digest]);
    else {
      paths.push(path.slice(6));
      digests.push(digest);
    }
  }
  return { paths, digests, extras, revision };
}
