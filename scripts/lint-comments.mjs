import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parsers } from "prettier/plugins/typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const diff = [
  "diff",
  "--no-ext-diff",
  "--no-textconv",
  "--no-color",
  "--find-renames",
];

function git(...args) {
  return execFileSync("git", ["--literal-pathspecs", ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function baseRevision(args) {
  if (args.length) {
    if (args.length !== 2 || args[0] !== "--base" || !args[1])
      throw Error("Usage: pnpm lint:comments [--base <git revision>]");
    return git(
      "rev-parse",
      "--verify",
      "--end-of-options",
      args[1] + "^{commit}",
    ).trim();
  }
  for (const ref of ["refs/remotes/origin/main", "refs/heads/main"]) {
    try {
      return git("merge-base", "HEAD", ref).trim();
    } catch (error) {
      if (error.status !== 1 && error.status !== 128) throw error;
    }
  }
  return git("rev-parse", "HEAD").trim();
}

function* changedFiles(base) {
  const entries = git(
    ...diff,
    "--name-status",
    "-z",
    "--diff-filter=AMRT",
    base,
    "--",
  ).split("\0");
  for (let index = 0; entries[index];) {
    const status = entries[index++];
    const previous = entries[index++];
    const file = status.startsWith("R") ? entries[index++] : previous;
    if (status !== "R100") yield { file, previous };
  }
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z");
  for (const file of untracked.split("\0").filter(Boolean)) yield { file };
}

function authoredSource(file) {
  return (
    /^(?:src\/|scripts\/|lib\/|tests\/|[^/]+$)/.test(file) &&
    /\.(?:[cm]?[jt]s|[jt]sx|astro)$/.test(file) &&
    !/\.(?:min|generated)\./.test(file) &&
    !(
      /(?:\.d\.mts|\.mjs)$/.test(file) &&
      existsSync(root + file.replace(/(?:\.d\.mts|\.mjs)$/, ".mts"))
    )
  );
}

function changedLines(base, file, previous) {
  const paths = file === previous ? [file] : [previous, file];
  const patch = git(
    ...diff,
    "--unified=0",
    "--inter-hunk-context=0",
    base,
    "--",
    ...paths,
  );
  return [...patch.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)].map(
    ([, start, count = "1"]) => ({
      first: Number(start),
      last: Number(start) + Number(count) - 1,
    }),
  );
}

function* astroMarkupComments(node) {
  if (!node || typeof node !== "object") return;
  if (node.type === "AstroComment") yield node;
  for (const child of Object.values(node)) yield* astroMarkupComments(child);
}

async function sourceComments(file, source) {
  if (!file.endsWith(".astro")) {
    const { comments } = await parsers.typescript.parse(source, {
      filepath: file,
    });
    return comments.map(({ range: [start, end] }) => ({ start, end }));
  }

  const requireFromAstro = createRequire(import.meta.resolve("astro"));
  const { parse } = await import(
    pathToFileURL(requireFromAstro.resolve("@astrojs/compiler-rs"))
  );
  const { ast, diagnostics } = await parse(source);
  if (!ast)
    throw Error(diagnostics[0]?.text ?? "Astro could not parse this file.");
  return [...ast.comments, ...astroMarkupComments(ast.body)].sort(
    (a, b) => a.start - b.start,
  );
}

function commentProblem(comment) {
  const body = comment
    .replace(/^(?:\/\/|\/\*\*?|<!--)/, "")
    .replace(/(?:\*\/|-->)$/, "")
    .replace(/^\s*\* ?/gm, "")
    .trim();

  if (
    /^(?:@ts-(?:ignore|expect-error|nocheck)|(?:eslint|oxlint|biome|deno-lint)-ignore\b|(?:eslint|oxlint)-disable\b|biome-ignore(?:-all|-start|-end)?\b)/.test(
      body,
    )
  )
    return "Fix the underlying issue or encode the constraint in a type or test.";
  if (
    /^(?:SPDX-License-Identifier:|SPDX-FileCopyrightText:|Copyright\b|@license\b|@preserve\b)/.test(
      body,
    )
  )
    return;
  if (
    /^(?:prettier-ignore|@ts-check|@__PURE__|#__PURE__|@vite-ignore)$/.test(
      body,
    ) ||
    /^\/\/\/\s*<reference\s/.test(comment)
  )
    return;
  if (
    comment.startsWith("/**") &&
    /^(?:@(?:type|typedef|satisfies|callback|import)\s)|^@(?:param|returns)\s+\{[^}]+\}|^@public\s*$/m.test(
      body,
    )
  )
    return;
  if (/^External constraint \(https:\/\/[^\s)]+\)\s+\S/.test(body)) return;

  return "Remove the comment, clarify the code, or document the contract it carries.";
}

async function main() {
  const base = baseRevision(process.argv.slice(2));
  for (const { file, previous } of changedFiles(base)) {
    if (
      !authoredSource(file) ||
      !existsSync(root + file) ||
      !lstatSync(root + file).isFile()
    )
      continue;
    const lines = previous
      ? changedLines(base, file, previous)
      : [{ first: 1, last: Infinity }];
    if (!lines.some(({ first, last }) => first <= last)) continue;
    const source = readFileSync(root + file, "utf8");
    let comments;
    try {
      comments = await sourceComments(file, source);
    } catch (error) {
      throw Error(
        `${file} could not be parsed for no-comments. ${error.message}`,
      );
    }
    for (const { start, end } of comments) {
      const firstLine = source.slice(0, start).split("\n").length;
      const lastLine =
        firstLine + source.slice(start, end).split("\n").length - 1;
      const changed = lines.find(
        ({ first, last }) => first <= lastLine && last >= firstLine,
      );
      if (!changed) continue;
      const problem = commentProblem(source.slice(start, end));
      if (!problem) continue;
      console.error(
        `${file}:${Math.max(firstLine, changed.first)} [no-comments] ${problem}`,
      );
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(`no-comments: ${error.message}`);
  process.exitCode = 1;
});
