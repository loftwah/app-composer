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
export async function checkInvitedGuest(book, pins, PNG, openMember) {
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
    const people = await openMember(owner, f);
    const button = (page, name) =>
      page.getByRole("button", { name, exact: true });
    const prepare = async () => {
      await people.locator("input[type=email]").fill(guest.email);
      await button(people, "Prepare invitation").press("Enter");
      await people.getByText(/Invitation prepared/).waitFor();
    };
    await prepare();
    await button(people, "Revoke invitation").press("Enter");
    await people.getByText(/Invitation revoked/).waitFor();
    assert.equal(
      (await f.call(guest, { action: "session" }, true)).incoming.length,
      0,
    );
    await prepare();
    const apps = await openMember(guest, f);
    await button(apps, "Accept workspace invitation").tap();
    await apps.getByText(/No Guestbook actions/).waitFor();
    const grant = async (user, capability) => {
      await button(people, "Refresh access").press("Enter");
      const select = (name, value) =>
        people.getByRole("combobox", { name }).selectOption(value);
      await select(/^Person/, user.id);
      await select(/^App/, "guestbook");
      await select(/^Action/, capability);
      await select(/^Visitor book/, resource);
      await button(people, "Grant selected action").press("Enter");
      await people.getByText(/Selected permission granted/).waitFor();
    };
    const revoke = async (capability) => {
      await button(people, "Revoke " + capability).press("Enter");
      await people.getByText(/Permission revoked/).waitFor();
    };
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
    await grant(guest, "contribute");
    const refresh = () => button(apps, "Refresh my access").tap();
    await refresh();
    await apps.getByLabel("Your message").fill(caption);
    await apps.getByLabel("Public alias").fill("Fixture");
    const submit = button(apps, "Submit for review");
    assert(await submit.isDisabled());
    await apps.getByLabel(/I agree to publish/).check();
    const [receipt] = await Promise.all([
      apps.waitForResponse((response) =>
        response.url().endsWith("/composer-members/write"),
      ),
      submit.tap(),
    ]);
    const { data: contribution } = await receipt.json();
    const submitted = PNG.sync.read(
      Buffer.from(receipt.request().postDataJSON().input.png, "base64"),
    );
    await apps.getByText(/Postcard submitted for review/).waitFor();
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
        { id: item, caption, png: submitted, PNG },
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
    await grant(reviewer, "moderate");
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
    await revoke("moderate");
    assert.equal((await review(reviewer)).code, "FORBIDDEN");
    assert.equal(
      (await review(reviewer, { ...rejected, status: "approved" })).code,
      "FORBIDDEN",
    );
    await checkPublic(false);

    const load = button(apps, "Load contributions");
    await grant(guest, "moderate");
    await refresh();
    await load.tap();
    await apps.getByText("Fixture · rejected").waitFor();
    await revoke("moderate");
    await refresh();
    await load.waitFor({ state: "detached" });
    assert.equal(await button(apps, "Submit for review").isVisible(), true);
    const restored = await update({
      action: "moderate",
      expectedVersion: rejected.expectedVersion,
      item,
      itemRevision: rejected.itemRevision,
      status: "approved",
    });
    await checkPublic(true);
    await grant(guest, "moderate");
    await refresh();
    await load.waitFor();
    assert.equal(
      await apps.getByText("Fixture · rejected").count(),
      0,
      "Restored moderation showed the obsolete decision",
    );
    await load.tap();
    await apps.getByText("Fixture · approved").waitFor();
    await revoke("moderate");
    await button(apps, "Reject").tap();
    await apps.getByText("Fixture · approved").waitFor({ state: "detached" });
    await checkPublic(true);
    await update({
      action: "moderate",
      expectedVersion: restored.resource.version,
      item,
      itemRevision: rejected.itemRevision + 1,
      status: "hidden",
    });
    await checkPublic(false);
    await grant(guest, "moderate");
    await refresh();
    await load.tap();
    await apps.getByText("Fixture · hidden").waitFor();
    for (const [name, status] of [
      ["Approve", "approved"],
      ["Reject", "rejected"],
      ["Approve", "approved"],
      ["Hide", "hidden"],
    ]) {
      await button(apps, name).tap();
      await apps.getByText("Fixture · " + status).waitFor();
      await checkPublic(status === "approved");
    }
    await revoke("moderate");
    // Removing a grant must never retarget a draft, its alias or consent.
    const draft = apps.getByLabel("Your message");
    const consent = apps.getByLabel(/I agree to publish/);
    const selected = apps.getByLabel("Selected visitor book");
    await apps.getByText(/Contribution hidden/).waitFor();
    await draft.fill("Only for this visitor book");
    assert.equal(await apps.getByText(/Contribution hidden/).count(), 0);
    await consent.check();
    await revoke("contribute");
    await refresh();
    await apps.getByText(/You can no longer post/).waitFor();
    assert.equal(await draft.isEditable(), false);
    assert.equal(await draft.inputValue(), "Only for this visitor book");
    const other = "fictional-other-book";
    f.sqlite
      .prepare(
        "INSERT INTO creator_app_resources(id,workspace_id,app,account_id,environment,target,state) VALUES(?,?,'guestbook',?,?,?,'ready')",
      )
      .run(other, workspace, account, environment, target);
    assert((await f.grant(guest, "guestbook", other, "contribute")).ok);
    await refresh();
    await selected.locator("option[value='" + other + "']").waitFor({
      state: "attached",
    });
    assert.equal(await selected.inputValue(), resource);
    assert(await selected.isDisabled());
    assert.equal(await submit.count(), 0);
    await button(apps, "Discard draft").tap();
    await submit.waitFor();
    assert.equal(await selected.inputValue(), other);
    assert.equal(await draft.inputValue(), "");
    assert.equal(await consent.isChecked(), false);
    assert.equal(await apps.getByLabel("Public alias").inputValue(), guest.name);
    await draft.fill("Stay in the second book");
    await consent.check();
    assert((await f.grant(guest, "guestbook", resource, "contribute")).ok);
    assert((await f.revoke(guest, "guestbook", other, "contribute")).ok);
    await refresh();
    await apps.getByText(/You can no longer post/).waitFor();
    assert.equal(await selected.inputValue(), other);
    assert.equal(await draft.inputValue(), "Stay in the second book");
    assert.equal(await submit.count(), 0);
    assert((await f.grant(guest, "guestbook", other, "contribute")).ok);
    await refresh();
    await submit.waitFor();
    assert.equal(await selected.inputValue(), other);
    assert.equal(await draft.inputValue(), "Stay in the second book");
    assert.equal(await consent.isChecked(), false);
    await draft.fill("");
    assert((await f.revoke(guest, "guestbook", other, "contribute")).ok);
    assert((await f.revoke(guest, "guestbook", resource, "contribute")).ok);
    await refresh();
    await apps.getByText(/No Guestbook actions/).waitFor();
    assert.equal((await send()).code, "FORBIDDEN");
    await checkPublic(false);
    console.log(
      "People invitation, cancellation, acceptance, permission changes, My Apps submission, private media, approval, rejection, revoked review refusal, fresh decisions after regrant, restoration, withdrawal and book-specific drafts after access changes passed.",
    );
  } finally {
    f.close();
  }
}
