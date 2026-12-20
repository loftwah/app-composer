// Explicit network check. Only public upstream metadata is requested.
import { execFileSync } from "node:child_process";
const repo = "anomalyco/blood";
const revision = "5a34411bb54248d821159028fedd37de91f726ec";
const api = (path) =>
  JSON.parse(
    execFileSync("gh", ["api", "repos/" + repo + path], {
      encoding: "utf8",
      timeout: 20000,
    }),
  );
const tree = api("/git/trees/" + revision + "?recursive=1");
if (tree.truncated) throw Error("Incomplete upstream tree");
const head = api("/commits/main").sha;
const releases = api("/releases");
const tags = api("/tags");
const files = tree.tree
  .filter((entry) => entry.type === "blob")
  .map((entry) => entry.path);
const changed = head !== revision || releases.length > 0 || tags.length > 0;
console.log(
  JSON.stringify(
    {
      repo,
      revision,
      files,
      head,
      latestRelease: releases[0]?.tag_name ?? null,
      latestTag: tags[0]?.name ?? null,
      result: changed
        ? "review current toolchain"
        : "pinned tree contains no compiler or Wasm target",
    },
    null,
    2,
  ),
);
if (changed) process.exitCode = 2;
