import test from "node:test";
import assert from "node:assert/strict";
import { withStartupRetry } from "../src/lib/admin-startup.ts";

const shell =
  '<div id="emdash-boot-loader"><style></style><div class="loader-inner"> <div class="spinner"></div> <p>Loading App Composer...</p> </div></div>';
test("a stalled admin can retry even without its application script", async () => {
  const result = await withStartupRetry(
    new Response(shell, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "content-length": String(shell.length),
        "content-security-policy": "default-src 'self'",
      },
    }),
  );
  assert.equal(result.headers.get("content-length"), null);
  assert.equal(
    result.headers.get("content-security-policy"),
    "default-src 'self'",
  );
  const html = await result.text();
  assert.match(html, /<a href="">Reload this page<\/a>/);
  assert.doesNotMatch(html, /<script|http-equiv|onclick/);
  assert.equal(
    await (
      await withStartupRetry(
        new Response(html, { headers: { "content-type": "text/html" } }),
      )
    ).text(),
    html,
  );
});
test("errors, API output and pages without the loader are unchanged", async () => {
  for (const [status, type, body] of [
    [403, "text/html", shell],
    [200, "application/json", "{}"],
    [200, "text/html", "<div>Ready</div>"],
  ]) {
    const r = await withStartupRetry(
      new Response(body, { status, headers: { "content-type": type } }),
    );
    assert.equal(r.status, status);
    assert.equal(await r.text(), body);
  }
});

test("compiled Astro scope attributes keep the recovery link inside the boot loader", async () => {
  const scoped = shell.replace(
    /<(div|p)([^>]*)>/g,
    "<$1$2 data-astro-cid-example>",
  );
  const result = await withStartupRetry(
    new Response(scoped, { headers: { "content-type": "text/html" } }),
  );
  assert.match(await result.text(), /Reload this page/);
});
