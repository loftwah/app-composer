// Private fictional browser fixture. No administrator session, application, public mutation or network.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { build } = createRequire(import.meta.resolve("astro"))("esbuild");
const { chromium, webkit } = await loadPlaywright();
const entry = "/_emdash/admin/plugins/composer-decisions/review";
const { outputFiles } = await build({
  stdin: {
    contents: `
 import {createRoot} from "react-dom/client";
 import {createRouter,createRootRoute,RouterProvider} from "@tanstack/react-router";
 import "./src/plugins/decisions-admin.css";
 import {pages} from "./src/plugins/decisions-admin";
 const router=createRouter({routeTree:createRootRoute({component:pages['/review']}),basepath:"${entry}"});
 createRoot(document.getElementById("app")).render(<RouterProvider router={router}/>);`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  external: ["/brand/*"],
  outfile: "review.js",
  write: false,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const asset = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
const origin = "https://fictional.invalid";
const item = {
  id: "local-event",
  title: "Fictional meetup",
  revision: "a".repeat(64),
  verifiedOn: "2026-12-19",
  status: "open",
  needsRecheck: false,
  source: "https://example.org/event",
  fields: {
    status: "open",
    summary: "Initial text",
    terms: "Free",
    eligibility: "Anyone",
    closesAt: "",
    lastDay: "",
  },
};
const updated = {
  ...item,
  revision: "d".repeat(64),
  source: "https://example.org/revised-event",
};
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1366],
]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(4800);
    const calls = [],
      errors = [];
    let decision;
    const monitored={...item,version:0,enabled:false,allowed:true,canCheck:true,terms:"https://example.org/terms",reviewBy:Date.parse("2027-01-28"),state:"unread",stale:true,history:[]};
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.route("**/*", (r) => {
      const req = r.request(),
        u = new URL(req.url());
      if (u.origin !== origin) {
        errors.push("unexpected destination");
        return r.abort();
      }
      if (u.pathname === entry)
        return r.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:8px}*{box-sizing:border-box}' +
            asset(".css") +
            '</style><div id="app"></div><script src="/ui.js"></script>',
        });
      if (u.pathname === "/ui.js")
        return r.fulfill({
          contentType: "application/javascript",
          body: asset(".js"),
        });
      const send = (data) => r.fulfill({ json: { success: true, data } });
      if (u.pathname.endsWith("/read"))
        return send(
          req.postDataJSON().id
            ? {
                decision,
                briefRevision: "a".repeat(64),
                response: null,
                earlier: [],
                historyHasMore: false,
                followUps: [],
                review: {
                  readiness: "unassessed",
                  nextActor: "owner",
                  reason: "Needs a review.",
                },
                url: origin + entry + "?id=" + decision.id,
              }
            : { decisions: [] },
        );
      if(u.pathname.endsWith("/opportunity-checks"))return send({items:[monitored]});
      if(u.pathname.endsWith("/opportunity-control")){
        const body=req.postDataJSON();
        assert.equal(req.headers()["x-emdash-request"],"1");
        assert.equal(body.id,item.id);
        assert.equal(body.version,monitored.version);
        monitored.version++;
        if(body.action==="check"){
          const at=Date.parse("2026-12-28");
          Object.assign(monitored,{state:"review",readAt:at,nextAt:at+86400000,hash:"a".repeat(64),stale:false,canCheck:false,history:[{at,mode:"manual",state:"review",change:"first",missing:["Doors at six"],requests:2,bytes:122,elapsedMs:55,robotsStatus:200,status:200}]});
        }else monitored.enabled=body.action==="enable";
        return send({items:[monitored]});
      }
      if (u.pathname.endsWith("/opportunity")) {
        const body = req.postDataJSON();
        assert.equal(req.headers()["x-emdash-request"], "1");
        if (body.action === "list") {
          if (body.prior)
            return send({
              items: [
                {
                  ...item,
                  revision: "b".repeat(64),
                  fields: { ...item.fields, lastDay: "2027-03-02" },
                },
              ],
              prior: {
                ...decision.correction,
                field: "closesAt",
                proposed: "2027-01-30T17:00:00+11:00",
              },
              today: "2026-12-28",
            });
          return send({
            items: [calls.length >= 3 ? updated : item],
            today: "2026-12-28",
          });
        }
        calls.push(body);
        if (calls.length > 3) {
          decision = {
            id: "opp-" + "c".repeat(48),
            project: "Australian AI opportunities",
            question: "Review fictional meetup?",
            context: body.correction.evidence,
            sources: [{ url: updated.source, label: "Source" }],
            options: [
              { id: "approve", title: "Approve the correction" },
              { id: "return", title: "Return for evidence" },
            ],
            maxSelections: 1,
            blindReview: true,
            correction: {
              ...body.correction,
              before: item.fields.summary,
              verifiedOn: item.verifiedOn,
              source: updated.source,
            },
          };
          return send({ decision });
        }
        return r.fulfill({
          status: 409,
          json: { success: false, error: { code: "LISTING_CHANGED" } },
        });
      }
      return r.abort();
    });
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    try {
      await p.goto(origin + entry + "?view=new");
      await p.getByRole("link", { name: "Review an opportunity" }).click();
      await p.getByText("Official source checks",{exact:true}).click();
      p.once("dialog",dialog=>dialog.dismiss());
      await click("Enable daily checks");
      assert.equal(monitored.version,0);
      p.once("dialog",dialog=>dialog.accept());
      await click("Enable daily checks");
      await click("Pause daily checks");
      await click("Check now");
      await p.getByText(/Couldn’t find.*Doors at six/).waitFor();
      assert.equal(monitored.enabled,false);
      assert.equal(monitored.version,3);
      await p.getByText("Recent receipts (1)",{exact:true}).click();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await click("Review listing");
      assert.equal(await p.getByRole("combobox",{name:"Listing"}).inputValue(),item.id);
      await p.getByLabel("Proposed value").fill(item.fields.summary);
      await p
        .getByLabel("What does the source say?")
        .fill("Fictional amendment <script>throw 1</script>");
      await p.getByLabel("Date you checked").fill("2026-12-27");
      await click("Preview correction");
      await p.getByText(/Enter a different value/).waitFor();
      p.on("dialog", (dialog) => dialog.accept());
      const chooseField = p.getByRole("combobox", {
        name: "Field",
        exact: true,
      });
      await chooseField.selectOption("closesAt");
      await p.getByLabel("Proposed value").fill("Friday");
      await click("Preview correction");
      await p.getByText(/Use a different closing time/).waitFor();
      await chooseField.selectOption("summary");
      await p.getByLabel("Proposed value").fill("New public session");
      await click("Preview correction");
      await p.getByText(/until someone confirms/).waitFor();
      await click("Edit correction");
      await p
        .getByRole("combobox", { name: "Evidence" })
        .selectOption("confirmed");
      await click("Preview correction");
      assert.equal(calls.length, 0);
      await click("Send to Decisions");
      await p.getByText(/Couldn’t confirm the save/).waitFor();
      await click("Send to Decisions");
      await p.getByText(/Couldn’t confirm the save/).waitFor();
      assert.equal(calls.length, 2);
      assert.equal(calls[0].correction.field, "summary");
      assert.deepEqual(calls[0], calls[1]);
      await click("Refresh listings");
      assert.equal(
        await p.getByLabel("Proposed value").inputValue(),
        "New public session",
      );
      assert.equal(
        await p.getByLabel("Date you checked").inputValue(),
        "2026-12-27",
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.deepEqual(errors, []);
      if (process.argv[2])
        await p.screenshot({
          path: process.argv[2] + "/review-" + width + ".png",
          fullPage: true,
        });
      await click("Preview correction");
      await click("Send to Decisions");
      await p.getByText(/Couldn’t confirm the save/).waitFor();
      assert.deepEqual(calls[2], calls[1]);
      await click("Refresh listings");
      await p.getByText(/The listing changed/).waitFor();
      assert.equal(
        await p
          .getByRole("link", { name: /organiser’s source/ })
          .getAttribute("href"),
        updated.source,
      );
      assert.equal(
        await p.getByLabel("Proposed value").inputValue(),
        "New public session",
      );
      const confidence = p.getByRole("combobox", { name: "Evidence" });
      assert.equal(await confidence.inputValue(), "uncertain");
      assert.equal(await p.getByLabel("Date you checked").inputValue(), "");
      await click("Preview correction");
      assert.equal(
        await p.getByRole("button", { name: "Send to Decisions" }).count(),
        0,
      );
      await p.getByLabel("Date you checked").fill("2026-12-27");
      await click("Preview correction");
      await p.getByText(/until someone confirms/).waitFor();
      await click("Edit correction");
      await confidence.selectOption("confirmed");
      await click("Preview correction");
      await click("Send to Decisions");
      await p.getByRole("radio", { name: "Approve the correction" }).waitFor();
      assert.equal(calls[3].correction.revision, updated.revision);
      assert.equal(calls[3].correction.confidence, "confirmed");
      assert.equal(
        await p
          .getByRole("radio", { name: "Approve the correction" })
          .isChecked(),
        false,
      );
      assert.equal(calls.length, 4);
      await p.getByRole("link", { name: "Revise this correction" }).click();
      await p.getByText(/closing time format changed/).waitFor();
      assert.equal(await chooseField.inputValue(), "closesAt");
      assert(
        await p
          .getByRole("button", { name: "Preview correction" })
          .isDisabled(),
      );
      await chooseField.selectOption("lastDay");
      assert.equal(await chooseField.inputValue(), "lastDay");
      assert.deepEqual(errors, []);
      console.log(
        engine.name(),
        width,
        "preview, unchanged refusal, edit, failed save, retry, changed source and reconfirmation",
      );
    } catch (err) {
      console.error(
        errors,
        (await p.locator("body").innerText()).slice(0, 500),
      );
      throw err;
    }
  } finally {
    await b.close();
  }
}
