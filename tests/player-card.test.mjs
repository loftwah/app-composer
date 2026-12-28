import assert from "node:assert/strict";
import test from "node:test";
import { hash } from "node:crypto";
import pin from "../lib/player/source.json" with { type: "json" };
import { checkPlayer, verifyRelease } from "../scripts/check-player.mjs";
import { ready, response } from "../src/browser/player-card.ts";

const game = "guess-year",
  other = "arcade-wars",
  v = "player-card/1";
const expected = {
  game,
  challenge: crypto.randomUUID(),
  nonce: crypto.randomUUID(),
  seq: 1,
};
const now = 1750000000000;
const reply = {
  v,
  op: "profile",
  ...expected,
  player: { id: crypto.randomUUID(), name: "Echo Finch" },
  expires: now + 900000,
};
test("only the pinned release and exact game window may open a channel", () => {
  const popup = {};
  const data = {
    v,
    op: "ready",
    game,
    proof: crypto.randomUUID(),
    build: pin.commit,
  };
  const event = {
    data,
    isTrusted: true,
    source: popup,
    origin: new URL(pin.origin).origin,
    ports: [],
  };
  assert(ready(event, popup, game));
  for (const altered of [
    { source: {} },
    { origin: "null" },
    { origin: event.origin + ".example" },
    { isTrusted: false },
    { ports: [{}] },
    ...[
      { build: "main" },
      { op: "profile" },
      { game: other },
      { v: "player-card/2" },
      { proof: null },
      { player: reply.player },
    ].map((edit) => ({ data: { ...data, ...edit } })),
  ]) {
    assert.equal(ready({ ...event, ...altered }, popup, game), false);
  }
});
test("display only confirmed fields and reject mismatched, overlong or replayed responses", () => {
  assert.deepEqual(response(reply, expected, now), {
    ...reply.player,
    expires: reply.expires,
  });
  for (const edit of [
    { game: other },
    { challenge: crypto.randomUUID() },
    { seq: 0 },
    { nonce: crypto.randomUUID() },
    { expires: now },
    { expires: reply.expires + 1 },
    { expires: "never" },
    { role: "owner" },
    { op: "save" },
    { player: null },
    { player: { ...reply.player, admin: true } },
    { player: { ...reply.player, name: "Injected" } },
    { player: { ...reply.player, id: "chosen" } },
  ]) {
    assert.equal(response({ ...reply, ...edit }, expected, now), null);
  }
  assert.equal(response(reply, { ...expected, seq: 2 }, now), null);
  assert.equal(response(reply, { ...expected, game: other }, now), null);
  assert.equal(
    response(reply, { ...expected, nonce: crypto.randomUUID() }, now),
    null,
  );
});
test("source pin, field set and display-only contract fail closed", async () => {
  const manifest = checkPlayer();
  assert.equal(manifest.interaction.storage, "device-local");
  for (const edit of [
    { origin: "https://other.example/" },
    { commit: "main" },
    { manifestFileSha256: "x" },
    { manifestFile: "/tmp/file" },
    { repository: "https://github.com/example/composer" },
  ])
    assert.throws(() => checkPlayer({ ...pin, ...edit }));
  for (const edit of [
    { fields: ["id", "name", "email"] },
    { games: [game, other, "third"] },
    { provider: "account" },
    { permission: "save" },
    { sessionSeconds: 901 },
    { consent: "once" },
  ]) {
    const bytes = Buffer.from(
      JSON.stringify({
        ...manifest,
        interaction: { ...manifest.interaction, ...edit },
      }),
    );
    assert.throws(() =>
      checkPlayer({ ...pin, manifestFileSha256: hash("sha256", bytes) }, bytes),
    );
  }
  await assert.rejects(
    verifyRelease(async (url, params) => {
      assert.equal(url, pin.origin + "build.json");
      assert.equal(params.credentials, "omit");
      assert.equal(params.redirect, "error");
      return Response.json({ source: pin.commit });
    }),
    /changed/,
  );
});
