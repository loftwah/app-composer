import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { bundle, computer } from "./adapter.mjs";
import task from "./task.mjs";
import { withHandoffs } from "./handoff.mjs";

const sha = (value) => createHash("sha256").update(value).digest("hex");
const elapsed = (start) => Math.round((performance.now() - start) * 100) / 100;
const setup = performance.now();
const code = await bundle(resolve(process.argv[2]));
console.log({ bundleBytes: Buffer.byteLength(code), bundleMs: elapsed(setup) });

async function disk(dir) {
  return {
    async call(job, input) {
      const root = join(dir, job);
      if (input.operation === "initialise")
        await mkdir(root, { recursive: true });
      return task({ ...input, root });
    },
    async close() {},
  };
}

await withHandoffs(async (jobs) => {
  for (const [index, job] of jobs.entries()) {
    const expected = JSON.parse(job.source);
    let baseline;
    for (const backend of [disk, computer]) {
      const base = await mkdtemp(join(tmpdir(), "owned-replay-"));
      let client;
      try {
        const start = performance.now();
        client = await backend(base, code);
        // Both execution paths accept one edit at a time. The losing caller must
        // check the persisted revision after the winner, including after restart.
        let tail = Promise.resolve();
        let transfers = 0;
        const call = (
          operation,
          options = {},
          workspace = job.workspace,
          signal,
        ) => {
          const next = tail.then(async () => {
            await job.authorise(workspace);
            signal?.throwIfAborted();
            const input = { operation, job: job.job, ...options };
            transfers += Buffer.byteLength(JSON.stringify(input));
            const output = await client.call(job.job, input);
            transfers += Buffer.byteLength(JSON.stringify(output));
            return output;
          });
          tail = next.catch(() => {});
          return next;
        };
        assert.equal(await call("initialise", { source: job.source }), "ready");
        const cold = elapsed(start);
        const check = async (revision) => {
          const { current, binary, document, source } = await call("export");
          assert.equal(source, job.source);
          assert.equal(document, JSON.stringify(current));
          const expectedDoc = {
            revision,
            job: job.job,
            sourceHash: sha(job.source),
            id: expected.id,
            description: expected.description,
            checks: expected.checks.map((c) => c.module + "::" + c.id),
          };
          assert.deepEqual(current, expectedDoc);
          assert.equal(
            Buffer.from(binary).toString("hex"),
            sha(JSON.stringify(current)),
          );
          return { text: sha(document), binary: sha(Buffer.from(binary)) };
        };
        const input = { sourceHash: sha(job.source), expected: 0 };
        const save = performance.now();
        assert.equal(await call("edit", input), "saved");
        const firstHash = await check(1);
        const first = elapsed(save);
        const warmStart = performance.now();
        assert.equal(await call("edit", { ...input, expected: 1 }), "saved");
        const outputHash = await check(2);
        const warm = elapsed(warmStart);
        const result = await Promise.all([
          call("edit", { ...input, expected: 2 }),
          call("edit", { ...input, expected: 2 }),
        ]);
        assert.deepEqual(result, ["saved", "conflict"]);
        const before = await check(3);
        for (const op of ["export", "edit"])
          await assert.rejects(
            call(op, { ...input, expected: 3 }, jobs[1 - index].workspace),
            { code: "PROPOSAL_NOT_FOUND" },
          );
        const cancel = AbortSignal.abort();
        await assert.rejects(
          call("edit", { ...input, expected: 3 }, job.workspace, cancel),
          { name: "AbortError" },
        );
        if (backend === computer) assert.equal(await call("egress"), "denied");
        const payload = JSON.stringify(await call("export"));
        let cancelled = false;
        const reader = new ReadableStream({
          start(controller) {
            controller.enqueue(payload.slice(0, 20));
            controller.enqueue(payload.slice(20));
          },
          cancel() {
            cancelled = true;
          },
        }).getReader();
        const { value } = await reader.read();
        await reader.cancel();
        assert(cancelled);
        assert.throws(() => JSON.parse(value));
        assert.deepEqual(await check(3), before);
        // Deliberately discard the write acknowledgement. Read before retrying.
        await call("edit", { ...input, expected: 3 })
          .then(() => {
            throw Error("lost acknowledgement");
          })
          .catch((e) => assert.equal(e.message, "lost acknowledgement"));
        await client.close();
        client = null;
        const resume = performance.now();
        client = await backend(base, code);
        const lastHash = await check(4);
        const hashes = { firstHash, outputHash, before, lastHash };
        if (backend === disk) baseline = hashes;
        else assert.deepEqual(hashes, baseline);
        console.log(
          JSON.stringify({
            backend: backend.name,
            id: expected.id,
            job: job.job,
            cold,
            first,
            warm,
            reconnect: elapsed(resume),
            transfers,
            source: sha(job.source),
            ...hashes,
          }),
        );
      } finally {
        try {
          await client?.close();
        } finally {
          await rm(base, { recursive: true, force: true });
        }
      }
    }
  }
});
