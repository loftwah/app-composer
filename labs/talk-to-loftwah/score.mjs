// Local only. Pipe one JSON file on stdin. No audio or transcripts are required.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function check(valid) {
  if (!valid) throw new Error("Invalid voice trial. Check the local scoring guide.");
}

function fields(obj, names) {
  check(obj && typeof obj === "object" && !Array.isArray(obj));
  check(Object.keys(obj).length === names.length && names.every(name => Object.hasOwn(obj, name)));
}

function latency(samples) {
  samples.sort((a, b) => a - b);
  const rank = p => samples[Math.ceil(samples.length * p) - 1] ?? null;
  return { samples: samples.length, p50Ms: rank(0.5), p95Ms: rank(0.95) };
}

export function score(trial) {
  fields(trial, ["kind", "sessions"]);
  const { kind, sessions } = trial;
  check(["fixture", "human-audio"].includes(kind) && Array.isArray(sessions) && sessions.length > 0);
  const ids = new Set();
  const ordinary = [], interruptions = [], model = [];
  let completed = 0, correct = 0, checked = 0, credits = 0, missingCost = 0, unanswered = 0;
  for (const session of sessions) {
    fields(session, ["id", "completed", "sources", "credits", "turns"]);
    check(Number.isSafeInteger(session.id) && session.id > 0 && !ids.has(session.id));
    ids.add(session.id);
    check(typeof session.completed === "boolean" && Array.isArray(session.sources) && Array.isArray(session.turns));
    if (session.completed) completed++;
    if (session.credits === null) missingCost++;
    else {
      check(Number.isFinite(session.credits) && session.credits >= 0);
      credits += session.credits;
      check(Number.isFinite(credits));
    }
    for (const value of session.sources) {
      check(typeof value === "boolean");
      checked++;
      if (value) correct++;
    }
    for (const turn of session.turns) {
      fields(turn, ["interruption", "audibleMs", "modelMs"]);
      check(typeof turn.interruption === "boolean");
      for (const ms of [turn.audibleMs, turn.modelMs]) check(ms === null || (Number.isFinite(ms) && ms >= 0));
      if (turn.audibleMs === null) unanswered++;
      else (turn.interruption ? interruptions : ordinary).push(turn.audibleMs);
      if (turn.modelMs !== null) model.push(turn.modelMs);
    }
  }
  return { kind, sessions: ids.size, completed, completionRate: completed / ids.size,
    correct, checked, sourceAccuracy: checked ? correct / checked : null,
    missingCost, creditsPerSuccess: !missingCost && completed ? credits / completed : null,
    ordinary: latency(ordinary), interruptions: latency(interruptions), modelOnly: latency(model), unanswered };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(score(JSON.parse(readFileSync(0, "utf8"))), null, 2));
  } catch {
    console.error("Invalid input. Check the local scoring guide.");
    process.exitCode = 1;
  }
}
