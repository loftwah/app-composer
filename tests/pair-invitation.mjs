import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { memberIssuer } from "../src/lib/member-access.ts";
import {
  fixture,
  owner,
  a as guest,
  b as reviewer,
  workspace,
} from "./member-access-fixture.mjs";

// Check fresh public reads through either the operator or workspace routes.
export async function checkPublicPostcard(
  request,
  { id, caption, png, PNG },
  visible,
) {
  for (const route of ["/api/items/", "/media/", "/item/"]) {
    const response = await request(route + id);
    assert.equal(response.status, visible ? 200 : 404, route);
    if (!visible) continue;
    if (route === "/api/items/") assert.equal((await response.json()).id, id);
    if (route === "/item/")
      assert.ok((await response.text()).includes(caption));
    if (route === "/media/") {
      const decoded = PNG.sync.read(Buffer.from(await response.arrayBuffer()));
      assert.equal(decoded.width, png.width);
      assert.equal(decoded.height, png.height);
      assert.deepEqual(decoded.data, png.data);
    }
  }
  const collection = await request("/api/items");
  assert.equal(collection.status, 200);
  assert.equal(
    (await collection.json()).items.some((item) => item.id === id),
    visible,
  );
  const wall = await request("/");
  assert.equal(wall.status, 200);
  assert.equal((await wall.text()).includes("/item/" + id), visible);
}

// A workspace invitation and a per-book grant are separate from the public
// postcard code. Use the selected app's own resource and member handlers.
export async function checkInvitedGuest(book, pins, PNG) {
  const source = pins.guestbook;
  const module = (name) =>
    import(pathToFileURL(book.path + "/src/" + name + ".ts").href);
  const { memberServiceRequest } = await module("member-service");
  const { resourceRoutes } = await module("resources");
  const f = fixture(pins);
  try {
    const resource = "fictional-invited-book";
    const target = memberIssuer + "/guestbook";
    const { RESOURCE_ACCOUNT_ID: account, RESOURCE_ENVIRONMENT: environment } =
      f.runtime;
    const env = {
      DB: book.DB,
      MEDIA: book.MEDIA,
      RESOURCE_ACCOUNT_ID: account,
      RESOURCE_ENVIRONMENT: environment,
      OWNER_API_TOKEN: "fictional-owner-token",
      MEMBER_SERVICE_TOKEN: f.runtime.GUESTBOOK_MEMBER_TOKEN,
      MEMBER_ISSUER: memberIssuer,
      PUBLIC_ORIGIN: memberIssuer,
    };
    f.runtime.GUESTBOOK_MEMBERS = {
      fetch: (req) => memberServiceRequest(req, env, source),
    };
    const update = async (command) => {
      const route = "/api/resources/" + resource;
      const request = new Request(target + route, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + env.OWNER_API_TOKEN,
          "X-Composer-Workspace": workspace,
          "X-Composer-Account": account,
          "X-Composer-Environment": environment,
          "X-Composer-Source": source,
          "X-Composer-Target": target,
        },
        body: JSON.stringify({ operationId: crypto.randomUUID(), ...command }),
      });
      const result = await resourceRoutes(
        request,
        env,
        "/guestbook",
        route,
        source,
      );
      assert.equal(result.status, 200, command.action);
      return result.json();
    };
    await update({ action: "create" });
    const staged = await update({
      action: "stage",
      expectedVersion: 0,
      configuration: {
        title: "Invitation fixture",
        intro: "Fictional only",
        theme: "daylight",
        layout: "grid",
        guestAccess: "postcards",
      },
    });
    const active = await update({
      action: "activate",
      expectedVersion: 1,
      configurationRevision: staged.configuration.revision,
      configurationDigest: staged.configuration.digest,
    });
    f.sqlite
      .prepare(
        "INSERT INTO creator_app_resources(id,workspace_id,app,account_id,environment,target,state) VALUES(?,?,'guestbook',?,?,?,'ready')",
      )
      .run(resource, workspace, account, environment, target);
    assert.equal(
      (
        await f.call(owner, {
          action: "invite",
          workspace,
          expectedRevision: f.revision(),
          email: guest.email,
          role: "viewer",
        })
      ).ok,
      true,
    );
    const [invite] = (await f.call(guest, { action: "session" }, true))
      .incoming;
    assert.equal(
      (
        await f.call(guest, {
          action: "accept",
          workspace,
          expectedRevision: invite.workspaceRevision,
          invitation: invite.id,
          invitationRevision: invite.revision,
        })
      ).ok,
      true,
    );
    const caption = "Night boat";
    const image = new PNG({ width: 120, height: 90 });
    image.data.fill(220);
    const send = () =>
      f.call(guest, {
        action: "guestbook",
        workspace,
        resource,
        capability: "contribute",
        input: {
          author: "Fixture",
          caption,
          consent: true,
          png: PNG.sync.write(image).toString("base64"),
        },
      });
    assert.equal((await send()).code, "FORBIDDEN");
    assert.equal(
      (await f.grant(guest, "guestbook", resource, "contribute")).ok,
      true,
    );
    const contribution = await send();
    assert.equal(contribution.ok, true, contribution.code);
    assert.equal(contribution.result.status, "pending");
    const item = contribution.result.id;
    const read = (path) => {
      const route = "/r/" + resource + path;
      return resourceRoutes(
        new Request(target + route),
        env,
        "/guestbook",
        route,
        source,
      );
    };
    const wall = "/c/" + staged.configuration.revision + "/";
    const redirect = await read("/");
    assert.equal(redirect.status, 302);
    assert.equal(
      redirect.headers.get("Location"),
      "/guestbook/r/" + resource + wall,
    );
    const checkPublic = (visible) =>
      checkPublicPostcard(
        (path) => read(path === "/" ? wall : path),
        { id: item, caption, png: image, PNG },
        visible,
      );
    await checkPublic(false);
    const review = (actor, input = { operation: "list" }) =>
      f.call(actor, {
        action: "guestbook",
        workspace,
        resource,
        capability: "moderate",
        input,
      });
    assert.equal((await review(guest)).code, "FORBIDDEN");
    f.add(reviewer);
    assert.equal((await review(reviewer)).code, "FORBIDDEN");
    assert.equal(
      (await f.grant(reviewer, "guestbook", resource, "moderate")).ok,
      true,
    );
    const readReview = async (status) => {
      const response = await review(reviewer);
      assert.equal(response.ok, true, response.code);
      const { items, resource } = response.result;
      assert.equal(items.length, 1);
      assert.equal(items[0].id, item);
      assert.equal(items[0].status, status);
      return {
        operation: "moderate",
        operationId: crypto.randomUUID(),
        expectedVersion: resource.version,
        item,
        itemRevision: items[0].revision,
      };
    };
    const pending = await readReview("pending");
    assert.equal(pending.expectedVersion, active.resource.version);
    const approved = await update({
      action: "moderate",
      expectedVersion: active.resource.version,
      item,
      itemRevision: 1,
      status: "approved",
    });
    await checkPublic(true);
    assert.equal(
      (await review(reviewer, { ...pending, status: "rejected" })).code,
      "CONFLICT",
    );
    await checkPublic(true);
    const published = await readReview("approved");
    assert.equal(published.expectedVersion, approved.resource.version);
    const reject = { ...published, status: "rejected" };
    assert.equal((await review(guest, reject)).code, "FORBIDDEN");
    await checkPublic(true);
    const applied = await review(reviewer, reject);
    assert.equal(applied.ok, true, applied.code);
    assert.deepEqual((await review(reviewer, reject)).result, applied.result);
    await checkPublic(false);
    const rejected = await readReview("rejected");
    assert.equal(rejected.itemRevision, published.itemRevision + 1);
    assert.equal(rejected.expectedVersion, published.expectedVersion + 1);
    assert.equal(
      (await f.revoke(reviewer, "guestbook", resource, "moderate")).ok,
      true,
    );
    assert.equal((await review(reviewer)).code, "FORBIDDEN");
    assert.equal(
      (await review(reviewer, { ...rejected, status: "approved" })).code,
      "FORBIDDEN",
    );
    await checkPublic(false);
    const restored = await update({
      action: "moderate",
      expectedVersion: rejected.expectedVersion,
      item,
      itemRevision: rejected.itemRevision,
      status: "approved",
    });
    await checkPublic(true);
    await update({
      action: "moderate",
      expectedVersion: restored.resource.version,
      item,
      itemRevision: rejected.itemRevision + 1,
      status: "hidden",
    });
    await checkPublic(false);
    assert.equal(
      (await f.revoke(guest, "guestbook", resource, "contribute")).ok,
      true,
    );
    assert.equal((await send()).code, "FORBIDDEN");
    await checkPublic(false);
    console.log(
      "Invited viewer, scoped grant, private media, approval, scoped rejection, revoked review refusal, restoration, withdrawal and contribution revocation passed.",
    );
  } finally {
    f.close();
  }
}
