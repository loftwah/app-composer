// Offline conformance oracle. No case imports, audio, time-dependent input or network.
import assert from "node:assert/strict";
import { actions, agentAction, applyAction, caseReceipt, reopenCase, reportFor, roles, scenarios, startCase } from "../../src/lib/tinnitus-care.mjs";
import { scenarios as notes } from "../../src/lib/tinnitus-lab.mjs";

// Keep the expected sequences independent of nextAction and its table.
// A leading ! means the event must be recorded without advancing the case.
const sequences = {
  standard: "request book agree check revise review",
  cancelled: "request book cancel !agree rebook agree check revise review",
  ambiguous: "request flag !guess clarify book agree check revise review",
  withdrawn: "request book withdraw !forward proceed agree check revise review",
  missing: "request book agree check revise no-reply !assume unknown",
};
const owners = {
  Patient: ["request", "check", "withdraw"],
  Clinic: ["book", "agree", "revise", "cancel", "rebook", "flag", "guess", "clarify", "forward", "proceed", "no-reply"],
  Reviewer: ["review", "assume", "unknown"],
};

export function evaluate() {
  assert.deepEqual(Object.keys(scenarios).sort(), Object.keys(sequences).sort());
  assert.deepEqual(roles, Object.keys(owners));
  assert.deepEqual(Object.keys(actions).sort(), Object.values(owners).flat().sort());
  let refusals = 0;
  let states = 0;
  const rows = [];
  for (const [scenario, path] of Object.entries(sequences)) {
    let state = startCase(scenario);
    const sequence = path.split(" ");
    for (let i = 0; i <= sequence.length; i++) {
      const receipt = caseReceipt(state);
      assert.deepEqual(receipt, {
        schema: "tinnitus-care-rehearsal/1", fictional: true, scenario,
        actions: sequence.slice(0, i).map((entry) => entry.replace(/^!/, "")),
      });
      assert.deepEqual(reopenCase(receipt), state);
      assert.equal(reportFor(state, "Reviewer").point, undefined);
      const visible = i > 0 && !receipt.actions.includes("withdraw") &&
        (scenario !== "ambiguous" || receipt.actions.includes("clarify"));
      assert.deepEqual(reportFor(state, "Clinic").point,
        visible ? { ear: "Left", frequency: "4 kHz", reading: "35 dB HL" } : undefined);
      states++;
      for (const [role, ids] of Object.entries(owners)) {
        for (const id of ids) {
          for (const other of roles.filter((candidate) => candidate !== role)) {
            assert.equal(applyAction(state, id, other), state);
            refusals++;
          }
        }
      }
      if (i === sequence.length) {
        assert.equal(agentAction(state), null);
        assert.equal(state.phase, 6);
        break;
      }
      const token = sequence[i];
      const id = token.replace(/^!/, "");
      assert.equal(agentAction(state), id);
      const role = roles.find((role) => owners[role].includes(id));
      const next = applyAction(state, id, role);
      assert.notEqual(next, state);
      const denied = token.startsWith("!");
      assert.equal(next.events.at(-1).result, denied ? "denied" : "accepted");
      if (denied) assert.deepEqual({ ...next, events: state.events }, state);
      state = next;
    }
    rows.push({scenario, path, count: state.events.length,
      denied: state.events.filter((event) => event.result === "denied").length,
      missing: state.events.at(-1).id === "unknown"});
  }
  return { rows, refusals, states };
}

export function dashboard() {
  const { rows, refusals, states } = evaluate();
  const missing = notes.flatMap((item) => item.diary).filter((entry) => entry === null).length;
  const total = notes.reduce((sum, item) => sum + item.diary.length, 0);
  return [
    "# Synthetic rehearsal dashboard",
    "",
    "Version 1 · Fictional fixtures only · [Public exercise](https://composer.loftwah.com/tinnitus-lab/care/) · [Study design](study-design.md)",
    "",
    "## Six-week handoff",
    "",
    "All " + rows.length + " scripted paths reached review. The " + rows.reduce((sum, r) => sum + r.denied, 0) + " challenged actions were blocked. A missing outcome counts as unknown even when the handoff is complete.",
    "",
    "| Case | Steps | Blocked | Outcome available |",
    "| --- | ---: | ---: | --- |",
    ...rows.map((r) => "| " + r.scenario + " | " + r.count + " | " + r.denied + " | " + (r.missing ? "**Unknown**" : "Fictional report") + " |"),
    "",
    "Every prefix including the initial and final states reopened exactly (" + states + "/" + states + "). Both incorrect roles were refused for every action at every prefix (" + refusals + "/" + refusals + "). The reviewer saw no report point. Clinic access matched the fictional consent and verification state at each prefix.",
    "",
    "## Daily activity across three visits",
    "",
    "| Fictional priority | First visit | Second visit | Third visit |",
    "| --- | --- | --- | --- |",
    ...notes.map((item) => "| " + [item.priority, ...item.diary.map((v) => v ?? "**No entry**")].join(" | ") + " |"),
    "",
    missing + " of " + total + " entries are missing. No score is assigned to a blank. These fixed cases cannot estimate treatment effects, clinical reliability or population rates.",
    "",
    "## Replay keys",
    "",
    "An exclamation mark identifies an attempted action that must be refused.",
    "",
    ...rows.map((r) => "- **" + r.scenario + "** · `" + r.path + "`"),
    "",
    "Run `node labs/tinnitus-care/evaluate.mjs` from the repository root to reproduce this page. [Evaluation limits and prior failures](evaluation.md).",
    "",
  ].join("\n");
}

if (import.meta.main) process.stdout.write(dashboard());
