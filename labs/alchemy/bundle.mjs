import { WorkerBundle } from "@alchemy.run/cloudflare/Workers/Sources/Rolldown";
import { NodeServices } from "@effect/platform-node";
import { Effect } from "effect";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const probe = process.argv[2] === "--emdash";
const bundle = await Effect.runPromise(
  Effect.gen(function* () {
    const engine = yield* WorkerBundle;
    return yield* engine.build({
      main: probe ? "./emdash.ts" : "./worker.ts",
      id: "Review",
      compatibility: {
        date: "2026-10-13",
        flags: probe
          ? [
              "nodejs_compat",
              "new_module_registry",
              "global_fetch_strictly_public",
              "temporal",
            ]
          : ["new_module_registry"],
      },
      stack: { name: "DraftQueue", stage: "local-test" },
      entry: { kind: "external" },
    });
  }).pipe(Effect.provide(NodeServices.layer)),
);
if (probe) {
  const entry = String(bundle.files[0].content);
  for (const name of [
    "virtual:astro:app",
    "virtual:astro-cloudflare:config",
    "virtual:emdash/room-engine",
  ])
    assert(entry.includes('"' + name + '"'));
} else {
  writeFileSync("alchemy-built.mjs", bundle.files[0].content);
}
