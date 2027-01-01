// The public receipt contains counts only. Keep fixture records, credentials,
// assertions involving values and Playwright traces inside disposable contexts.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

async function review(page) {
  await page.context().setOffline(true);
  const q = (id) => page.locator("#" + id);
  await q("fixture").click();
  await page.locator("#memories input").first().check();
  await page.locator("#perspective-details summary").click();
  const choices = page.locator("#perspectives input");
  const count = await choices.count();
  assert.equal(count, 3);
  for (let i = 0; i < count; i++) {
    await choices.nth(i).check();
    assert(
      await q("disclosure-preview").evaluate((el) => {
        const data = JSON.parse(el.textContent);
        const ids = Array.from(
          document.querySelectorAll("#perspectives input:checked"),
          (n) => n.value,
        );
        return (
          data.selectedMemories.length === 1 &&
          data.perspectives.length === ids.length &&
          data.perspectives.every((row, index) => row.id === ids[index])
        );
      }),
    );
    assert(!(await q("consent").isChecked()));
    assert(!(await q("sensitive-consent").isChecked()));
    await q("consent").check();
    assert(await q("copy").isDisabled());
    await q("sensitive-consent").check();
    assert(await q("copy").isEnabled());
  }
  await page.locator("#return-tools > summary").click();
  await q("provider").fill("Fictional assistant");
  await q("proposal").fill(await q("template").textContent());
  await q("inspect-proposal").click();
  await page.locator("#proposal-diff input").first().check();
  assert(await q("accept-proposal").isEnabled());
  await q("discard-proposal").click();
  assert(
    await page.evaluate(() => {
      const q = (id) => document.getElementById(id);
      return (
        document.activeElement === q("provider") &&
        !q("proposal").value &&
        !q("provider").value &&
        q("accept-proposal").disabled &&
        !document.querySelector("#proposal-diff input, #checkpoints input")
      );
    }),
  );
  assert.equal(
    await page.locator("#perspectives input:checked").count(),
    count,
  );
  await q("clear-selection").click();
  assert.equal(
    await page
      .locator("#perspectives input:checked,#memories input:checked")
      .count(),
    0,
  );
  assert(await q("copy").isDisabled());
  assert(await q("sensitive-warning").isHidden());
  await q("lock").click();
  assert.equal(await choices.count(), 0);
  return count;
}

export async function carry(open, id, revision) {
  assert.equal(id, "carry-forward");
  assert(!process.env.CAPTURE_CARRY, "Disable fixture captures before replay.");
  const root = resolve(
    process.env.CARRY_FORWARD_ROOT || "../app-composer-state",
  );
  async function load(name) {
    const file = "scripts/" + name + ".mjs",
      path = resolve(root, file);
    const pinned = execFileSync("git", [
      "-C",
      root,
      "show",
      revision + ":" + file,
    ]);
    assert(
      (await readFile(path)).equals(pinned),
      "Use the released Carry / forward test helpers.",
    );
    return import(pathToFileURL(path).href);
  }
  const { checkHandoff } = await load("check-handoff");
  const { checkCheckpoint, checkRevisionRace } = await load("check-checkpoint");
  let perspectives = 0;
  const tests = [checkHandoff, checkCheckpoint, checkRevisionRace, review];
  for (const run of tests) {
    const page = await open();
    const context = page.context();
    try {
      const origin = new URL(page.url()).origin;
      const build = await (
        await fetch(new URL("/build.json", origin), {
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        })
      ).json();
      assert(build.syntheticOnly === true && build.commit === revision);
      let writes = 0;
      await context.route("**/*", (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (!["GET", "HEAD"].includes(req.method())) writes++;
        return req.method() === "GET" && url.origin === origin && !url.search
          ? route.continue()
          : route.abort();
      });
      if (run === checkCheckpoint) await context.setOffline(true);
      const result = await run(page);
      if (run === review) perspectives = result;
      assert.equal(writes, 0);
    } catch {
      throw Error(
        "Synthetic Carry / forward check failed in " +
          run.name +
          ". Fixture details withheld.",
      );
    }
  }
  return { syntheticOnly: true, checks: tests.length, perspectives };
}
