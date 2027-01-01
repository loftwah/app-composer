import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

test("no-comments checks the current diff with the language parsers", (t) => {
  const repo = mkdtempSync(join(tmpdir(), "composer-comment-test-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", args, { cwd: repo, stdio: "pipe" });
  const write = (file, text) => writeFileSync(join(repo, file), text + "\n");
  const lint = (...args) =>
    spawnSync(process.execPath, ["scripts/lint-comments.mjs", ...args], {
      cwd: repo,
      encoding: "utf8",
    });

  git("init", "--initial-branch=main");
  git("config", "user.name", "Comment lint fixture");
  git("config", "user.email", "fixture@example.invalid");
  mkdirSync(join(repo, "scripts"));
  mkdirSync(join(repo, "src"));
  copyFileSync(
    new URL("../scripts/lint-comments.mjs", import.meta.url),
    join(repo, "scripts/lint-comments.mjs"),
  );
  symlinkSync(
    fileURLToPath(new URL("../node_modules", import.meta.url)),
    join(repo, "node_modules"),
    "dir",
  );
  write(".gitignore", "node_modules/\nsrc/ignored.ts");

  const legacy = [
    "// Old comment",
    "export const attempts = 2;",
    "export const defaultResponseTimeoutSeconds = 10;",
    "export const defaultConnectionTimeoutSeconds = 7;",
  ];
  const [legacyComment, , ...unchanged] = legacy;
  write("src/legacy.ts", legacy.join("\n"));
  const hunk = [
    'export function demo(mode = " +877 @@") {',
    "  const result = mode.trim();",
    "  return result;",
    "}",
  ];
  write("src/hunk.ts", hunk.join("\n"));
  git("add", ".");
  git("-c", "commit.gpgsign=false", "commit", "-m", "Fixture baseline");

  git("switch", "-c", "change");
  git("mv", "src/legacy.ts", "src/renamed file.ts");
  write(
    "src/renamed file.ts",
    [legacyComment, "export const attempts = 3;", ...unchanged].join("\n"),
  );
  write("src/ignored.ts", "// Ignored fixture");
  write(
    "src/panel.tsx",
    [
      "// SPDX-License-Identifier: MIT",
      "/**",
      " * Returns the panel for the app.",
      " * @public",
      " */",
      "export const Panel = () => <p>https://example.invalid literal // text</p>;",
      'export const markers = ["// text", `/* template */`, /https?:\\/\\//];',
      "// External constraint (https://example.invalid/spec) The response starts with a byte-order mark.",
      "// prettier-ignore",
      "export const flags = [1,  2];",
    ].join("\n"),
  );
  write(
    "src/notes.astro",
    [
      "---",
      'const title = "✅ https://example.invalid";',
      "---",
      "<p>{title} // visible text</p>",
      "<script>",
      'const url = "https://example.invalid";',
      "</script>",
    ].join("\n"),
  );

  write(
    "src/typed.mjs",
    "/** @param {string} value @returns {number} */\nexport const size = value => value.length;",
  );
  const clean = lint();
  assert.equal(clean.status, 0, clean.stderr);

  const astro = "src/notes.astro";
  const notes = [
    "---",
    'const title = "✅ https://example.invalid"; // Copy the title',
    "---",
    "<p>{title}<!-- Render the title --></p>",
    "<script>",
    "// Set the script marker",
    "customElements.get('test-panel');",
    "</script>",
  ];
  write(astro, notes.join("\n"));
  write(
    "src/actions.ts",
    [
      "/*",
      " * Call the action.",
      " */",
      "export const action = () => 1;",
      "// @ts-expect-error intentional",
      "action('fixture');",
    ].join("\n"),
  );
  git("add", "src/actions.ts");
  git("-c", "commit.gpgsign=false", "commit", "-m", "Fixture branch");
  write(
    "src/renamed file.ts",
    ["// Updated old comment", "export const attempts = 3;", ...unchanged].join(
      "\n",
    ),
  );

  hunk.splice(2, 0, "  // Return the result");
  write("src/hunk.ts", hunk.join("\n"));

  const violations = lint("--base", "main");
  assert.equal(violations.status, 1);
  const locations = violations.stderr
    .trim()
    .split("\n")
    .map((line) => line.split(" [no-comments]")[0]);
  assert.deepEqual(locations.sort(), [
    "src/actions.ts:1",
    "src/actions.ts:5",
    "src/hunk.ts:3",
    "src/notes.astro:2",
    "src/notes.astro:4",
    "src/notes.astro:6",
    "src/renamed file.ts:1",
  ]);
  assert.match(violations.stderr, /Fix the underlying issue/);
});
