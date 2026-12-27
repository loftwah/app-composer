// Read Git objects only. Never import a module or run a smoke script from Port.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const revision = "37138276ba02d8eb59a52bf57aaefc6a02bd24a1";
const digest = (item) =>
  createHash("sha256").update(JSON.stringify(item)).digest("hex");
function shapeMetadata(text) {
  const file = ts.createSourceFile("shape.ts", text, ts.ScriptTarget.Latest);
  assert.equal(file.parseDiagnostics.length, 0);
  const value = (node) => {
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (
      node.kind === ts.SyntaxKind.TrueKeyword ||
      node.kind === ts.SyntaxKind.FalseKeyword
    )
      return node.kind === ts.SyntaxKind.TrueKeyword;
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(value);
    if (ts.isObjectLiteralExpression(node))
      return Object.fromEntries(
        node.properties
          .filter((p) =>
            [
              "slug",
              "name",
              "stage",
              "install",
              "status",
              "parts",
              "label",
              "limits",
            ].includes(p.name?.text),
          )
          .map((p) => {
            assert.ok(ts.isPropertyAssignment(p));
            return [p.name.text, value(p.initializer)];
          }),
      );
    throw Error("Expected literal shape metadata " + ts.SyntaxKind[node.kind]);
  };
  const shape = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => s.declarationList.declarations)
    .find((d) => d.name.text === "SHAPE");
  return value(shape.initializer);
}
function project(r) {
  const {
    slug,
    seats,
    model,
    aiUsd,
    projectedInfraUsd,
    containerSeconds,
    makespanMs,
    fleetMetrics,
    sweep,
    trials,
  } = r;
  return {
    slug,
    seats,
    model,
    aiUsd,
    projectedInfraUsd,
    containerSeconds,
    makespanMs,
    fleetMetrics,
    sweep: { leftovers: sweep.leftovers, errors: sweep.errors },
    trials: trials.map(
      ({
        seat,
        task,
        passed,
        hiddenPassed,
        hiddenTotal,
        visiblePassed,
        visibleTotal,
        usd,
        tokens,
        elapsedMs,
      }) => ({
        seat,
        task,
        passed,
        hiddenPassed,
        hiddenTotal,
        visiblePassed,
        visibleTotal,
        usd,
        tokens,
        elapsedMs,
      }),
    ),
    fullRecordSha256: digest(r),
  };
}

export function extract(path) {
  const git = (...args) =>
    execFileSync("git", ["--no-replace-objects", "-C", path, ...args], {
      encoding: "utf8",
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
    });
  const read = (file) => git("cat-file", "blob", revision + ":" + file);
  const files = new Map(
    git("ls-tree", "-r", revision)
      .trim()
      .split("\n")
      .map((line) => {
        const [metadata, file] = line.split("\t");
        return [file, metadata.split(" ")[2]];
      }),
  );
  const fleetPath = "proof/fleet-search/report.json",
    tierPath = "proof/tiered-pull/report.json";
  assert.equal(
    files.get(fleetPath),
    "3a599589957983933819b2894882e8950eb194ac",
  );
  assert.equal(files.get(tierPath), "795ef3011562bfe88f3e2a4ef892be95980e9c05");
  assert.equal(
    read("LICENSE"),
    readFileSync(new URL("./LICENSE", import.meta.url), "utf8"),
  );
  const fleet = JSON.parse(read(fleetPath)),
    tier = JSON.parse(read(tierPath));
  const shapes = [...files.keys()]
    .filter((f) => /^shapes\/[^/]+\/shape\.ts$/.test(f))
    .map((file) => {
      const { slug, name, parts, stage, install, limits } = shapeMetadata(
        read(file),
      );
      assert.equal(file, "shapes/" + slug + "/shape.ts");
      const deployment = files.get("shapes/" + slug + "/alchemy.run.ts");
      assert.ok(deployment);
      const receipt = "proof/shapes/" + slug + ".json";
      let smoke = null;
      if (files.has(receipt)) {
        const r = JSON.parse(read(receipt));
        assert.equal(r.slug, slug);
        assert.deepEqual(r.sweep.errors, {});
        assert.deepEqual(r.sweep.leftovers, {});
        smoke = {
          blob: files.get(receipt),
          steps: [r.up, r.smoke, r.down].map(({ at, ok }) => ({ at, ok })),
          proved: r.smoke.tail.some((t) => t.startsWith("PROVED ")),
          errors: 0,
          leftovers: 0,
        };
      }
      return {
        slug,
        name,
        stage,
        install: install.status,
        parts: parts.map((p) => p.label),
        limits,
        metadata: files.get(file),
        deployment,
        smoke,
      };
    });
  const {
    passed,
    answer,
    escalatedSeats,
    containerCommands,
    containerSeconds,
    sweep,
  } = tier.escalation;
  return {
    version: "port-receipt/1",
    repository: "https://github.com/acoyfellow/port",
    revision,
    licence: "MIT",
    blobs: { fleet: files.get(fleetPath), tiered: files.get(tierPath) },
    model: fleet.model,
    unpricedTurns: fleet.spend.orchestrator.unpricedTurns,
    shapes,
    runs: fleet.runs.map(project),
    summaries: fleet.summaries,
    tiered: project(tier.runs.find((r) => r.seats === 10)),
    escalation: {
      passed,
      answer,
      escalatedSeats,
      containerCommands,
      containerSeconds,
      errors: sweep.errors,
      leftovers: sweep.leftovers,
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert.ok(process.argv[2], "Supply the path to a local Port clone");
  const imported = extract(process.argv[2]);
  assert.deepEqual(
    imported,
    JSON.parse(
      readFileSync(new URL("./imported.json", import.meta.url), "utf8"),
    ),
  );
  console.log("Matched the pinned Port receipts and shape inventory.");
}
