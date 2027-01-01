import assert from "node:assert/strict";
import { test } from "node:test";
import { creatorHubEventSpec } from "../src/lib/creator-hub-event.mjs";
import { reviewPairUpgrade } from "../src/lib/init-pair-recovery.mjs";
import { validateSpec } from "../src/lib/spec.mjs";

const prior = creatorHubEventSpec();
prior.sources[0].commit = "0709b77a4d78699d70eec90114d9c377793f0515";
prior.sources[1].commit = "d871cba6cc21f6c0ae8ab29ac8cf7f1f2bf1d15d";

test("only the reviewed pins change and the previous handoff stays invalid", () => {
  assert.throws(() => validateSpec(prior));
  const { candidate, changes } = reviewPairUpgrade(prior);
  assert.equal(changes[1].from, prior.sources[1].commit);
  assert.deepEqual(candidate, creatorHubEventSpec());
  assert.equal(reviewPairUpgrade(candidate), null);
  assert.throws(() => validateSpec(prior));
});
test("unknown schema, contract, source, extra data and unreviewed combinations cannot migrate", () => {
  for (const edit of [
    (s) => (s.version = 3),
    (s) => (s.sources[0].repository = "https://example.test"),
    (s) => (s.sources[1].manifestDigest = "sha256:" + "0".repeat(64)),
    (s) => (s.sources[1].commit = "a".repeat(40)),
    (s) => (s.sources[0].commit = "40b4b3b92cbad04b781983091544005a742de3a4"),
    (s) => (s.config.extra = "unsupported"),
    (s) => s.sources.reverse(),
  ]) {
    const input = structuredClone(prior);
    edit(input);
    assert.equal(reviewPairUpgrade(input), null);
  }
});

test("the last live pair can be reviewed together but cannot be mixed with newer pins", () => {
  const previous = structuredClone(prior);
  previous.sources[1].commit = "ee60f8574e545606712919bbb57f4ba742ff4388";
  assert.throws(() => validateSpec(previous));
  const { candidate, changes } = reviewPairUpgrade(previous);
  assert.deepEqual(candidate, creatorHubEventSpec());
  assert.deepEqual(
    changes.map((change) => change.from),
    previous.sources.map((source) => source.commit),
  );
  for (const index of [0, 1]) {
    const mixed = structuredClone(previous);
    mixed.sources[index] = candidate.sources[index];
    assert.equal(reviewPairUpgrade(mixed), null);
    assert.throws(() => validateSpec(mixed));
  }
});

test("recent editor and photo releases require review before reuse", () => {
  for (const pins of [["3544c8bdfd7264ebce2ec592a15176eea088440b", "a65c7e6db2afce7ed749ecf0aa2569818fc7c2ff"], ["cbb6534c01f462dfaad89fbafc40ed2eb0269d07", "714ff923db0d19e33a8ca9fa69b59f1728a18e15"]]) {
    const draft = structuredClone(prior);
    draft.sources.forEach((source, i) => source.commit = pins[i]);
    assert.throws(() => validateSpec(draft));
    assert.deepEqual(reviewPairUpgrade(draft).candidate, creatorHubEventSpec());
    assert.throws(() => validateSpec(draft));
  }
});

test("destination checks and artwork releases reopen only as their exact reviewed pairs", () => {
  const pairs = [
    ["c95cacdbf75278180fba0aef6bd214fd88e55c44", "da250c878ba104d2fbe089f2356d96344beb3171"],
    ["b205a558b6d463ad15f539c796939e4d2c4a4b78", "1c10a84bc4b3d42865a7e0719a7a6117db30c200"],
  ];
  for (const [i, pins] of pairs.entries()) {
    const draft = structuredClone(prior);
    draft.sources.forEach((source, j) => source.commit = pins[j]);
    assert.throws(() => validateSpec(draft));
    const {candidate,changes} = reviewPairUpgrade(draft);
    assert.deepEqual(candidate, creatorHubEventSpec());
    assert.deepEqual(changes.map(change => change.from), pins);
    draft.sources[1].commit = pairs[1-i][1];
    assert.equal(reviewPairUpgrade(draft), null);
  }
});

test("the pair before gallery search upgrades preserves settings and rejects a mixed pair", () => {
  const draft = creatorHubEventSpec();
  const pins = ["b205a558b6d463ad15f539c796939e4d2c4a4b78", "030a776d6ababb8dd59c249c4162fd8eb8c8592a"];
  draft.sources.forEach((source, i) => source.commit = pins[i]);
  assert.deepEqual(reviewPairUpgrade(draft).candidate, creatorHubEventSpec());
  assert.throws(() => validateSpec(draft));
  draft.sources[0].commit = creatorHubEventSpec().sources[0].commit;
  assert.equal(reviewPairUpgrade(draft), null);
});

test("the card order upgrade preserves settings and rejects a mixed pair", () => {
  const draft = creatorHubEventSpec();
  const pins = ["37cb799d2b7b6171168eb502b3f647ce21e71225", "b4059e55a6a5038d89d2bb246d8c0e0d55a00ecd"];
  draft.sources.forEach((source, i) => source.commit = pins[i]);
  assert.deepEqual(reviewPairUpgrade(draft).candidate, creatorHubEventSpec());
  assert.throws(() => validateSpec(draft));
  draft.sources[0].commit = prior.sources[0].commit;
  assert.equal(reviewPairUpgrade(draft), null);
});

test("the photo preview upgrade preserves settings and rejects a mixed pair", () => {
  const draft = creatorHubEventSpec();
  const pins = ["37cb799d2b7b6171168eb502b3f647ce21e71225", "661c886ba2322bd0dfc3a57b49f707fd471119cf"];
  draft.sources.forEach((source, i) => source.commit = pins[i]);
  assert.deepEqual(reviewPairUpgrade(draft).candidate, creatorHubEventSpec());
  assert.throws(() => validateSpec(draft));
  draft.sources[0].commit = prior.sources[0].commit;
  assert.equal(reviewPairUpgrade(draft), null);
});

test("the compiler root upgrade preserves settings and rejects a mixed pair", () => {
  const draft = creatorHubEventSpec();
  const pins = ["37cb799d2b7b6171168eb502b3f647ce21e71225", "e118c3a581df3a8d08acdae4daf200969671eae8"];
  draft.sources.forEach((source, i) => source.commit = pins[i]);
  assert.deepEqual(reviewPairUpgrade(draft).candidate, creatorHubEventSpec());
  assert.throws(() => validateSpec(draft));
  draft.sources[0].commit = prior.sources[0].commit;
  assert.equal(reviewPairUpgrade(draft), null);
});

test("the December toolchain refresh restores only the complete previous pair", () => {
  const draft = creatorHubEventSpec();
  const pins = ["a332a106a8193a1b7381c8c871d0c165e21f3199", "3e0a44223e57c54541b8cd535b4684350acacc22"];
  draft.sources.forEach((source, i) => source.commit = pins[i]);
  assert.deepEqual(reviewPairUpgrade(draft).candidate, creatorHubEventSpec());
  assert.throws(() => validateSpec(draft));
  draft.sources[0].commit = creatorHubEventSpec().sources[0].commit;
  assert.equal(reviewPairUpgrade(draft), null);
});

test("the profile import update recognises the complete prior installation only", () => {
  const draft = creatorHubEventSpec();
  const pins = ["f1c415f06d940e9c1954eb02abcea78366b32db9", "1d2dcd271354987a41ac463cf4c9c96495561cea"];
  draft.sources.forEach((source, i) => source.commit = pins[i]);
  assert.deepEqual(reviewPairUpgrade(draft)?.candidate, creatorHubEventSpec());
  assert.throws(() => validateSpec(draft));
  for (const index of [0, 1]) {
    const mixed = structuredClone(draft);
    mixed.sources[index].commit = creatorHubEventSpec().sources[index].commit;
    assert.equal(reviewPairUpgrade(mixed), null);
  }
});
