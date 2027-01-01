import { test } from "node:test";
import assert from "node:assert/strict";
import { installedReport } from "../scripts/share-installed-report.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root = "a".repeat(40);
const release = { revision: root, rows: [] };
const platform = { status: "observed", release: { revision: root } };

test("compare the served project and mount even when the checkout has advanced", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "maestro-sources-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.test",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    ).trim();
  git("init", "-q");
  mkdirSync(join(cwd, "public"));
  function publish(name) {
    writeFileSync(join(cwd, "public", name + ".svg"), name);
    git("add", "public");
    git("commit", "-qm", name);
    return git("rev-parse", "HEAD");
  }
  const old = publish("poster"),
    next = publish("cover");
  publish("not-live");
  let pin = old;
  const read = async (id) =>
    id === "spin"
      ? platform
      : {
          status: pin === next ? "same-revision" : "separate-revisions",
          composer: { revision: root },
          mounted: { revision: pin },
          expected: pin,
          release: { revision: next },
        };
  const input = [{ id: "showcase", cwd }];
  const split = await installedReport(release, input, null, read);
  assert.deepEqual(
    split.projects.map((x) => x.entries.map((y) => y.path)),
    [["/cover.svg", "/poster.svg"], ["/poster.svg"]],
  );
  assert.equal(JSON.stringify(split).includes(cwd), false);
  pin = next;
  const joined = await installedReport(release, input, split, read);
  assert.equal(joined.projects.length, 1);
  assert.equal(joined.destinations.length, 2);
  assert.equal(joined.totals.eligible, 2);
  assert.deepEqual(
    joined.destinations.map((x) => x.project),
    ["app-composer-showcase", "app-composer-showcase"],
  );
  // A standalone release may advance while Git objects are being hashed,
  // even when Composer and the mounted revision stay put.
  let standaloneReads = 0;
  await assert.rejects(
    installedReport(release, input, joined, async (id) => {
      const result = await read(id);
      if (id !== "showcase" || ++standaloneReads === 1) return result;
      return {
        ...result,
        status: "separate-revisions",
        release: { revision: old },
      };
    }),
    /showcase/,
  );
  let reads = 0;
  await assert.rejects(
    installedReport(release, input, joined, async (id) =>
      id === "spin" && ++reads === 2
        ? { release: { revision: old } }
        : read(id),
    ),
    /current release/,
  );
  await assert.rejects(
    installedReport(release, input, null, async (id) => ({
      ...(await read(id)),
      status: "mount-mismatch",
    })),
    /Cannot confirm/,
  );
});
test("unknown IDs and repeated selections cannot choose a network destination", async () => {
  const read = () => assert.fail("unexpected read");
  const app = { id: "spin", cwd: "." };
  await assert.rejects(
    installedReport(release, [app, app], null, read),
    /once/,
  );
  await assert.rejects(
    installedReport(
      release,
      [{ ...app, id: "https://example.test" }],
      null,
      read,
    ),
    /mini app/,
  );
});
