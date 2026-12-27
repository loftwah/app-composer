import assert from "node:assert/strict";
import test from "node:test";
import { hash, randomUUID } from "node:crypto";
import { readEpisode, rehearsal } from "../src/lib/arcade-episode.ts";
import { newDecision } from "../src/lib/portfolio-decision-contract.ts";

const placeholder = "0000ftypmp42";
const cut = {
  sha256: hash("sha256", placeholder),
  cues: [{ start: 0, end: 1, text: "Test drop" }],
};
const record = {
  game: "dock-drop",
  version: 1,
  revision: "a".repeat(40),
  title: "Test",
  brief: "Test run",
  credits: "Fixture",
  article: "Draft",
  post: "Unsent",
  runs: [{ rule: "Three", loads: 5, perfect: 3, points: 110 }],
  episode: cut,
  short: cut,
};
const files = (patch = {}, short = placeholder) => [
  new File([JSON.stringify({ ...record, ...patch })], "episode.json"),
  new File([placeholder], "episode.mp4"),
  new File([short], "short.mp4"),
];

test("arcade files verify locally and produce a proposed Decisions question without a vote", async () => {
  const pilot = await readEpisode(files());
  assert.deepEqual(pilot.info, record);
  assert.equal(pilot.episode.type, "video/mp4");
  const draft = rehearsal(pilot.info, "Try ice", randomUUID());
  assert.deepEqual(newDecision.parse(draft), draft);
  assert.match(draft.context, /Try ice/);
  assert.equal("selected" in draft, false);
  assert.equal(draft.sources.length, 2);
});
test("refuse swapped, missing, remote and invalid episode input", async () => {
  await assert.rejects(
    readEpisode(files({}, placeholder + "different")),
    /differs/,
  );
  await assert.rejects(readEpisode(files({}, "#EXTM3U")), /MP4/);
  await assert.rejects(readEpisode(files().slice(1)), /together/);
  for (const patch of [
    { url: "https://example.invalid" },
    { revision: "../link" },
    { runs: [] },
    { version: 2 },
    { short: { ...cut, cues: [...cut.cues, ...cut.cues] } },
    { episode: { ...cut, cues: [{ start: 0, end: 2, text: "<script>" }] } },
  ]) {
    await assert.rejects(readEpisode(files(patch)), /version/);
  }
});
