import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import ts from "typescript";
import { missedTypeProbes } from "../scripts/source-coverage.mjs";

function checkedRoots(name) {
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve(name),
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
  assert.deepEqual(missedTypeProbes(config, probes), []);
  return probes;
}

test("the downloadable project check catches injected errors with Node types", () => {
  const probes = checkedRoots("tsconfig.node-js.json");
  assert(probes.has(resolve("public/downloads/project-quality.mjs")));
  assert(probes.has(resolve("public/resources/v1/examples/exercise.mjs")));
  assert(probes.has(resolve("public/resources/v1/examples/event-handler.mjs")));
  assert(probes.has(resolve("public/resources/v1/examples/guarded-pipeline.mjs")));
});

test("strict checks reach the Worker and browser implementations behind declaration files", () => {
  const probes = checkedRoots("tsconfig.runtime-js.json");
  const required = new Set(
    [
      "benchmarks/depot-fit/policy.mjs",
      "src/lib/depot-field-guide.mjs",
      "lib/delivery/owner-email.mjs",
      "lib/get-ready/inspect.mjs",
      "lib/get-ready/platform.mjs",
      "lib/get-ready/report.mjs",
      "lib/get-ready/state.mjs",
      "src/lib/access-boundary.mjs",
      "src/lib/access-subject-bindings.mjs",
      "src/lib/identity-kit.mjs",
      "src/scripts/identity-kit.mjs",
      "src/lib/public-pages.mjs",
      "src/lib/inspection-report.mjs",
      "src/lib/init-resume.mjs",
      "src/lib/migration-pair.mjs",
      "src/lib/noticeboard-deployment.mjs",
      "src/lib/noticeboard.mjs",
      "src/lib/resend-delivery.mjs",
      "src/lib/benchmark-input.mjs",
      "src/lib/benchmark-media.mjs",
      "src/lib/model-inventory.mjs",
      "src/lib/studio-job-evidence.mjs",
      "src/lib/composer-priority-agreement.mjs",
      "src/lib/build-recipe.mjs",
      "src/lib/cloudflare-recipe.mjs",
      "src/lib/device-support.mjs",
      "src/lib/project-direction.mjs",
      "src/lib/reference-evidence.mjs",
      "src/lib/spec.mjs",
      "src/lib/init-recommendations.mjs",
      "src/lib/media-capability.mjs",
      "src/lib/media-capability-runtime.mjs",
      "src/lib/tutorial-quick-start.mjs",
      "src/lib/seo-pilot.mjs",
      "src/lib/seo-workbench.mjs",
      "src/scripts/studio/studio-data.js",
      "src/scripts/studio/studio-motion.js",
      "src/lib/tekz-nine.mjs",
      "src/lib/spin-dining.mjs",
      "src/lib/spin-presets.mjs",
      "src/lib/spin-order.mjs",
      "src/lib/spin-order-file.mjs",
      "src/lib/spin-protocol.mjs",
      "src/lib/spin-archive.mjs",
      "src/browser/spin-dining.mjs",
      "src/browser/spin-files.mjs",
      "src/browser/spin-kept.mjs",
      "src/browser/spin-order-files.mjs",
      "src/browser/spin-order.mjs",
      "src/browser/spin-party.mjs",
      "src/browser/spin-slots.mjs",
      "src/browser/spin-wheel.mjs",
      "src/browser/spin-skins.mjs",
      "src/browser/spin-winner-art.mjs",
      "src/lib/tinnitus-care-demo.mjs",
      "src/lib/tinnitus-care.mjs",
      "src/lib/tide-pool/loop.mjs",
      "src/lib/tide-pool/player.mjs",
    ].map((path) => resolve(path)),
  );
  for (const path of required) assert(probes.has(path), path);
});
