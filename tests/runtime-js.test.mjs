import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import ts from "typescript";

test("strict checks reach the Worker and browser implementations behind declaration files", () => {
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve("tsconfig.runtime-js.json"),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic(error) {
        assert.fail(String(error.messageText));
      },
    },
  );
  assert.deepEqual(config.errors, []);
  assert(
    config.options.checkJs &&
      config.options.strict &&
      config.options.noEmit &&
      !config.options.noCheck,
  );
  const host = ts.createCompilerHost(config.options);
  const read = host.readFile;
  const probes = new Set(config.fileNames.map((path) => resolve(path)));
  const required = new Set(
    [
      "src/lib/public-pages.mjs",
      "src/lib/inspection-report.mjs",
      "src/lib/init-resume.mjs",
      "src/lib/spin-dining.mjs",
      "src/lib/spin-presets.mjs",
      "src/lib/spin-order.mjs",
      "src/lib/spin-order-file.mjs",
      "src/lib/spin-protocol.mjs",
      "src/lib/spin-archive.mjs",
      "src/browser/spin-files.mjs",
      "src/browser/spin-kept.mjs",
      "src/browser/spin-order-files.mjs",
      "src/browser/spin-skins.mjs",
      "src/browser/spin-winner-art.mjs",
    ].map((path) => resolve(path)),
  );
  for (const path of required) assert(probes.has(path), path);
  host.readFile = (path) => {
    const text = read(path);
    return probes.has(resolve(path))
      ? text + '\n/** @type {number} */\nconst wrongType = "bad";'
      : text;
  };
  const program = ts.createProgram(config.fileNames, config.options, host);
  for (const path of probes) {
    const source = program.getSourceFile(path);
    assert(source, path);
    assert(
      program.getSemanticDiagnostics(source).some((d) => d.code === 2322 && d.start === source.text.lastIndexOf("wrongType")),
      path,
    );
  }
});
