// Inspect a trusted local checkout. No package scripts or build hooks run.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

// Ask the compiler for the exact assignment diagnostic, never just an error count.
export function missedTypeProbes(config, roots) {
  if (!roots.size) return [];
  const host = ts.createCompilerHost(config.options);
  const read = host.readFile;
  host.readFile = (path) => {
    const text = read(path);
    if (text === undefined || !roots.has(resolve(path))) return text;
    const annotation = /\.[cm]?jsx?$/.test(path)
      ? "/** @type {number} */\n"
      : "";
    const type = annotation ? "" : ": number";
    return (
      text +
      "\n{\n" +
      annotation +
      "const __composerProbe" +
      type +
      ' = "bad";\n}'
    );
  };
  const program = ts.createProgram(config.fileNames, config.options, host);
  return [...roots].filter((path) => {
    const source = program.getSourceFile(path);
    return (
      !source ||
      !program
        .getSemanticDiagnostics(source)
        .some(
          (d) =>
            d.code === 2322 &&
            d.start === source.text.lastIndexOf("__composerProbe"),
        )
    );
  });
}

export function coverage(directory, { probe = false } = {}) {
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
      noCheck: Boolean(options.noCheck),
      roots: parsed.fileNames.length,
    };
    if (!options.strict || options.noCheck) continue;
    const roots = new Set();
    for (const file of parsed.fileNames) {
      if (options.checkJs || /\.[cm]?tsx?$/.test(file))
        roots.add(resolve(file));
    }
    for (const file of roots) strict.add(file);
    if (probe) {
      const tracked = new Map(
        inputs
          .map((file) => [resolve(cwd, file), file])
          .filter(([file]) => roots.has(file)),
      );
      const missed = missedTypeProbes(parsed, new Set(tracked.keys()));
      configs[name].probe = {
        detected: tracked.size - missed.length,
        missed: missed.map((file) => tracked.get(file)),
      };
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
  const args = process.argv.slice(2);
  const paths = args.filter((arg) => arg !== "--probe");
  if (
    paths.length > 1 ||
    paths.some((arg) => arg.startsWith("-")) ||
    args.length - paths.length > 1
  )
    throw Error("Usage: node scripts/source-coverage.mjs [checkout] [--probe]");
  console.log(
    JSON.stringify(
      coverage(paths[0] ?? ".", { probe: args.includes("--probe") }),
      null,
      2,
    ),
  );
}
