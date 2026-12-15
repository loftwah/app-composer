import test from "node:test";
import assert from "node:assert/strict";
import { collectionInventory } from "../src/lib/linkarooie-export.ts";

const root = {
  dataVersion: 1,
  presentationVersion: 1,
  config: {
    title: "Fictional profile",
    intro: "An unpublished note",
    theme: "midnight",
    layout: "profile",
    avatar: "https://example.test/private.jpg",
    extension: "do not copy",
  },
  cards: [
    { id: "manual", status: "draft", title: "Private draft" },
    {
      id: "reference",
      status: "published",
      provider: "guestbook",
      sourceState: "unavailable",
    },
    { id: "archive", status: "hidden" },
  ],
  tagCollection: { version: 1, revision: 1, items: [{ label: "Private tag" }] },
  achievementCollection: { version: 1, revision: 0, items: [] },
};
const summary = {
  member: false,
  compatible: true,
  statuses: { published: 1, draft: 1, hidden: 1 },
  references: 1,
  unavailable: 1,
  cards: 3,
  tags: 1,
  milestones: 0,
};

test("only fixed keys and counts leave the collection check", () => {
  assert.deepEqual(collectionInventory(root), summary);
  const { dataVersion, presentationVersion, ...fields } = root;
  assert.deepEqual(
    collectionInventory({
      ...fields,
      ok: true,
      version: 1,
      format: "linkarooie.profile-collection",
      resource: "member-profile",
    }),
    { ...summary, member: true },
  );
});

test("a missing section is unknown, not an empty list, and invalid links fail compatibility", () => {
  assert.deepEqual(
    collectionInventory({
      ...root,
      tagCollection: null,
      config: { ...root.config, website: "javascript:alert(0)" },
    }),
    { ...summary, tags: null, compatible: false },
  );
});

test("unsupported files and ambiguous records never produce a partial count", () => {
  for (const file of [
    null,
    {},
    { ...root, format: "linkarooie.profile-settings" },
    { ...root, dataVersion: 2 },
    { ...root, cards: [null] },
    { ...root, cards: [root.cards[0], root.cards[0]] },
    { ...root, cards: [{ id: "x", status: "pending" }] },
    {
      ...root,
      cards: Array.from({ length: 65 }, (_, i) => ({
        id: String(i),
        status: "draft",
      })),
    },
  ])
    assert.equal(collectionInventory(file), null);
});
