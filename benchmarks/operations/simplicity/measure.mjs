import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import ts from "typescript";

const load = createRequire(resolve(process.argv[2], "package.json"));
const { Linter } = load("eslint");
const parser = load("@typescript-eslint/parser");
const plugin = load("@typescript-eslint/eslint-plugin");
const config = {
  files: ["**/*.ts"],
  languageOptions: { parser },
  plugins: { "@typescript-eslint": plugin },
};
const linter = new Linter();
function lint(source, rules) {
  return linter
    .verify(source, { ...config, rules }, { filename: "case.ts" })
    .map((r) => ({ line: r.line, rule: r.ruleId, message: r.message }));
}
const rules = {
  "@typescript-eslint/no-explicit-any": "error",
  "@typescript-eslint/no-non-null-assertion": "error",
  complexity: ["error", 10],
  "max-depth": ["error", 3],
  "max-params": ["error", 4],
};
const read = (root, ref, path) =>
  execFileSync("git", ["-C", root, "show", ref + ":" + path], {
    encoding: "utf8",
  });
function measure(label, source) {
  const lines = source
    .split("\n")
    .filter((l) => l.trim() && !l.trim().startsWith("//"));
  const complexity = lint(source, { complexity: ["error", 0] }).map((r) => ({
    line: r.line,
    paths: Number(r.message.match(/complexity of (\d+)/)[1]),
  }));
  const counts = complexity.map((c) => c.paths).sort((a, b) => a - b);
  const js = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2024,
      removeComments: true,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  return {
    label,
    lines: lines.length,
    gzip: gzipSync(js).length,
    decisions: counts.reduce((n, c) => n + c - 1, 0),
    complexity,
    p95: counts[Math.ceil(0.95 * counts.length) - 1],
    max: counts.at(-1),
    lint: lint(source, rules),
  };
}
const file = "src/lib/share-calendar-agenda.ts";
const results = ["91708e93", "296d7ef0"].map((ref) =>
  measure(ref, read(".", ref, file)),
);
for (const ref of ["d2d3e0ee", "96b839a2"]) {
  results.push(
    measure(ref, read(process.argv[3], ref, "src/browser/navigation.ts")),
  );
}
const fixtures = [
  ["ordinary", 'function first(xs: string[]) { return xs[0] ?? ""; }', true],
  ["unchecked", "function first(xs: string[]) { return xs[0]!; }", false],
  ["escape", "function first(xs: any) { return xs[0]; }", false],
  [
    "growth",
    'type State = "held" | "sent"; function label(s: State):string { switch(s){case "held":return "Wait";} }',
    false,
  ],
];
const options = {
  noEmit: true,
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  noImplicitReturns: true,
  noFallthroughCasesInSwitch: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  types: [],
  skipLibCheck: true,
};
function check(source) {
  const host = ts.createCompilerHost(options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (path, ...args) =>
    path === "case.ts"
      ? ts.createSourceFile(path, source, ts.ScriptTarget.Latest)
      : original(path, ...args);
  const program = ts.createProgram(["case.ts"], options, host);
  return ts.getPreEmitDiagnostics(program).map((d) => d.code);
}
let lintMs = 0,
  tsMs = 0;
const samples = fixtures.map(([label, source, good]) => {
  const t = performance.now();
  const findings = lint(source, rules);
  const u = performance.now();
  const diagnostics = check(source);
  lintMs += u - t;
  tsMs += performance.now() - u;
  assert.equal(!findings.length && !diagnostics.length, good);
  return { label, findings, diagnostics };
});
assert.deepEqual(
  check(
    fixtures[3][1].replace(
      'case "held":',
      'case "sent":return "Sent";case "held":',
    ),
  ),
  [],
);
console.log(JSON.stringify({ results, samples, lintMs, tsMs }, null, 2));
