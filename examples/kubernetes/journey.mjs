import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = "http://localhost:14321";
const admin = origin + "/_emdash/admin";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--host-resolver-rules=MAP media:8333 127.0.0.1:18333"],
});
try {
  const page = await browser.newPage();
  const client = await page.context().newCDPSession(page);
  await client.send("WebAuthn.enable");
  await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const click = (name) => page.getByRole("button", { name }).first().click();
  const fill = (name, value) => page.getByRole("textbox", { name }).fill(value);
  const visible = (text) =>
    page.getByText(text, { exact: true }).first().waitFor({ state: "visible" });
  const check = async (path, action) => {
    const pending = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname.endsWith(path),
    );
    const [response] = await Promise.all([pending, action()]);
    assert.ok(response.ok(), path);
  };
  const publicView = async () => {
    const response = await fetch(origin);
    assert.equal(response.status, 200);
    return response.text();
  };
  assert.equal((await fetch(origin + "/_emdash/api/media")).status, 401);
  assert.equal((await fetch("http://localhost:18333/notes")).status, 403);
  await page.goto(admin);
  await fill("Site Title", "Field notes");
  await click("Continue");
  await fill("Your Email", "owner@example.test");
  await fill("Your Name", "Local Editor");
  await click("Continue");
  await check("/setup/admin/verify", () => click("Create passkey"));
  await page.goto(admin);
  await page
    .getByRole("heading", { name: /Welcome to EmDash|Overview/ })
    .first()
    .waitFor();
  const welcome = page.getByRole("button", { name: "Get Started" });
  if (await welcome.isVisible()) await welcome.click();
  await page.goto(admin + "/content/posts");
  await visible("Create your first one");
  if (await welcome.isVisible()) await welcome.click();
  await page.getByText("Create your first one").click();
  await fill("Title", "A river crossing");
  await check("/content/posts", () => click("Save draft"));
  assert.doesNotMatch(await publicView(), /A river crossing/);
  await click("Publish now");
  await check("/publish", () =>
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Publish now" })
      .click(),
  );
  assert.match(await publicView(), /A river crossing/);
  await page.goto(origin);
  await page.getByRole("link", { name: "Review entries" }).click();
  await page.goto(admin + "/media");
  await page
    .getByRole("heading", { name: "Media Library" })
    .screenshot({ path: "field.png" });
  await click("Upload Files");
  await check("/confirm", () =>
    page.locator("input[type=file]").setInputFiles("field.png"),
  );
  await visible("All uploads finished");
  await click("Done");
  const other = await browser.newPage({
    storageState: await page.context().storageState(),
  });
  await click("Local Editor");
  await check("/auth/logout", () => click("Log out"));
  await other.goto(admin + "/media");
  await other.waitForURL("**/login?**");
  await page.goto(admin);
  await check("/passkey/verify", () => click("Sign in with Passkey"));
  await page.goto(admin + "/media");
  await visible("Media Library");
  execFileSync("bash", ["expire.sh"]);
  await page.goto(admin + "/media");
  await page.waitForURL("**/login?**");
  console.log(
    "Passkey, draft privacy, publish, public navigation, upload, logout, stale-session denial, re-entry and forced store expiry passed",
  );
} finally {
  await browser.close();
}
