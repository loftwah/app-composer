import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseShelf,
  appendReviews,
  readReview,
} from "../src/lib/shortlist-library.ts";
const sample = {
  name: "Two covers",
  note: "Keep the green one.",
  ids: ["a", "b"],
  choice: "b",
};
test("a portable review keeps the order and strips external URLs and unknown fields", () => {
  assert.deepEqual(
    parseShelf(
      JSON.stringify({
        version: 1,
        boards: [{ ...sample, image: "https://example.com/" }],
      }),
    ),
    [sample],
  );
  assert.deepEqual(appendReviews([sample], [sample]), [sample]);
  assert.equal(appendReviews([sample], [{ ...sample, note: "" }]).length, 2);
});
test("invalid artwork, picks and oversized imports fail before the collection changes", () => {
  for (const edit of [
    { ids: ["a", "a"] },
    { ids: ["../x"] },
    { choice: "other" },
    { name: " " },
    { note: "ü".repeat(501) },
    { ids: ["a", "b", "c", "d", "e"] },
  ]) {
    assert.throws(() => readReview({ ...sample, ...edit }));
  }
  const full = Array.from({ length: 24 }, (_, i) => ({
    ...sample,
    name: String(i),
  }));
  assert.throws(() => appendReviews(full, [sample]));
  assert.equal(full.length, 24);
});
