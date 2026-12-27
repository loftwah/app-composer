import test from "node:test";
import assert from "node:assert/strict";
import { verifyAdminBoundary } from "../scripts/verify-admin-boundary.mjs";

test("all four reads overlap and any exposed route fails the release", async () => {
  for (const bad of [-1, 0, 1, 2, 3]) {
    const pending = [];
    const check = verifyAdminBoundary((url, options) => {
      assert.equal(options.redirect, "manual");
      return new Promise(resolve => pending.push(resolve));
    }, "access.example");
    assert.equal(pending.length, 4);
    pending.forEach((resolve, index) => resolve(new Response(null, {
      status: index === bad ? 200 : index % 2 ? 403 : 302,
      headers: {location:"https://access.example/cdn-cgi/access/login/site"},
    })));
    if (bad < 0) await check;
    else await assert.rejects(check, /boundary failed/);
  }
});

test("a foreign sign-in redirect fails and a new check can recover", async () => {
  await assert.rejects(verifyAdminBoundary(async () =>
    Response.redirect("https://other.example/cdn-cgi/access/login/site"), "access.example"));
  await verifyAdminBoundary(async () => new Response(null, {status:403}), "access.example");
});
