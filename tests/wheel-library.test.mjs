import { strict as assert } from "node:assert";
import test from "node:test";
import { findWheels, spinPresetById } from "../src/lib/spin-presets.mjs";
import { validateSpinConfig } from "../src/lib/spin-protocol.mjs";

test("search can cross a preset name and a choice, ignoring case, accents and apostrophes", () => {
  assert.deepEqual(findWheels("  CHESS   two ").map(w => w.id), ["two-player"]);
  assert.ok(findWheels("banh mi").some(w => w.id === "lunch"));
  assert.ok(findWheels("Hungry Jack's").some(w => w.id === "takeaway"));
  assert.deepEqual(findWheels("chess", "Food & drink"), []);
  assert.deepEqual(findWheels("no-such-choice"), []);
});

test("all discoverable presets have distinct playable choices and a stable link id", () => {
  assert.equal(findWheels().length, Object.keys(spinPresetById).length - 1);
  for (const wheel of findWheels()) {
    assert.ok(validateSpinConfig({ ...wheel, bestOf: 1 }), wheel.id);
    assert.deepEqual(wheel.entries, spinPresetById[wheel.id].entries);
    assert.match(wheel.id, /^[a-z0-9-]+$/);
  }
});

test("broad wheel searches preserve priority ties and do not carry ranks into the next query", () => {
  const ids = query => findWheels(query).map(wheel => wheel.id);
  const initial = ids("pizza");
  assert.ok(initial.indexOf("dinner") >= 0);
  assert.ok(initial.indexOf("takeaway") > initial.indexOf("dinner"));
  assert.deepEqual(ids("s"), ids("S?"));
  assert.deepEqual(ids("pizza"), initial);
  assert.equal(new Set(initial).size, initial.length);
});
