import assert from "node:assert/strict";
import test from "node:test";
import {
  startWith,
  visitAdvice,
  visitObjective,
  reviewTarget,
} from "../src/plugins/stacks/visitor-plan.ts";

const hidden = { id: "private-thing", visible: false };
const book = {
  id: "book-0001",
  app: "guestbook",
  visible: true,
  label: "Family reunion",
  config: { title: "Private event" },
};
const other = {
  ...book,
  id: "book-0002",
  binding: { mode: "shared", shareOf: book.id },
};
const stack = {
  id: "stack-123",
  revision: 3,
  draft: { instances: [hidden, book, other] },
};
const grant = {
  id: "grant-001",
  workspace: "workspace-001",
  owner: { id: "owner" },
  app: book.app,
  state: "active",
  environment: { id: "preview-1", kind: "preview", account: "lab" },
  agent: { id: "helper" },
  rolePack: "programmer",
  expiresAt: "2099-12-25T00:00:00Z",
};
const grants = {
  workspace: { id: grant.workspace, role: "owner" },
  grants: [grant],
  self: "owner",
};

test("order preserves hidden slots, shared references and every other visible position", () => {
  const profile = { id: "links", visible: true };
  const original = [hidden, book, { ...hidden, id: "notes" }, profile, other];
  const changed = startWith(original, other.id);
  assert.deepEqual(
    changed.map((i) => i.id),
    ["private-thing", "book-0002", "notes", "book-0001", "links"],
  );
  assert.equal(changed[1].binding.shareOf, changed[3].id);
  assert.equal(original[1], book);
  assert.equal(startWith(original, hidden.id), original);
  assert.equal(startWith(original, "gone"), original);
  assert.equal(startWith(original, book.id), original);
});

test("only safe position metadata leaves the editor, never labels or customer content", () => {
  const objective = visitObjective(stack, other);
  assert.match(objective, /2 of 2 visible/);
  assert.doesNotMatch(objective, /Family|Private|private-thing|book-0001/);
  assert.throws(() => visitObjective(stack, hidden));
});

test("matching requires this visible app, stack, saved revision, named connection and single investigation", () => {
  const action = {
    op: "investigate",
    target: reviewTarget(stack, book),
    detail: "Show the book first.",
  };
  const response = {
    grant,
    workspace: grant.workspace,
    app: grant.app,
    environment: grant.environment,
    rolePack: grant.rolePack,
    proposer: grant.agent,
    change: { kind: "actions", actions: [action] },
  };
  assert.equal(visitAdvice(response, grants, stack, book), action.detail);
  for (const mismatch of [
    { workspace: "wrong" },
    { app: "showcase" },
    { rolePack: "qa" },
    { proposer: { id: "another" } },
    { environment: { ...grant.environment, account: "wrong" } },
    { grant: { ...grant, id: "other" } },
    { change: { kind: "actions", actions: [action, action] } },
    { change: { kind: "actions", actions: [{ ...action, op: "edit" }] } },
  ])
    assert.equal(
      visitAdvice({ ...response, ...mismatch }, grants, stack, book),
      undefined,
    );
  assert.equal(visitAdvice(response, grants, stack, other), undefined);
  assert.equal(
    visitAdvice(response, grants, { ...stack, revision: 4 }, book),
    undefined,
  );
  assert.equal(
    visitAdvice(response, grants, { ...stack, id: "other" }, book),
    undefined,
  );
  assert.equal(
    visitAdvice(
      response,
      { ...grants, grants: [{ ...grant, state: "revoked" }] },
      stack,
      book,
    ),
    undefined,
  );
  assert.equal(
    visitAdvice(response, { ...grants, self: "viewer" }, stack, book),
    undefined,
  );
});
