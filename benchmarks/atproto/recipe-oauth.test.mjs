import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { assertRecipeGrant, recipeScope, waitForRecipeCallback } from "./recipe-oauth.mjs";

const publisherDid = "did:plc:pppppppppppppppppppppppp";
const remixerDid = "did:plc:rrrrrrrrrrrrrrrrrrrrrrrr";

test("owner grants one recipe collection with the exact actions for their role", () => {
  const publisher = { sub: publisherDid, scope: recipeScope("publisher") };
  const remixer = { sub: remixerDid, scope: recipeScope("remixer") };
  assert.doesNotThrow(() => assertRecipeGrant(publisher, publisherDid, "publisher"));
  assert.doesNotThrow(() => assertRecipeGrant(remixer, remixerDid, "remixer"));
  assert.doesNotThrow(() => assertRecipeGrant({ ...publisher, scope: "repo?collection=com.loftwah.maestro.recipe atproto" }, publisherDid, "publisher"));
  assert.throws(() => assertRecipeGrant(publisher, publisherDid, "remixer"), /did not match/);
  assert.throws(() => assertRecipeGrant(remixer, publisherDid, "remixer"), /did not match/);
  assert.throws(() => assertRecipeGrant({ ...publisher, scope: "atproto transition:generic" }, publisherDid, "publisher"), /did not match/);
  assert.throws(() => assertRecipeGrant({ ...remixer, scope: remixer.scope + " repo:app.bsky.feed.post" }, remixerDid, "remixer"), /did not match/);
});

test("only the matching loopback callback is accepted, once", async () => {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const redirect = new URL(`http://127.0.0.1:${server.address().port}/callback`);
    const state = new Map([["example-known-state", {}]]);
    const pending = waitForRecipeCallback(server, redirect, state, AbortSignal.timeout(8000));
    const wrong = await fetch(redirect + "?state=unrelated&code=fake-code");
    assert.equal(wrong.status, 400);
    assert(!((await wrong.text()).includes("fake-code")));
    const accepted = await fetch(redirect + "?state=example-known-state&error=access_denied");
    assert.equal(accepted.status, 200);
    assert.equal(accepted.headers.get("cache-control"), "no-store");
    assert.equal((await pending).get("error"), "access_denied");
    const replay = await fetch(redirect + "?state=example-known-state&code=fake-code");
    assert.equal(replay.status, 400);
    await accepted.body.cancel();
    await replay.body.cancel();
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
