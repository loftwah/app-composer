// A local source export for a reviewed visitor book. Never push or provision.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  statSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import {
  bookEdition,
  bookSource,
  readBooks,
} from "../src/lib/guestbook-remix.ts";

function git(cwd, ...args) {
  return execFileSync(
    "git",
    ["--no-replace-objects", "-c", "core.hooksPath=/dev/null", ...args],
    {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 32 * 1024 * 1024,
      env: {
        PATH: process.env.PATH,
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_NO_LAZY_FETCH: "1",
        GIT_ALLOW_PROTOCOL: "",
        GIT_TERMINAL_PROMPT: "0",
      },
    },
  );
}

export function remix(file, checkout, target) {
  if (!file || !checkout || !target)
    throw Error(
      "Supply a saved visitor book, its source checkout and a new folder.",
    );
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 120000)
    throw Error("Choose one small visitor book JSON file.");
  const data = JSON.parse(readFileSync(file, "utf8"));
  const [{ settings }] = readBooks(data);
  if (!isDeepStrictEqual(data, bookEdition(settings)))
    throw Error("Download one closed visitor book from the remix page.");
  const source = realpathSync(checkout);
  const { commit, repository, manifestDigest } = bookSource;
  const manifest = JSON.parse(
    git(source, "show", commit + ":app.manifest.json").toString(),
  );
  const digest =
    "sha256:" +
    createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
  if (
    manifest.id !== "guestbook" ||
    manifest.repository !== repository ||
    digest !== manifestDigest
  )
    throw Error("The reviewed guestbook source is unavailable.");
  const files = ["src", "migrations", "LICENSE", "app.manifest.json"];
  const archive = git(source, "archive", "--format=tar", commit, ...files);
  const output = resolve(target);
  mkdirSync(output, { mode: 0o700 });
  try {
    execFileSync("tar", ["-xf", "-", "-C", output], {
      input: archive,
      stdio: ["pipe", "ignore", "pipe"],
    });
    const path = join(output, "src/app.ts");
    const original = readFileSync(path, "utf8");
    const start = original.indexOf("const defaults = {");
    const end = original.indexOf("\n};", start);
    if (
      start < 0 ||
      end < 0 ||
      !original.slice(start, end).includes("...guestDefaults,")
    )
      throw Error("Review the new defaults in this source version.");
    const defaults = [
      "const defaults = {",
      "  ...guestDefaults,",
      ...Object.entries(settings).map(
        ([key, value]) => "  " + key + ": " + JSON.stringify(value) + ",",
      ),
    ].join("\n");
    writeFileSync(
      path,
      original.slice(0, start) + defaults + original.slice(end),
    );
    writeFileSync(
      join(output, "UPSTREAM.json"),
      JSON.stringify(
        {
          ...bookSource,
          license: "MIT",
          scope: "Local source only. No installation or release permission.",
        },
        null,
        2,
      ) + "\n",
      { flag: "wx" },
    );
    writeFileSync(
      join(output, "README.md"),
      [
        "# Your visitor book",
        "",
        "Based on [" +
          repository +
          "](" +
          repository +
          "/tree/" +
          commit +
          "). Keep LICENSE and UPSTREAM.json with the source. The manifest describes the original contract.",
        "",
        "The new defaults live in src/app.ts. Guest contributions start closed. An existing database can override defaults.",
        "",
        "This local source copy contains the handlers and migrations. It omits accounts, credentials, stored records, media, brand assets and deployment configuration. Supply your own artwork and review all external links before hosting.",
        "",
        "Run git rev-parse HEAD for the output revision. Keep this commit to undo later edits. No remote is connected.",
        "",
      ].join("\n"),
      { flag: "wx" },
    );
    git(output, "init", "--quiet", "--initial-branch=main");
    git(output, "add", "--", ...files, "UPSTREAM.json", "README.md");
    git(
      output,
      "-c",
      "user.name=Local visitor book",
      "-c",
      "user.email=local@example.invalid",
      "commit",
      "--quiet",
      "-m",
      "Adapt the visitor book from " + commit,
    );
    return {
      repository,
      base: commit,
      output: git(output, "rev-parse", "HEAD").toString().trim(),
      deployed: false,
    };
  } catch (error) {
    rmSync(output, { recursive: true, force: true });
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (process.argv.length !== 5) throw Error();
    console.log(JSON.stringify(remix(...process.argv.slice(2)), null, 2));
  } catch (e) {
    console.error(
      e.code === "EEXIST"
        ? "Choose a new folder. The existing folder is unchanged."
        : "Could not create a local edition. Use a fresh visitor-book.stack.json from /studio, the complete reviewed Guestbook checkout and a new directory. No deployment was attempted.",
    );
    process.exitCode = 1;
  }
}
