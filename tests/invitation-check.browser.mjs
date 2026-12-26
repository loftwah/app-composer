import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const bundle = await build({
  stdin: {
    contents: `
      import {createRoot} from "react-dom/client";
      import {InvitationCheck} from "./src/plugins/invitation-check";
      const scope={workspace:'fictional-owner',account:'fictional',resource:'fictional-resource',environment:'preview',target:'https://composer.loftwah.com/guestbook',source:'a'.repeat(40)};
      const root=createRoot(document.querySelector('main'));
      window.showVersion=version=>root.render(<InvitationCheck key={version} source={scope.source} workspace={scope.workspace} resource={{...scope,id:scope.resource,version}}/>);
      window.fetch=(_,options)=>new Promise(resolve=>{
        window.pending=options.signal;
        window.finish=resourceVersion=>resolve(Response.json({data:{ok:true, report:{
          contract:1,operation:'invitation-capacity',capture:crypto.randomUUID(),observedAt:new Date().toISOString(),
          scope,resourceVersion,configuration:1,invitation:'paused',pending:5,stored:20,limits:{pending:16,stored:200},media:'binding-present'
        }}}));
      });
      window.showVersion(1);
    `,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.route("**/*", (route) =>
    route.fulfill({ contentType: "text/html", body: "<main></main>" }),
  );
  await page.goto("https://example.test/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const run = page.getByRole("button", { name: /Check invitation/ });
  await run.click();
  await page.evaluate(() => window.showVersion(2));
  await page.getByText("Check invitation", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.pending.aborted), true);
  await page.evaluate(() => window.finish(1));
  await run.click();
  await page.evaluate(() => window.finish(1));
  await page.getByText(/could not be checked/).waitFor();
  await run.click();
  await page.evaluate(() => window.finish(2));
  await page.getByText(/Contributions are paused/).waitFor();
  console.log(
    "Cancelled detached request, refused obsolete revision and recovered with the current invitation.",
  );
} finally {
  await browser.close();
}
