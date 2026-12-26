// Isolated creator, agent and review decisions. No authority beyond the temporary database.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setup, who, ws } from "../../../tests/helpers/ordinary-project.mjs";
import { openLocalDatabase } from "../../../scripts/lib/agent-proposal-local-db.mjs";
import {
  checkSource,
  inspectSource,
} from "../../../scripts/lib/agent-source.mjs";
import {
  prepareAgentHandoff,
  reviewAgentProposal,
} from "../../../src/lib/agent-proposals.ts";
import { validateSpec } from "../../../src/lib/spec.mjs";

const path = resolve(process.argv[2]);
const report = JSON.parse(readFileSync(join(path, "receipt.json")));
const root = mkdtempSync(join(tmpdir(), "fork-proposal-"));
const dbPath = join(root, "creator.db");
const client = new Client({ name: "event-remix", version: "1.0.0" });
const read = (name) =>
  validateSpec(JSON.parse(readFileSync(join(path, name + ".json"))));
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert(!result.isError, name);
  return JSON.parse(result.content[0].text);
}
let d;
try {
  const { grant, token, now } = await setup(dbPath);
  d = openLocalDatabase(dbPath);
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        "scripts/agent-proposal-mcp.mjs",
        "--db",
        dbPath,
        "--grant",
        grant,
        "--workspace",
        ws,
        "--repo-root",
        root,
      ],
      env: { COMPOSER_AGENT_TOKEN: token },
      stderr: "pipe",
    }),
  );
  const { environment } = await call("agent_capabilities");
  const actor = { id: who.id, name: who.name };
  for (const name of ["left", "right"]) {
    const candidate = read(name);
    const { result, sha, diff } = report.results.find(
      (r) => r.kind === "sim" && r.name === name,
    );
    const filename = name + ".json";
    const source = { kind: "local-path", path: filename };
    const file = join(root, filename);
    writeFileSync(file, JSON.stringify(candidate));
    const { briefing } = await call("agent_brief", {
      evidence: [
        {
          id: "event-title",
          kind: "observation",
          source: filename,
          environment: environment.id,
          observedAt: now,
          summary: `Event handoff ${sha} to ${result} changes the title to ${candidate.config.title}.`,
        },
      ],
    });
    const input = {
      briefing: briefing.id,
      source,
      evidence: ["event-title"],
      risk: "low",
      change: {
        kind: "actions",
        summary: "Give the event guestbook a recognisable title.",
        actions: [{ op: "edit", target: "event.json", detail: diff }],
      },
    };
    const { proposal } = await call("agent_submit", input);
    assert.equal((await call("agent_submit", input)).deduplicated, true);
    const stored = inspectSource(source, root, now);
    const review = {
      workspace: ws,
      proposal: proposal.id,
      actor,
      environment: environment.id,
      expectedDigest: proposal.digest,
    };
    const selected = name === "right";
    const { view } = await reviewAgentProposal(
      d.db,
      {
        ...review,
        action: "review",
        expectedVersion: proposal.version,
        decision: selected ? "accept" : "reject",
        reason: selected
          ? "Includes both the day and the venue."
          : "The venue alone omits the day.",
      },
      { now, sourceCheck: checkSource(stored, root, now) },
    );
    assert.equal(view.state, selected ? "accepted" : "rejected");
    assert.equal(view.execution, "not-performed");
    console.log(name, view.state, view.digest);
    if (!selected) continue;
    const handoff = () =>
      prepareAgentHandoff(
        d.db,
        { ...review, action: "handoff" },
        { now, sourceCheck: checkSource(stored, root, now) },
      );
    writeFileSync(file, JSON.stringify(read("left")));
    await assert.rejects(handoff, { code: "SOURCE_STALE" });
    writeFileSync(file, JSON.stringify(candidate));
    const { artifact } = await handoff();
    assert.equal(artifact.digest, proposal.digest);
    assert.equal(artifact.execution, "not-performed");
    console.log(
      "Changed source refused. Exact selection prepared without execution.",
      artifact.digest,
    );
  }
} finally {
  await client.close();
  d?.close();
  rmSync(root, { recursive: true, force: true });
}
