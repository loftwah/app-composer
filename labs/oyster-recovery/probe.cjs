async function verifySaves() {
  const fs = require("node:fs"),
    assert = require("node:assert/strict"),
    { DatabaseSync } = require("node:sqlite");
  const mountPoint = "/lab/demo";
  const { vfs } = await createNodeVirtualFileSystem();
  const shim = await mountShim({ vfs, mountPoint });
  const f = mountPoint + "/original.txt",
    sql = mountPoint + "/journal.db";
  const digest = (b) =>
    require("node:crypto").createHash("sha256").update(b).digest("hex");
  async function verify(path, stage) {
    const result = await shim.reconcileNow({ commandRanAt: 0 });
    assert.equal(result.unsavedFiles.total + result.unplacedFiles.total, 0);
    const actual = vfs.readFileSync(path),
      expected = fs.readFileSync(path);
    assert.equal(digest(actual), digest(expected));
    console.log(stage, actual.length, digest(actual));
  }
  try {
    console.log(process.version, fs.statfsSync(mountPoint).type.toString(16));
    fs.writeFileSync(f, "0042");
    fs.utimesSync(f, 1700000000, 1700000000);
    await verify(f, "original");
    for (let i = 0; i < 10; i++) {
      fs.writeFileSync(f, String(1000 + i));
      fs.utimesSync(f, 1700000000, 1700000000);
      await verify(f, "equal");
    }
    fs.writeFileSync(f, "1250");
    fs.utimesSync(f, 1600000000, 1600000000);
    await verify(f, "older mtime");
    const clock = Date.now;
    try {
      Date.now = () => clock() - 60000;
      fs.writeFileSync(f, "1251");
      await verify(f, "process clock back 60s");
    } finally {
      Date.now = clock;
    }
    const database = new DatabaseSync(sql);
    database.exec("CREATE TABLE tally(n INTEGER); INSERT INTO tally VALUES(1)");
    await verify(sql, "sqlite");
    database.exec("BEGIN; UPDATE tally SET n=2; COMMIT");
    database.close();
    await verify(sql, "commit");
    fs.writeFileSync("/lab/restored.db", vfs.readFileSync(sql));
    const restored = new DatabaseSync("/lab/restored.db", { readOnly: true });
    assert.equal(restored.prepare("SELECT n FROM tally").get().n, 2);
    restored.close();
    console.log("cold read 2");
    vfs.unlinkSync(f);
    assert.ok(fs.existsSync(f));
    await shim.reconcileNow();
    assert.equal(vfs.existsSync(f), false);
    await shim.flush();
    assert.equal(fs.existsSync(f), false);
    console.log("deleted stays absent");
    const slow = fs.openSync(f, "w");
    try {
      fs.writeSync(slow, "part");
      await verify(f, "intermediate, not final");
      await new Promise((resolve) => setTimeout(resolve, 2500));
      fs.writeSync(slow, " two");
    } finally {
      fs.closeSync(slow);
    }
    await verify(f, "writer closed");
    assert.equal(Buffer.from(vfs.readFileSync(f)).toString(), "part two");
    console.log(
      "Slow writes unqualified. A reconcile observed an intermediate state.",
    );
  } finally {
    await shim.unmount();
  }
}
verifySaves().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
