// Inspect a trusted local checkout. No package scripts or build hooks run.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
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
    missingImports = [],
    syntaxErrors = [];
  for (const name of inputs) {
    const path = resolve(cwd, name);
    const source = readFileSync(path, "utf8");
    if (!strict.has(path)) outside.push(name);
    if (/^\s*\/\/\s*@ts-nocheck\b/m.test(source)) suppressed.push(name);
    if (!/\.[cm]?jsx?$/.test(name)) continue;
    const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
    for (const error of tree.parseDiagnostics) {
      syntaxErrors.push({ name, code: error.code, offset: error.start });
    }
    function check(spec) {
      if (typeof spec !== "string" || !/^\.\.?\/.*\.[cm]?js$/.test(spec))
        return;
      // A sibling declaration alone cannot satisfy a runtime import.
      if (!ts.sys.fileExists(resolve(path, "..", spec)))
        missingImports.push({ name, spec });
    }
    function visit(node) {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length &&
        ts.isStringLiteralLike(node.arguments[0])
      )
        check(node.arguments[0].text);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    for (const stmt of tree.statements) {
      if (!(ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)))
        continue;
      check(stmt.moduleSpecifier?.text);
    }
  }
  const pkgFile = resolve(cwd, "package.json");
  const pkg = existsSync(pkgFile)
    ? JSON.parse(readFileSync(pkgFile, "utf8"))
    : {};
  const steps = [
    "dev",
    "check:types",
    "lint",
    "format:check",
    "test",
    "build",
    "check",
    "deploy",
  ];
  return {
    revision,
    dirty: Boolean(git("status", "--porcelain")),
    configs,
    inputs: inputs.length,
    outside,
    suppressed,
    missingImports,
    syntaxErrors,
    tooling: {
      packageManager: pkg.packageManager ?? null,
      node: pkg.engines?.node ?? null,
      trackedLock: files.includes("pnpm-lock.yaml"),
      missingScripts: steps.filter(
        (key) =>
          typeof pkg.scripts?.[key] !== "string" || !pkg.scripts[key].trim(),
      ),
    },
  };
}

if (import.meta.main) {
  console.log(JSON.stringify(coverage(process.argv[2] ?? "."), null, 2));
}
