import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import ts from "typescript";
import { missedTypeProbes } from "../scripts/source-coverage.mjs";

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
  const probes = new Set(config.fileNames.map((path) => resolve(path)));
  const required = new Set(
    [
      "lib/delivery/owner-email.mjs",
      "src/lib/access-boundary.mjs",
      "src/lib/access-subject-bindings.mjs",
      "src/lib/public-pages.mjs",
      "src/lib/inspection-report.mjs",
      "src/lib/init-resume.mjs",
      "src/lib/migration-pair.mjs",
      "src/lib/noticeboard-deployment.mjs",
      "src/lib/noticeboard.mjs",
      "src/lib/resend-delivery.mjs",
      "src/lib/benchmark-media.mjs",
      "src/lib/composer-priority-agreement.mjs",
      "src/lib/build-recipe.mjs",
      "src/lib/cloudflare-recipe.mjs",
      "src/lib/device-support.mjs",
      "src/lib/project-direction.mjs",
      "src/lib/reference-evidence.mjs",
      "src/lib/spec.mjs",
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
  assert.deepEqual(missedTypeProbes(config, probes), []);
});
