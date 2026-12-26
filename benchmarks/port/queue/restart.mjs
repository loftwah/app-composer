import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { queue, claim, settle, submit, reconcile } from "./model.mjs";

// This child exits with one active lease, a paid failure and queued work.
// The next child has no in-memory state from its predecessor.
const db = new DatabaseSync(process.argv[2]);
const jobs = [
  { tenant: "east", id: "one" },
  { tenant: "west", id: "one" },
];
try {
  if (process.argv[3] === "save") {
    const q = queue({ width: 1 });
    for (const j of jobs) submit(q, j);
    assert.ok(settle(q, claim(q, 0), 1, 4, "retry"));
    const active = claim(q, 1);
    assert.equal(active.tenant, "west");
    db.exec("CREATE TABLE checkpoint (snapshot TEXT NOT NULL)");
    db.prepare("INSERT INTO checkpoint VALUES (?)").run(JSON.stringify(q));
  } else {
    const q = JSON.parse(
      db.prepare("SELECT snapshot FROM checkpoint").get().snapshot,
    );
    assert.deepEqual([q.held, q.spent, q.serial], [10, 4, 2]);
    assert.equal(submit(q, jobs[0]), false);
    assert.equal(claim(q, 2), null);
    const stale = q.jobs[1].lease;
    assert.equal(settle(q, stale, 21, 0, "passed"), false);
    assert.ok(settle(q, stale, 21, 0, "expired"));
    assert.ok(settle(q, claim(q, 21), 22, 3, "passed"));
    const retry = claim(q, 22);
    assert.equal(retry.tenant, stale.tenant);
    assert.equal(settle(q, stale, 23, 1, "passed"), false);
    assert.ok(settle(q, retry, 23, 2, "passed"));
    assert.equal(reconcile(q, jobs).passed, 2);
    assert.equal(q.spent, 19);
    console.log(
      JSON.stringify({
        jobs: 2,
        attempts: q.serial,
        held: q.held,
        credits: q.spent,
      }),
    );
  }
} finally {
  db.close();
}
