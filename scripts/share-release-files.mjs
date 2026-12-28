// The release guard builds from a clean checkout. Do not traverse untracked
// files, symlinks or private exports when preparing the owner inventory.
import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Only the named release companions belong in the owner inventory.
// Keep these out of preview results and leave arbitrary text files alone.
const companions = new Set([
  "public/articles/depot-agent-feedback-loop/depot-transcript.txt",
  "public/articles/depot-agent-feedback-loop/part-two/transcript.txt",
  "public/articles/tool-call-race/feature-transcript.txt",
  "public/articles/tool-call-race/portrait-transcript.txt",
  "public/campaign/maestro-authorship-20261203/film-transcript.txt",
  "public/campaign/spin/spin-captions-20261127d.txt",
  "public/campaign/spin/spin-captions-20261127e.txt",
  "public/campaign/spin/spin-captions-20261127f.txt",
  "public/campaign/tinnitus-lab-20261202/care-film-transcript.txt",
  "public/creator-hub/creator-hub-film-20261117.txt",
  "public/creator-hub/workshop-film-20261117.txt",
  "public/doom-edge/doom-transcript-v3.txt",
  "public/media-studio/watch/overview.txt",
  "public/media-studio/watch/walkthrough.txt",
]);
export const reportAttachment = (path) =>
  companions.has(path) ||
  /\.(?:zip|vtt|srt|ass|pdf|docx|pptx|excalidraw|d2|mmd)$/i.test(path);

export function releaseFiles(cwd = process.cwd(), onCaption) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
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
    const reportOnly = reportAttachment(path);
    if (
      !reportOnly &&
      !/\.(?:png|webp|jpe?g|svg|gif|mp4|mp3|wav|webm|ogg|m4a|mov|avif|flac|opus|aac)$/i.test(path)
    )
      continue;
    const file = join(cwd, path);
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) continue;
    const bytes = readFileSync(file);
    if (onCaption && path.endsWith(".vtt")) onCaption(path.slice(6), bytes.toString("utf8"));
    const digest = hash("sha256", bytes, "base64");
    if (reportOnly) extras.push([path.slice(6), digest]);
    else {
      paths.push(path.slice(6));
      digests.push(digest);
    }
  }
  return { paths, digests, extras, revision };
}
