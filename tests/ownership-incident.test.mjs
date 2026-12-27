import test from "node:test";
import assert from "node:assert/strict";
import { incidentContacts } from "../src/lib/ownership-incident.ts";

function workspace() {
  const service = (id, dependencies = []) => ({
    id,
    app: id,
    state: "ready",
    status: "current",
    version: 1,
    environment: "production",
    account: "private-account",
    source: "resource",
    assignment: {
      primary: "casey",
      deputy: "jo",
      team: "Events",
      dependencies,
      uncertainty: "The event feed still needs checking.",
      escalation: "Event desk",
    },
    history: [{ reason: "private-notes" }],
  });
  return {
    members: [
      { id: "jo", name: "Jo" },
      { id: "casey", name: "Casey" },
    ],
    services: [
      service("page", ["book"]),
      service("book", ["media"]),
      service("media"),
      service("other", ["media"]),
      service("wall", ["page"]),
    ],
  };
}

test("trace dependencies and possible impact without crossing from a supplier to its other customers", () => {
  const rows = incidentContacts(workspace(), "book");
  assert.deepEqual(
    rows.map((r) => r.id),
    ["book", "media", "page", "wall"],
  );
  assert.equal(rows[1].relation, "Check this dependency");
  assert.equal(rows[2].relation, "Check for impact");
  assert.equal(rows[3].owner, "Casey");
  assert.equal(rows[3].deputy, "Jo");
  assert.match(rows[1].review, /feed/);
  assert.doesNotMatch(
    JSON.stringify(rows),
    /private-account|private-notes|other/,
  );
});

test("cycles terminate, gaps remain visible and a removed contact cannot be used", () => {
  const catalogue = workspace();
  catalogue.services[2].assignment.dependencies = ["book", "missing"];
  catalogue.services[0].status = "conflict";
  catalogue.services[1].assignment.deputy = "removed";
  const rows = incidentContacts(catalogue, "book");
  assert.equal(rows.filter((row) => row.id === "book").length, 1);
  assert.equal(
    rows.find((row) => row.id === "media").relation,
    "Mutual dependency",
  );
  assert.ok(rows.some((row) => row.relation === "Missing dependency"));
  for (const id of ["book", "page"]) {
    const row = rows.find((row) => row.id === id);
    assert.match(row.review, /Review ownership/);
    assert.equal(row.owner, undefined);
    assert.equal(row.escalation, undefined);
  }
  assert.throws(() => incidentContacts(catalogue, "outside"), /Refresh/);
  catalogue.services.push(catalogue.services[0]);
  assert.throws(() => incidentContacts(catalogue, "page"), /Refresh/);
});
