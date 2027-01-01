import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { memberIssuer } from "../src/lib/member-access.ts";
import {
  fixture,
  owner,
  a as guest,
  workspace,
} from "./member-access-fixture.mjs";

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
          caption: "Night boat",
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
    const checkPublic = async (visible) => {
      for (const path of ["media", "api/items", "item"]) {
        const route = "/r/" + resource + "/" + path + "/" + item;
        const response = await resourceRoutes(
          new Request(target + route),
          env,
          "/guestbook",
          route,
          source,
        );
        assert.equal(response.status, visible ? 200 : 404, path);
        if (!visible) continue;
        if (path === "media")
          assert.deepEqual(
            PNG.sync.read(Buffer.from(await response.arrayBuffer())).data,
            image.data,
          );
        if (path === "api/items")
          assert.equal((await response.json()).id, item);
        if (path === "item") assert.match(await response.text(), /Night boat/);
      }
    };
    await checkPublic(false);
    assert.equal(
      (
        await f.call(guest, {
          action: "guestbook",
          workspace,
          resource,
          capability: "moderate",
          input: { operation: "list" },
        })
      ).code,
      "FORBIDDEN",
    );
    const approved = await update({
      action: "moderate",
      expectedVersion: active.resource.version,
      item,
      itemRevision: 1,
      status: "approved",
    });
    await checkPublic(true);
    await update({
      action: "moderate",
      expectedVersion: approved.resource.version,
      item,
      itemRevision: 2,
      status: "hidden",
    });
    await checkPublic(false);
    assert.equal(
      (await f.revoke(guest, "guestbook", resource, "contribute")).ok,
      true,
    );
    assert.equal((await send()).code, "FORBIDDEN");
    console.log(
      "Invited viewer, scoped grant, guest moderation refusal, private media, approval, withdrawal and next-request revocation passed.",
    );
  } finally {
    f.close();
  }
}
