import { closeSync, openSync, readSync } from "node:fs";
import { actions, agentAction, applyAction, caseReceipt, nextAction, reopenCase, reportFor, roles, scenarios, stages, startCase } from "../../src/lib/tinnitus-care.mjs";

const [command, value, action, file] = process.argv.slice(2);

function loadReceipt(path) {
  if (!path) throw new Error("Provide a saved fictional replay.");
  const handle = openSync(path, "r");
  const bytes = Buffer.alloc(4097);
  let length = 0;
  try {
    while (length < bytes.length) {
      const read = readSync(handle, bytes, length, bytes.length - length, null);
      if (!read) break;
      length += read;
    }
  } finally {
    closeSync(handle);
  }
  if (length > 4096) throw new Error("Replay exceeds 4 KiB.");
  let receipt;
  try {
    receipt = JSON.parse(bytes.toString("utf8", 0, length));
  } catch {
    throw new Error("Invalid fictional replay.");
  }
  const state = reopenCase(receipt);
  if (!state) throw new Error("Invalid fictional replay.");
  return state;
}

function inspect(state, role) {
  if (!roles.includes(role)) throw new Error("Choose Patient, Clinic or Reviewer.");
  const next = nextAction(state);
  const probe = state.challenge === "open" ? agentAction(state) : null;
  return {
    fictional: true,
    role,
    phase: stages[state.phase],
    record: reportFor(state, role),
    offered: [next, probe !== next ? probe : null]
      .filter((id) => id && actions[id][0] === role)
      .map((id) => ({ action: id, label: actions[id][1] })),
  };
}

try {
  let result;
  switch (command) {
    case "start":
      if (!Object.hasOwn(scenarios, value ?? "")) throw new Error("Choose a scenario from the README.");
      result = caseReceipt(startCase(value));
      break;
    case "inspect":
      result = inspect(loadReceipt(action), value);
      break;
    case "act": {
      const state = loadReceipt(file);
      const next = applyAction(state, action, value);
      if (next === state) throw new Error("Action unavailable for this role and stage.");
      result = { event: next.events.at(-1), receipt: caseReceipt(next) };
      break;
    }
    default:
      throw new Error("Use start CASE, inspect ROLE REPLAY, or act ROLE ACTION REPLAY.");
  }
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : "Rehearsal failed.") + "\n");
  process.exitCode = 1;
}
