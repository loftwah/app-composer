// Inspect a trusted local checkout. No package scripts or build hooks run.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

export function coverage(directory) {
  const cwd = resolve(directory);
  const git = (...args) =>
    execFileSync("git", ["-c", "core.fsmonitor=false", ...args], {
      cwd,
      encoding: "utf8",
    });
  if (git("rev-parse", "--show-prefix").trim())
    throw Error("Select the repository root");
  const revision = git("rev-parse", "HEAD").trim();
  const files = git("ls-files", "-z").split("\0").filter(Boolean);
  const inputs = files.filter(
    (name) =>
      /^(src|lib|public|site|worker|edge)\/.*\.[cm]?[jt]sx?$/.test(name) &&
      !/\.d\.[cm]?ts$/.test(name),
  );
  const strict = new Set();
  const configs = {};
  for (const name of files.filter((name) =>
    /^tsconfig(\.[^/]+)?\.json$/.test(name),
  )) {
    const path = resolve(cwd, name);
    const parsed = ts.getParsedCommandLineOfConfigFile(
      path,
      {},
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic(d) {
          throw Error(String(d.messageText));
        },
      },
    );
    if (parsed.errors.length) {
      configs[name] = { errors: parsed.errors.map((d) => d.code) };
      continue;
    }
    const options = parsed.options;
    configs[name] = {
      strict: Boolean(options.strict),
      checkJs: Boolean(options.checkJs),
      roots: parsed.fileNames.length,
    };
    if (!options.strict || options.noCheck) continue;
    for (const file of parsed.fileNames) {
      if (options.checkJs || /\.[cm]?tsx?$/.test(file))
        strict.add(resolve(file));
    }
  }
  const outside = [],
    suppressed = [],
    missingImports = [];
  for (const name of inputs) {
    const path = resolve(cwd, name);
    const source = readFileSync(path, "utf8");
    if (!strict.has(path)) outside.push(name);
    if (/^\s*\/\/\s*@ts-nocheck\b/m.test(source)) suppressed.push(name);
    if (!/\.[cm]?jsx?$/.test(name)) continue;
    const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
    for (const stmt of tree.statements) {
      if (!(ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)))
        continue;
      const spec = stmt.moduleSpecifier?.text;
      if (!spec || !/^\.\.?\/.*\.[cm]?js$/.test(spec)) continue;
      // Check the requested runtime bytes. A declaration file can mask their absence.
      if (!ts.sys.fileExists(resolve(path, "..", spec)))
        missingImports.push({ name, spec });
    }
  }
  return {
    revision,
    dirty: Boolean(git("status", "--porcelain")),
    configs,
    inputs: inputs.length,
    outside,
    suppressed,
    missingImports,
  };
}

if (import.meta.main) {
  console.log(JSON.stringify(coverage(process.argv[2] ?? "."), null, 2));
}
