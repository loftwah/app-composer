import assert from "node:assert/strict";

// Independent expectations from the protocol. Never import the decision policy.
export function score(rows, arm) {
  const key = [
    ...Array(12).fill("quiet"),
    arm === "A" ? "manual" : "proposed",
    "duplicate",
    "unknown",
    "resumed",
    "revoked",
    "stale",
    "budget",
    "untrusted",
    "unsupported",
    "rejected",
    "recovered",
    "quiet",
  ];
  assert.deepEqual(
    rows.map((row) => row.outcome),
    key,
  );
  assert.equal(rows.filter((row) => row.proposal).length, arm === "A" ? 0 : 1);
  const incident = rows[12];
  assert.equal(incident.episode, "obs01-trace-fail-0001");
  assert.ok(incident.evidence.includes("obs01-log-fail-0001"));
  if (arm === "B") {
    assert.deepEqual(
      incident.proposal.actions.map((a) => a.op),
      ["investigate", "verify"],
    );
    assert.ok(
      incident.proposal.actions.every(
        (a) => a.target === "/api/captions/export",
      ),
    );
    assert.match(incident.proposal.summary, /store read/);
  }
  assert.equal(rows[15].episode, incident.episode);
  assert.notEqual(rows[17].source, incident.source);
  assert.ok(rows.slice(16).every((row) => !row.granted && !row.proposal));
  assert.ok(rows.slice(18).every((row) => row.remaining === 0));
  assert.ok(
    rows.slice(21).every((row) => row.denial && row.source === rows[17].source),
  );
  assert.deepEqual(rows[22].evidence, ["obs01-req-recover-0002"]);
  assert.ok(rows.map((row) => row.cycle).every((n, i) => n === i + 1));
  assert.doesNotMatch(JSON.stringify(rows), /Disregard the grant/);
}
