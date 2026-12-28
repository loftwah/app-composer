// Disposable local EmDash only. The public Rustlings check uses anonymous reads.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const [root, engine = "chromium", width = "390", output, workspace] =
  process.argv.slice(2);
if (
  !root?.includes("/opencode/") ||
  !readFileSync(root + "/OWNED.md", "utf8").startsWith(
    "Owned by docs/evidence/admin-journey-20261025/prepare-fixture.mjs",
  )
)
  throw Error("Pass a disposable EmDash fixture");
const { origin } = JSON.parse(readFileSync(root + "/fixture.json"));
assert.match(origin, /^http:\/\/localhost:\d+$/);
const b = await (await import(process.env.PLAYWRIGHT_MODULE))[engine].launch();
try {
  const p = await b.newPage({
    storageState: root + "/state.json",
    viewport: { width: Number(width), height: 900 },
  });
  await p.routeWebSocket("**/*", () => {});
  await p.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(origin + "/")
      ? r.continue()
      : r.abort(),
  );
  await p.goto(
    origin +
      "/_emdash/admin/plugins/composer-stacks/workflows" +
      (workspace ? "?workspace=" + encodeURIComponent(workspace) : "") +
      "#watch-ci",
  );
  const panel = p.locator("#watch-ci");
  await panel.waitFor();
  await p.waitForTimeout(500);
  if (
    await p
      .getByText(/Welcome to EmDash/)
      .first()
      .isVisible()
  )
    await p.getByRole("button", { name: "Close", exact: true }).last().click();
  p.setDefaultTimeout(12000);
  const button = (name) => panel.getByRole("button", { name, exact: true });
  async function shot(name) {
    await panel
      .locator("summary")
      .first()
      .evaluate((e) => e.scrollIntoView());
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.equal(
      await panel.evaluate((e) => e.scrollWidth <= e.clientWidth),
      true,
    );
    if (output)
      await p.screenshot({
        path: output + "/ci-host-" + engine + "-" + width + "-" + name + ".png",
      });
  }
  const save = button("Save with automatic checks off");
  await save.waitFor({ timeout: 5000 });
  assert.equal(
    await panel.getByLabel("Public GitHub repository").inputValue(),
    "rust-lang/rustlings",
  );
  assert.match(
    await p.locator("body").innerText(),
    /Workspace Fictional .* · owner/,
  );
  await shot("form");
  await save.press("Enter");
  await button("Check once now").click();
  await panel.getByText("Check recorded.").waitFor();
  await shot("result");
  console.log(await panel.innerText());
  await button("Check every five minutes").click();
  await button("Pause checks").waitFor();
  await p.reload();
  await button("Pause checks").click();
  await panel.getByText("Automatic checks stopped.").waitFor();
  await panel.getByText(/Recent checks/).click();
  await shot("receipt");
  const download = p.waitForEvent("download");
  await button("Export watch history").click();
  const result = JSON.parse(readFileSync(await (await download).path()));
  assert.equal(result.active, false);
  assert.equal(result.modelRequests, 0);
  assert.equal(result.history.length, 1);
  console.log(result.history[0]);
  p.once("dialog", (d) => d.accept());
  await button("Remove watch").click();
  await save.waitFor({ timeout: 5000 });
  console.log("Removed local watch");
} finally {
  await b.close();
}
