// node tests/init-pair.integration.mjs --card-order
// The local shell supplies a fictional owner and replaces the host router.
// Keep the actual admin page, API adapter and both pinned app handlers.
import assert from "node:assert/strict";
import { manageMiniapps } from "../src/lib/miniapp-admin.mjs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { createRequire } from "node:module";
import { explorerSpec } from "../src/lib/spec.mjs";
export async function checkCardOrder({
  withPair,
  owners,
  adminOrigin,
  origin,
}) {
  const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
  const { chromium, webkit } = await loadPlaywright();
  const bundle = await build({
    stdin: {
      contents: `import {createRoot} from 'react-dom/client';
import {pages} from './src/plugins/miniapps-admin';
const Page=pages['/apps']; createRoot(document.getElementById('root')).render(<Page/>);`,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    outdir: "out",
    jsx: "automatic",
    plugins: [
      {
        name: "fixture",
        setup(b) {
          b.onResolve({ filter: /use-navigation-guard$/ }, () => ({
            path: "guard",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /guard/, namespace: "fixture" }, () => ({
            contents: "export const useNavigationGuard=()=>{}",
          }));
          b.onResolve({ filter: /^\.\/admin-finder$/ }, () => ({
            path: "finder",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: "export const withFinder=pages=>pages",
          }));
        },
      },
    ],
  });
  const spec = explorerSpec({});
  spec.appSettings = {
    guestbook: { ...spec.config, guestAccess: "postcards" },
  };
  spec.cards = [
    {
      title: "Map",
      url: "https://map.example.test/",
      description: "Find the pier",
    },
    {
      title: "Tides",
      url: "https://tides.example.test/",
      description: "Plan a crossing",
    },
  ];
  const pins = Object.fromEntries(spec.sources.map((s) => [s.id, s.commit]));
  console.log(pins);
  await withPair(spec, async (pair) => {
    const { guestbook, showcase } = pair;
    const { PNG } = await import("pngjs");
    const png = new PNG({ width: 120, height: 90 });
    png.data.fill(221);
    const caption = "Lantern ferry";
    const postcard = {
      caption,
      author: "Fixture",
      code: "hunter2",
      consent: true,
      png: PNG.sync.write(png).toString("base64"),
    };
    await guestbook.post(
      "/api/guest-postcard",
      { ...postcard, consent: false },
      400,
      false,
    );
    const { id } = await guestbook.post(
      "/api/guest-postcard",
      postcard,
      201,
      false,
    );
    await guestbook.post(
      "/api/moderate",
      { id, status: "approved" },
      401,
      false,
    );
    const checkVisibility = async (visible) => {
      for (const route of ["/api/items/", "/media/", "/item/"]) {
        const response = await guestbook.request(route + id);
        assert.equal(response.status, visible ? 200 : 404, route);
        if (!visible) continue;
        if (route === "/api/items/")
          assert.equal((await response.json()).id, id);
        if (route === "/media/") {
          const decoded = PNG.sync.read(
            Buffer.from(await response.arrayBuffer()),
          );
          assert.equal(decoded.width, png.width);
          assert.equal(decoded.height, png.height);
          assert.deepEqual(decoded.data, png.data);
        }
      }
      const html = await (await showcase.request("/")).text();
      assert.equal(html.includes("/guestbook/item/" + id), visible);
      assert.ok(html.includes("https://map.example.test/"));
    };
    await checkVisibility(false);
    const browsers = [];
    const errors = [];
    const admin = async (engine, width) => {
      const browser = await engine.launch();
      browsers.push(browser);
      const page = await browser.newPage({
        viewport: { width, height: 860 },
        hasTouch: width < 500,
        serviceWorkers: "block",
      });
      page.setDefaultTimeout(4500);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", async (r) => {
        const req = r.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return r.abort();
        if (url.pathname === "/admin")
          return r.fulfill({
            contentType: "text/html",
            body: '<meta name="viewport" content="width=device-width"><main id="root"></main>',
          });
        if (!url.pathname.startsWith("/_emdash/api/plugins/composer-miniapps/"))
          return r.abort();
        const input =
          req.method() === "GET"
            ? Object.fromEntries(url.searchParams)
            : req.postDataJSON();
        const request = new Request(adminOrigin + url.pathname, {
          method: req.method(),
          headers: {
            Origin: adminOrigin,
            "X-EmDash-Request": req.headers()["x-emdash-request"] ?? "",
          },
        });
        const data = await manageMiniapps(
          { user: { id: "fixture", role: 50 }, input, request },
          owners.get(pair),
          pins,
        );
        if (input.action === "reorder")
          console.log(width, input.action, data.ok ? "saved" : data.code);
        await r.fulfill({ json: { data } });
      });
      await page.goto(origin + "/admin");
      for (const f of bundle.outputFiles)
        await (f.path.endsWith(".css")
          ? page.addStyleTag({ content: f.text })
          : page.addScriptTag({ content: f.text }));
      const action = async (name, success) => {
        const control = page.getByRole("button", { name });
        if (width < 500) await control.tap();
        else await control.press("Enter");
        if (success)
          await page
            .locator(".ca-message")
            .filter({ hasText: success })
            .waitFor();
        await page
          .getByRole("button", { name: "Refresh apps" })
          .and(page.locator(":enabled"))
          .waitFor();
      };
      const titles = () =>
        page.locator("article.ca-card-row h3").allTextContents();
      return { page, action, titles };
    };
    try {
      const first = await admin(chromium, 1440);
      await first.action("Approve photo", "Photo approved");
      await first.action("Feature in Linkarooie", "Photo marked");
      await checkVisibility(true);
      const second = await admin(webkit, 390);
      for (const tab of [first, second]) {
        await tab.action("Linkarooie Curated");
        await tab.page.locator("article.ca-card-row").nth(2).waitFor();
        assert.deepEqual(await tab.titles(), ["Map", "Tides", caption]);
      }
      const map = second.page.locator("article.ca-card-row").filter({
        has: second.page.getByRole("heading", { name: "Map", exact: true }),
      });
      await map.getByText("Edit link", { exact: true }).tap();
      const draft = map.getByLabel("Link title");
      await draft.fill("Unsaved map edit");
      await first.action("Move Tides up", "Card order saved");
      const before = await first.titles();
      assert.deepEqual(before, ["Tides", "Map", caption]);
      await second.action("Move Lantern ferry up", "The card order changed");
      assert.equal(await draft.inputValue(), "Unsaved map edit");
      if (process.env.REVIEW)
        await second.page.locator(".ca-message").screenshot({
          path: process.env.REVIEW + "move-conflict.png",
        });

      assert.deepEqual(await second.titles(), before);
      await second.action("Move Lantern ferry up", "Card order saved");
      assert.deepEqual(await second.titles(), ["Tides", caption, "Map"]);
      assert.equal(await draft.inputValue(), "Unsaved map edit");
      const html = await (await showcase.request("/")).text();
      const positions = [
        "https://tides.example.test/",
        "/guestbook/item/" + id,
        "https://map.example.test/",
      ].map((href) => html.indexOf('href="' + href + '"'));
      assert.ok(
        positions[0] >= 0 &&
          positions[0] < positions[1] &&
          positions[1] < positions[2],
      );
      assert.ok(!html.includes("Unsaved map edit"));
      await second.action("Here / there Photo");
      await second.action("Hide photo", "Photo hidden");
      await checkVisibility(false);
      assert.deepEqual(errors, []);
      console.log(
        "Consent, guest refusal, approval, feature, conflict, retained draft, retry, public order and withdrawal passed.",
      );
    } finally {
      await Promise.all(browsers.map((browser) => browser.close()));
    }
  });
}
