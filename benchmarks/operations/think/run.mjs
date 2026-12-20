import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MessageChannel } from "node:worker_threads";
import { bundle, computer } from "../computer/adapter.mjs";
import { withHandoffs } from "../computer/handoff.mjs";
const root = fileURLToPath(new URL(".", import.meta.url));
const script = await bundle(resolve(process.argv[2]), join(root, "worker.mjs"));
const expected = {
  confirmed: ["release@3"],
  unverified: ["changes@8", "deployment@2"],
  blocked: ["test@5"],
};
const config = {
  projects: ["release-a", "release-b"],
  path: "benchmarks/operations/think/evidence.json",
  app: "release-review",
  summary: "Explain this release's verified status.",
  change: {
    kind: "actions",
    summary: "Save one private release draft.",
    actions: [
      {
        op: "create",
        target: "draft.json",
        detail: "Group the four source references by evidence status.",
      },
    ],
  },
};
function disk(cwd) {
  return {
    call(id, input) {
      return new Promise((res, rej) => {
        const child = execFile(
          process.execPath,
          [join(root, "disk.mjs")],
          { cwd, timeout: 6000, env: {} },
          (e, out) => {
            if (e) return rej(e);
            try {
              res({ data: JSON.parse(out) });
            } catch (error) {
              rej(error);
            }
          },
        );
        child.stdin.end(JSON.stringify(input));
      });
    },
    async close() {},
  };
}
const cases = ["normal", "disconnect", "restart", "lost-ack", "cancel"];
for (const backend of [disk, computer])
  await withHandoffs(async (jobs) => {
    const base = await mkdtemp(join(tmpdir(), "brief-check-"));
    let client;
    try {
      client = await backend(base, script);
      for (const [index, job] of jobs.entries()) {
        for (const scenario of cases) {
          const id = job.job + "-" + scenario;
          async function request(operation, workspace = job.workspace) {
            await job.authorise(workspace);
            const { data, replies, streams } = await client.call(id, {
              id,
              operation,
              slow: scenario === "disconnect",
              evidence:
                operation === "start" ? JSON.parse(job.source) : undefined,
            });
            if (replies !== undefined) {
              assert(replies <= 1);
              assert(streams <= 1);
              if (data.state === "finished" || data.state === "cancelled")
                assert.equal(streams, data.calls);
              if (data.state === "finished") assert.equal(replies, 1);
              if (data.state === "cancelled") assert.equal(replies, 0);
            }
            return data;
          }
          for (const op of ["read", "finish", "cancel"])
            await assert.rejects(request(op, jobs[1 - index].workspace), {
              code: "PROPOSAL_NOT_FOUND",
            });
          const start = performance.now();
          assert.equal(await request("start"), "ready");
          let recovery;
          if (scenario === "restart") {
            recovery = performance.now();
            await client.close();
            client = null;
            client = await backend(base, script);
            assert.equal((await request("read")).state, "ready");
          }
          if (scenario === "disconnect") {
            const { port1, port2 } = new MessageChannel();
            let delivered = false;
            port2.once("message", () => {
              delivered = true;
            });
            const inflight = new Promise((resolve, reject) => {
              port1.once("message", (operation) =>
                request(operation).then((result) => {
                  port1.postMessage(result);
                  resolve();
                }, reject),
              );
              port2.postMessage("finish");
            });
            try {
              let observed;
              for (let i = 0; i < 12; i++) {
                await new Promise((r) => setTimeout(r, 15));
                observed = await request("read");
                if (observed.state !== "ready") break;
              }
              port2.close();
              recovery = performance.now();
              assert.equal(observed.state, "generating");
            } finally {
              port2.close();
              await inflight.finally(() => port1.close());
            }
            assert.equal(delivered, false);
          } else {
            if (scenario === "cancel") await request("cancel");
            await request("finish");
            if (scenario === "lost-ack") {
              recovery = performance.now();
              const persisted = await request("read");
              assert.deepEqual(await request("finish"), persisted);
            }
          }
          const saved = await request("read");
          assert.equal(saved.id, id);
          assert.deepEqual(saved.evidence, JSON.parse(job.source));
          const cancelled = scenario === "cancel";
          assert.equal(saved.state, cancelled ? "cancelled" : "finished");
          assert.equal(saved.calls, cancelled ? 0 : 1);
          assert.deepEqual(saved.draft, cancelled ? undefined : expected);
          console.log(
            JSON.stringify({
              backend: backend === disk ? "disk" : "think",
              scenario,
              id,
              state: saved.state,
              ms: Math.round(performance.now() - start),
              recoveryMs: recovery
                ? Math.round(performance.now() - recovery)
                : null,
              calls: saved.calls,
            }),
          );
        }
        await job.revoke();
        await assert.rejects(job.authorise(job.workspace), {
          code: "GRANT_REVOKED",
        });
      }
    } finally {
      try {
        await client?.close();
      } finally {
        await rm(base, { recursive: true, force: true });
      }
    }
  }, config);
