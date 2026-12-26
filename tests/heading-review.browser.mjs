import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const { chromium, webkit } = await loadPlaywright();
const { outputFiles } = await build({
  stdin: {
    contents: `
import {createRoot} from "react-dom/client";
import {useState} from "react";
import {Settings} from "./src/plugins/miniapps/settings";
import "./src/plugins/miniapps-admin.css";
const saved={title:"Station",intro:"Doors at six",layout:"list",theme:"midnight"};
function App(){
 const [draft,change]=useState(saved)
 return <Settings app={location.hash.slice(1)} config={draft} saved={saved} busy={false} change={change} save={()=>{throw Error("No submit")}}/>
}
createRoot(document.querySelector("main")).render(<App/>)
`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  outfile: "app.js",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const b = await engine.launch();
  try {
    for (const app of ["showcase", "guestbook"]) {
      const p = await b.newPage({
        viewport: { width, height: 850 },
        hasTouch: width < 500,
      });
      p.setDefaultTimeout(2500);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.route("**/*", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: '<main class="composer-admin"></main>',
        }),
      );
      await p.goto("https://example.org/#" + app);
      for (const f of outputFiles)
        if (f.path.endsWith(".js")) await p.addScriptTag({ content: f.text });
        else await p.addStyleTag({ content: f.text });
      await p
        .getByText("Compare title and introduction")
        .click({ timeout: 3500 });
      const name = p.getByLabel("Title", { exact: true });
      await name.fill("W".repeat(80));
      await p
        .getByRole("textbox", { name: "Introduction", exact: true })
        .fill("<b>After dark</b>");
      assert.match(
        await p.getByRole("region", { name: "Saved heading" }).innerText(),
        /Station/,
      );
      assert.match(
        await p.getByRole("region", { name: "Preview" }).innerText(),
        /<b>After dark/,
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p
        .getByRole("combobox", { name: "Theme", exact: true })
        .selectOption("daylight");
      await p.getByText("Restore saved wording").click();
      assert.equal(await name.inputValue(), "Station");
      assert.equal(
        await p
          .getByRole("combobox", { name: "Theme", exact: true })
          .inputValue(),
        "daylight",
      );
      assert.deepEqual(errors, []);
      console.log(width, app, "restore wording only, theme retained");
      await p.close();
    }
  } finally {
    await b.close();
  }
}
