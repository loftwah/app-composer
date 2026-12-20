#!/usr/bin/env node
// Bounded, credential-free models.dev intelligence maintenance (#19).
//
// One conditional read per invocation. The command writes a compact state
// record, a retained last-known-good catalogue and an independently
// consumable summary under the chosen directories. It never schedules itself,
// calls a model, writes a GitHub issue or reads a credential.
//
// Exit codes:
//   0  a check ran, was deferred by backoff, or an outage was recorded
//   1  the command's own input or persisted state is unusable
import { createHash, randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { mkdirSync, statSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { recipe } from "../lib/get-ready/inspect.mjs";
import {
  FRESH_FOR_MS,
  MAX_ATTEMPTS,
  MAX_RESPONSE_BYTES,
  MODELS_DEV_URL,
  emptyState,
  modelsDevSummary,
  parseSnapshot,
  parseState,
  refreshModelsDev,
} from "../src/lib/models-dev-adapter.ts";

const workspace = fileURLToPath(new URL("../", import.meta.url));
const configPath = resolve(workspace, "config/models-dev.json");

function fail(message) {
  console.error(`models-intelligence: ${message}`);
  process.exit(1);
}
function readJson(path, optional = false) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    if (optional && error && error.code === "ENOENT") return null;
    throw error;
  }
}
function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  renameSync(temporary, path);
}

const config = readJson(configPath);
if (
  !config ||
  config.contract !== 1 ||
  !Array.isArray(config.selectedProviders) ||
  config.selectedProviders.some(
    (id) => typeof id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id),
  )
)
  fail("config/models-dev.json is missing or invalid.");
if (config.source?.url !== MODELS_DEV_URL)
  fail(`The configured source must stay ${MODELS_DEV_URL}.`);

let options;
try {
  const string = { type: "string" };
  options = parseArgs({options: {
    state: string, snapshot: string, publish: string, fixture: string,
    providers: string, attempts: string, now: string,
    "if-due": {type: "boolean"},
    reset: {type: "boolean"}, review: {type: "boolean"},
  }}).values;
} catch {
  fail("Check the command options. A fixture needs a local file path.");
}
const { fixture, reset, review } = options;
if (fixture !== undefined && !fixture.trim()) fail("Supply a fixture path.");
if (review && (reset || options.publish)) fail("A review cannot reset or publish a store.");
if (options["if-due"] && (review || reset)) fail("Use --if-due only for routine checks.");
const attempts = Number(options.attempts ?? MAX_ATTEMPTS);
if (!Number.isInteger(attempts) || attempts < 1 || attempts > MAX_ATTEMPTS)
  fail("Choose one to three attempts.");
const mode = fixture ? "fixture" : "live";
const output = resolve(workspace, "output/models-dev-intelligence", fixture ? "drill" : ".");
const statePath = resolve(options.state ?? `${output}/state.json`);
const snapshotPath = resolve(options.snapshot ?? `${output}/last-known-good.json`);
const summaryPath = resolve(options.publish ?? `${output}/summary.json`);
const destinations = new Set([statePath, snapshotPath, summaryPath]);
if (destinations.size !== 3 || (fixture && destinations.has(resolve(fixture))))
  fail("Keep the input, state, snapshot and summary in distinct files.");
const now = options.now === undefined ? undefined : Date.parse(options.now);
if (now !== undefined && !Number.isFinite(now)) fail("--now needs an ISO timestamp.");
if (now !== undefined && !fixture && !review) fail("Only a drill or review can use a supplied clock.");
const selected = options.providers
  ? options.providers.split(",").map((id) => id.trim()).filter(Boolean)
  : config.selectedProviders;
if (selected.some(id => !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)))
  fail("Invalid provider id.");
const checksum = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

let state;
let snapshot;
let sourceMode;
try {
  const stored = readJson(statePath, true);
  sourceMode = stored?.mode;
  if (sourceMode && !review && sourceMode !== mode) fail("Keep fixture and live records in separate stores.");
  if (fixture && stored && !sourceMode && !review)
    fail("This older store has no source mode. Start the fixture drill in a separate directory.");
  if (review && !stored) fail("No retained state to review.");
  state = reset ? emptyState(recipe) : parseState(stored ?? emptyState(recipe));
  const retained = reset ? null : readJson(snapshotPath, true);
  snapshot = retained ? parseSnapshot(retained) : null;
  if (state.recipe.id !== recipe.id || state.recipe.version !== recipe.version)
    fail("Recipe revision changed. Keep this record and check the new recipe in a separate store.");
  if (Boolean(state.lastSuccess) !== Boolean(snapshot) ||
      Boolean(state.upstream) !== Boolean(snapshot) ||
      (snapshot && (state.upstream.providers !== snapshot.providerCount ||
        state.upstream.models !== snapshot.modelCount ||
        (stored.snapshotSha256 && stored.snapshotSha256 !== checksum(snapshot)))))
    fail("The state and catalogue do not match. Restore the matching pair or use a separate store.");
} catch {
  fail("Cannot read the retained state or catalogue. Preserve both and check the store.");
}

function operatorReport(state, snapshot, sourceMode) {
  const change = state.lastMaterialChange;
  const counts = change?.materialByProvider;
  const incident = state.incidents[0] ?? null;
  const outage = state.outage;
  const next = !outage
    ? state.actions.length
      ? "Review changed prices, limits and removed models in lastMaterialChange before changing setup guidance."
      : "No active source outage. Recipe compatibility still needs a separate canary."
    : outage.signature === "schema-invalid"
      ? "Check the provider and model fields against validateModelsDev. Reproduce with a local fixture before retrying."
      : "Wait until nextAttemptAt before checking the source again. Keep the last validated catalogue.";
  return {
    mode: sourceMode ?? "unrecorded",
    lastAttempt: state.lastAttempt,
    scope: "models.dev catalogue metadata only",
    selectedProviders: selected.map(id => ({ id, retainedModels: snapshot?.providers[id] ? Object.keys(snapshot.providers[id].models).length : null })),
    lastMaterialChange: change && {
      at: change.at,
      byProvider: Object.fromEntries(selected.map(id => [id,
        counts ? (Object.hasOwn(counts, id) ? counts[id] : 0) : null])),
      samples: change.material.filter(entry => selected.includes(entry.provider)),
      truncated: change.counts.material > change.material.length,
    },
    affectedUsers: null,
    impact: "This check has no user telemetry. It cannot establish account access or deployment readiness.",
    incident: incident && {
      fingerprint: incident.fingerprint, signature: incident.signature, state: incident.state,
      occurrences: incident.occurrences, firstSeen: incident.firstSeen, lastSeen: incident.lastSeen,
      recoveredAt: incident.resolution?.at ?? null,
    },
    nextAttemptAt: outage?.nextAttemptAt ?? null,
    next,
    recipeChanged: false,
    recipeCheck: "node --test tests/readiness-canary.test.mjs",
  };
}

if (review) {
  const summary = modelsDevSummary(state, snapshot, selected, now);
  console.log(JSON.stringify({ ...summary, operator: operatorReport(state, snapshot, sourceMode) }, null, 2));
} else {
  await check();
}

async function check() {
  if (options["if-due"] && state.lastSuccess && !state.outage) {
    const checked = Date.parse(state.lastSuccess.at);
    const clock = now ?? Date.now();
    if (checked <= clock && clock < checked + FRESH_FOR_MS) {
      console.log(JSON.stringify({
        mode, outcome: "not-due", fetched: false, attempts: 0, modelCalls: 0, issuesWritten: 0,
        checkedAt: state.lastSuccess.at, dueAt: new Date(checked + FRESH_FOR_MS).toISOString(),
        operator: operatorReport(state, snapshot, mode),
      }, null, 2));
      return;
    }
  }
  if (fixture) {
    try {
      const file = statSync(fixture);
      if (!file.isFile() || file.size > MAX_RESPONSE_BYTES) fail("Expected a bounded fixture file.");
    } catch { fail("Cannot read the fixture. No check was made."); }
  }
  const fetcher = fixture
    ? async () => {
        const body = readFileSync(resolve(fixture));
        return new Response(body, {
          status: 200,
          headers: {
            "content-type": "application/json",
            "content-length": String(body.byteLength),
          },
        });
      }
    : undefined;

  const result = await refreshModelsDev({
    state,
    previous: snapshot,
    ...(fetcher ? { fetcher } : {}),
    ...(now === undefined ? {} : { now }),
    attempts,
  });
  if (reset && !result.snapshot) fail("The reset candidate failed. Existing records were left intact.");
  if (result.snapshot) {
    snapshot = result.snapshot;
    writeJson(snapshotPath, result.snapshot);
  }
  writeJson(statePath, { ...result.state, mode, snapshotSha256: snapshot ? checksum(snapshot) : null });
  const operator = operatorReport(result.state, snapshot, mode);
  const summary = { ...modelsDevSummary(result.state, snapshot, selected, now), operator };
  writeJson(summaryPath, summary);

  const report = {
    mode,
    operator,
    outcome: result.outcome,
    fetched: result.fetched,
    detail: result.detail,
    freshness: summary.freshness,
    checkedAt: result.state.lastSuccess?.at ?? null,
    changedAt: result.state.lastChange?.at ?? null,
    materialChangedAt: result.state.lastMaterialChange?.at ?? null,
    upstream: result.state.upstream,
    changes: result.changes?.counts ?? null,
    openIncidents: result.state.incidents.filter((incident) => incident.state === "open").length,
    proposedActions: result.state.actions.length,
    backoffUntil: result.state.outage?.nextAttemptAt ?? null,
    modelCalls: 0,
    issuesWritten: 0,
    limits: { bytes: MAX_RESPONSE_BYTES, attempts },
    recipe: result.state.recipe,
  };
  console.log(JSON.stringify(report, null, 2));
}
