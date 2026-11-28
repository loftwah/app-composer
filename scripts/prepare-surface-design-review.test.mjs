import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, writeFile, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {deflateSync} from "node:zlib";
import {prepareReview, writePlan, verifyPlan} from "./prepare-surface-design-review.mjs";

function pngFixture(value) {
  const chunk = (kind, data) => {
    const body = Buffer.concat([Buffer.from(kind), data]);
    let crc = 0xffffffff;
    for (const byte of body) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    const result = Buffer.alloc(data.length + 12);
    result.writeUInt32BE(data.length);
    body.copy(result, 4);
    result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.from([0,value,0,0]))), chunk("IEND", Buffer.alloc(0))]);
}

test("eight candidate coverage, bounded images and stale/missing input rejection", async () => {
  const directory = await mkdtemp(join(tmpdir(), "composer-surface-plan-"));
  try {
    const candidates = [];
    for (let index = 0; index < 9; index++) {
      // Distinct fixture bytes only; never presented as product screenshots.
      const fixture = pngFixture(index);
      const path = join(directory, `${index}.png`);
      await writeFile(path, fixture);
      candidates.push({id: `candidate-${index}`, concept: `Distinct fixture concept ${index}`, revision: "r1", images: {phone: {path, sha256: createHash("sha256").update(fixture).digest("hex")}}});
    }
    const source = {schema: "composer.surface-design/1", id: "fixture", project: "Fictional", purpose: "Compare a fictional task", revision: "r1", identity: "Fictional test", contentExplanation: "Fixture information", owner: {repository: "fixture/repo", component: "fixture.ts"}, states: [{id: "phone", role: "visitor", task: "Inspect fixture", description: "Fictional state", width: 1, height: 1}], baseline: candidates[0], candidates: candidates.slice(1)};
    const manifest = join(directory, "manifest.json");
    await writeFile(manifest, JSON.stringify(source));
    const plan = await writePlan(manifest, join(directory, "output"));
    const groups = plan.visual[0].groups;
    assert.deepEqual(groups.map((group) => group.images.length), [4, 4, 3]);
    assert.equal(new Set(groups.flatMap((group) => group.mapping.map((row) => row.candidate))).size, 9);
    assert.equal(groups.filter((group) => group.mapping.some((row) => row.candidate === candidates[0].id)).length, 3);
    await verifyPlan(manifest, join(directory, "output", "plan.json"));
    const receiptPath = join(directory, "output", "plan.json");
    const originalReceipt = await readFile(receiptPath, "utf8");
    const changedReceipt = JSON.parse(originalReceipt);
    changedReceipt.mappings[0].rounds[0][0].candidate = "wrong-candidate";
    await writeFile(receiptPath, JSON.stringify(changedReceipt));
    await assert.rejects(verifyPlan(manifest, receiptPath), /receipt integrity/);
    await writeFile(receiptPath, originalReceipt);
    const visualPath = join(directory, "output", "phone", "visual.json");
    const originalVisual = await readFile(visualPath, "utf8");
    const changedVisual = JSON.parse(originalVisual);
    changedVisual[0].images.reverse();
    await writeFile(visualPath, JSON.stringify(changedVisual));
    await assert.rejects(verifyPlan(manifest, receiptPath), /evaluation manifest changed/);
    await writeFile(visualPath, originalVisual);
    await assert.rejects(writePlan(manifest, join(directory, "output")), /EEXIST/);
    await verifyPlan(manifest, receiptPath);
    source.purpose = "Changed task";
    await writeFile(manifest, JSON.stringify(source));
    await assert.rejects(verifyPlan(manifest, join(directory, "output", "plan.json")), /stale/);
    const imagePath = candidates[1].images.phone.path;
    await writeFile(imagePath, pngFixture(99));
    await assert.rejects(prepareReview(manifest), /changed/);
    await rm(imagePath);
    await assert.rejects(prepareReview(manifest), /ENOENT/);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
});
