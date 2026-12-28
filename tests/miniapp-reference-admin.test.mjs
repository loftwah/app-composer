import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { manageMiniapps } from "../src/lib/miniapp-admin.mjs";
import { parseAdminSecrets } from "../scripts/deployment-target.mjs";

const origin = "https://composer.loftwah.com";
const operatorRevision = "a".repeat(40);
const referenceRevision = {
  guestbook: "8b8747037d01b2b8164e324664d77829a37a413b",
  showcase: "eb7bc26531f26f99416aa5dde55869b8bd2d2bbe",
};
const referenceApps = JSON.parse(
  readFileSync(
    new URL("../config/creator-hub-reference.json", import.meta.url),
    "utf8",
  ),
).apps;
const pins = { guestbook: operatorRevision, showcase: operatorRevision };
const context = (input) => ({
  user: { id: "fictional-owner", role: 50 },
  input,
  request: new Request(origin + "/_emdash/api/plugins/composer-miniapps/read", {
    method: ["snapshot", "preview", "collection-sources"].includes(input.action)
      ? "GET"
      : "POST",
    headers: { Origin: origin, "X-EmDash-Request": "1" },
  }),
});
function service(record, identityRevision) {
  return {
    async fetch(request) {
      record.push(request);
      if (request.url.endsWith("/build.json"))
        return Response.json({
          app: request.url.includes("/guestbook/") ? "guestbook" : "showcase",
          revision: identityRevision,
          dataVersion: 1,
        });
      return Response.json({
        dataVersion: 1,
        config: { title: "Fictional reference" },
        items: [],
        cards: [],
      });
    },
  };
}
function runtime(identityRevision = referenceRevision) {
  const calls = { operator: [], reference: [] };
  const value = {
    PUBLIC_ORIGIN: origin,
    GUESTBOOK: service(calls.operator, operatorRevision),
    SHOWCASE: service(calls.operator, operatorRevision),
    GUESTBOOK_OWNER_TOKEN: "fictional-operator-token",
    SHOWCASE_OWNER_TOKEN: "fictional-operator-token",
    CREATOR_HUB_GUESTBOOK: service(
      calls.reference,
      identityRevision.guestbook,
    ),
    CREATOR_HUB_SHOWCASE: service(calls.reference, identityRevision.showcase),
    CREATOR_HUB_GUESTBOOK_OWNER_TOKEN: "fictional-reference-guestbook-token",
    CREATOR_HUB_SHOWCASE_OWNER_TOKEN: "fictional-reference-showcase-token",
  };
  return { value, calls };
}
const invoke = (input, f, reference = referenceApps) =>
  manageMiniapps(context(input), f.value, { ...pins }, reference);

for (const app of ["guestbook", "showcase"]) {
  test(`the reference ${app} uses its own service, owner token and reviewed pin`, async () => {
    const f = runtime();
    const result = await invoke(
      { app, site: "creator-hub", action: "snapshot" },
      f,
    );
    assert.equal(result.ok, true);
    assert.equal(result.site, "creator-hub");
    assert.equal(result.revision, referenceRevision[app]);
    assert.equal(f.calls.operator.length, 0);
    assert.equal(f.calls.reference.length, 2);
    assert.equal(
      f.calls.reference[0].url,
      referenceApps[app].origin + `/${app}/build.json`,
    );
    assert.equal(
      f.calls.reference[1].headers.get("Authorization"),
      `Bearer fictional-reference-${app}-token`,
    );
    assert.doesNotMatch(JSON.stringify(result), /fictional-reference/);
  });
}

test("a reference pin mismatch refuses before the owner API is called", async () => {
  const f = runtime({
    guestbook: referenceRevision.guestbook,
    showcase: operatorRevision,
  });
  const result = await invoke(
    { app: "showcase", site: "creator-hub", action: "snapshot" },
    f,
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "SOURCE");
  assert.ok(result.message.includes(operatorRevision));
  assert.ok(result.message.includes(referenceRevision.showcase));
  assert.equal(f.calls.reference.length, 1);
  assert.equal(f.calls.reference[0].headers.get("Authorization"), null);
  assert.equal(f.calls.operator.length, 0);
});

test("an invalid release identity is refused without reflecting provider text", async () => {
  const invalidRevision = "FICTIONAL_UNRELATED_FIELD";
  const f = runtime({
    guestbook: referenceRevision.guestbook,
    showcase: invalidRevision,
  });
  const result = await invoke(
    { app: "showcase", site: "creator-hub", action: "snapshot" },
    f,
  );
  assert.equal(result.code, "SOURCE");
  assert.doesNotMatch(result.message, new RegExp(invalidRevision));
  assert.equal(f.calls.reference.length, 1);
  assert.equal(f.calls.reference[0].headers.get("Authorization"), null);
});

test("the operator pair remains the default and keeps its own connections", async () => {
  const f = runtime();
  const result = await invoke({ app: "showcase", action: "snapshot" }, f);
  assert.equal(result.ok, true);
  assert.equal(result.site, "operator");
  assert.equal(result.revision, operatorRevision);
  assert.equal(f.calls.reference.length, 0);
  assert.equal(f.calls.operator.length, 2);
  assert.equal(
    f.calls.operator[1].headers.get("Authorization"),
    "Bearer fictional-operator-token",
  );
});

test("reference collection controls are refused without touching either app", async () => {
  const f = runtime();
  const result = await invoke(
    { app: "showcase", site: "creator-hub", action: "collection-sources" },
    f,
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, "INVALID");
  assert.equal(f.calls.reference.length, 0);
  assert.equal(f.calls.operator.length, 0);
});

test("an unknown site or missing reference configuration fails closed", async () => {
  const f = runtime();
  const unknown = await invoke(
    { app: "guestbook", site: "somewhere-else", action: "snapshot" },
    f,
  );
  assert.equal(unknown.code, "INVALID");
  const missing = await invoke(
    { app: "guestbook", site: "creator-hub", action: "snapshot" },
    f,
    {},
  );
  assert.equal(missing.code, "UNAVAILABLE");
  assert.equal(f.calls.reference.length, 0);
  assert.equal(f.calls.operator.length, 0);
});

test("the reviewed reference file and deployment bindings stay in step", async () => {
  const wrangler = JSON.parse(
    readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
  );
  const services = Object.fromEntries(
    wrangler.services.map((entry) => [entry.binding, entry.service]),
  );
  assert.equal(services.CREATOR_HUB_GUESTBOOK, "creator-hub-guestbook");
  assert.equal(services.CREATOR_HUB_SHOWCASE, "creator-hub-showcase");
  assert.deepEqual(wrangler.env.preview.services, []);
  assert.equal(referenceApps.guestbook.commit, referenceRevision.guestbook);
  assert.equal(referenceApps.showcase.commit, referenceRevision.showcase);
  assert.equal(
    referenceApps.guestbook.origin,
    "https://creator-hub-guestbook.loftwah.com",
  );
  assert.equal(referenceApps.showcase.origin, "https://creator-hub.loftwah.com");
});

test("the deploy secret gate accepts the reference pair only as a complete set", () => {
  const owner = {
    GUESTBOOK_OWNER_TOKEN: "fictional-operator-guestbook",
    SHOWCASE_OWNER_TOKEN: "fictional-operator-showcase",
  };
  const reference = {
    CREATOR_HUB_GUESTBOOK_OWNER_TOKEN: "fictional-reference-guestbook",
    CREATOR_HUB_SHOWCASE_OWNER_TOKEN: "fictional-reference-showcase",
  };
  assert.deepEqual(
    Object.keys(
      JSON.parse(parseAdminSecrets(JSON.stringify({ ...owner, ...reference }))),
    ).sort(),
    [
      "CREATOR_HUB_GUESTBOOK_OWNER_TOKEN",
      "CREATOR_HUB_SHOWCASE_OWNER_TOKEN",
      "GUESTBOOK_OWNER_TOKEN",
      "SHOWCASE_OWNER_TOKEN",
    ],
  );
  assert.throws(() =>
    parseAdminSecrets(
      JSON.stringify({
        ...owner,
        CREATOR_HUB_GUESTBOOK_OWNER_TOKEN: "fictional-reference-guestbook",
      }),
    ),
  );
  assert.throws(() =>
    parseAdminSecrets(
      JSON.stringify({
        ...owner,
        ...reference,
        UNREVIEWED_OWNER_TOKEN: "fictional-unreviewed",
      }),
    ),
  );
});

test("card moves require and forward the displayed order to Linkarooie", async () => {
  const f = runtime();
  const move = { site: "operator", app: "showcase", action: "reorder", ids: ["b", "a"] };
  for (const expectedOrder of [undefined, ["a"], ["a", "a"], ["a", "c"]]) {
    assert.equal((await invoke({ ...move, expectedOrder }, f)).code, "INVALID");
  }
  assert.equal(f.calls.operator.length, 0);
  const expectedOrder = ["a", "b"];
  await invoke({ ...move, expectedOrder }, f);
  assert.equal(f.calls.operator.length, 2);
  assert.deepEqual(await f.calls.operator[1].json(), { ids: move.ids, expectedOrder });
});

test("restore requires the reviewed operator app, native owner and confirmed result",async()=>{
 const input={action:"restore-collection",app:"showcase",site:"operator",restore:{action:"review",mode:"merge",omitUnavailable:false,file:{dataVersion:1}}};
 const calls=[];
 let receipt={ok:true,review:{version:1}};
 const target=runtime().value;
 target.SHOWCASE={async fetch(request){
 calls.push(request);
 if(request.url.endsWith("/build.json"))return Response.json({app:"showcase",revision:operatorRevision,dataVersion:1});
 return Response.json(receipt);
 }};
 for(const invalid of [{...input,app:"guestbook"},{...input,site:"creator-hub"},{...input,restore:{action:"execute"}}])assert.equal((await manageMiniapps(context(invalid),target,pins,referenceApps)).ok,false);
 const denied=context(input);denied.user.role=10;
 assert.equal((await manageMiniapps(denied,target,pins)).ok,false);
 const machine=context(input);machine.request.headers.set("Authorization","Bearer fictional");
 assert.equal((await manageMiniapps(machine,target,pins)).ok,false);
 assert.equal(calls.length,0);
 assert.equal((await manageMiniapps(context(input),target,pins)).ok,true);
 assert.equal(calls[1].url,origin+"/showcase/api/restore-collection");
 assert.deepEqual(await calls[1].json(),input.restore);
 const apply={...input,restore:{...input.restore,action:"apply"}};
 assert.equal((await manageMiniapps(context(apply),target,pins)).ok,false);
 receipt={ok:true,restored:true};
 assert.equal((await manageMiniapps(context(apply),target,pins)).restored,true);
});

test("Linkarooie identity reaches only the selected operator service after field validation",async()=>{
 const f=runtime();
 const settings={app:"showcase",site:"operator",action:"settings",title:"River",intro:"On foot",theme:"system",layout:"profile",bio:"Walking the coast.",instagram:"https://instagram.com/example",socialOrder:"instagram,mastodon",accent:"lagoon",shareDescription:"A field journal"};
 for (const invalid of [{instagram:"https://other.test/river"},{socialOrder:"instagram,instagram"},{accent:"invalid"},{site:"creator-hub"},{app:"guestbook"}])assert.equal((await invoke({...settings,...invalid},f)).ok,false);
 assert.equal(f.calls.reference.length,0);assert.equal(f.calls.operator.length,0);
 await invoke(settings,f);
 assert.equal(f.calls.operator.length,2);
 const sent=await f.calls.operator[1].json();
 for(const k of ["theme","bio","instagram","socialOrder","accent","shareDescription"])assert.equal(sent[k],settings[k]);
});
