// Captured app-owned finite form source. No remote setup, fetch or app import.
import ts from "typescript";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, lstatSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url)),
  mode = process.argv[2];
if (!["--check", "--write"].includes(mode))
  throw Error("Use --check or --write.");
const distributions = [
  "enquiry-calendar.js",
  "enquiry-model.js",
  "enquiry-model-validator.js",
  "browser/enquiry-form.js",
];
const destinations = new Map(
  distributions.map((name) => [name, root + "public/brand/enquiries/" + name]),
);
const expectedSources = new Set([
  ...distributions.map(
    (name) => "src/enquiries/" + name.replace(/\.js$/, ".ts"),
  ),
  "public/brand/enquiries/enquiry-form.css",
]);
const capture = JSON.parse(
  readFileSync(root + "docs/private-enquiries-assets.json", "utf8"),
);
if (
  capture.schema !== "composer.enquiry-assets/1" ||
  capture.repository !== "https://github.com/loftwah/app-composer-guestbook" ||
  !/^[a-f0-9]{40}$/.test(capture.commit) ||
  capture.copies.length !== expectedSources.size
)
  throw Error("Expected the reviewed Guestbook enquiry capture.");
for (const { local, sha256 } of capture.copies) {
  if (!expectedSources.delete(local))
    throw Error("Unexpected enquiry source path.");
  const actual = createHash("sha256")
    .update(readFileSync(root + local))
    .digest("hex");
  if (actual !== sha256) throw Error("Guestbook source mismatch: " + local);
}
const config = ts.readConfigFile(
  root + "tsconfig.enquiries.json",
  ts.sys.readFile,
);
if (config.error)
  throw Error("The finite enquiry compiler configuration is invalid.");
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root),
  outputs = [];
const program = ts.createProgram(parsed.fileNames, parsed.options),
  emit = program.emit(undefined, (path, bytes) =>
    outputs.push({ path, bytes }),
  );
const diagnostics = [
  ...parsed.errors,
  ...ts.getPreEmitDiagnostics(program),
  ...emit.diagnostics,
];
if (diagnostics.length)
  throw Error(
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (path) => path,
      getCurrentDirectory: () => root,
      getNewLine: () => "\n",
    }),
  );
const plan = [];
for (const { path, bytes } of outputs) {
  const relative = path.split("/dist/enquiries/")[1],
    target = destinations.get(relative);
  if (!target) throw Error("Unexpected enquiry output: " + path);
  const expected =
    "// Generated from checked TypeScript; edit src/enquiries. MIT.\n" + bytes;
  // Refuse linked destinations before any output is written.
  let parent = root;
  for (const component of target.slice(root.length).split("/")) {
    parent += component;
    const stat = lstatSync(parent);
    if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile()))
      throw Error("Linked or unsupported enquiry output: " + relative);
    parent += "/";
  }
  plan.push({ target, expected, relative });
  destinations.delete(relative);
}
if (destinations.size) throw Error("Missing finite enquiry output.");
for (const { target, expected, relative } of plan) {
  if (mode === "--write") writeFileSync(target, expected);
  else if (readFileSync(target, "utf8") !== expected)
    throw Error("Stale enquiry asset: " + relative);
}
console.log(
  "4 app-owned enquiry distributions " +
    (mode === "--write" ? "written." : "match."),
);
