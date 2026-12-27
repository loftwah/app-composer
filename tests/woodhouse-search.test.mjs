import assert from "node:assert/strict";
import test from "node:test";
import inventory from "../docs/portfolio/woodhouse-inventory-20261116.json" with { type: "json" };
import { woodhouseSearch } from "../src/lib/woodhouse-search.ts";

const projects = inventory.projects.map(({ id }) => id);
const base = "https://woodhouse.loftwah.com/share";
const recover = (input) => woodhouseSearch(input, projects, 100);

test("rebuild only the public search and reviewed project from the saved address", () => {
  assert.deepEqual(
    recover(
      base +
        "/?artQ=right+lantern&artProject=bubbles&token=private&artPage=8#personal",
    ),
    {
      href: "/share?art=right+lantern&project=bubbles",
      query: "right lantern",
      project: "bubbles",
    },
  );
  for (const id of projects) {
    assert.equal(recover(base + "?project=" + id).href, "/share?project=" + id);
  }
  assert.equal(
    recover(base + "?artQ=R%26B%2B%23&qa=private").href,
    "/share?art=R%26B%2B%23&analytics=off",
  );
  assert.equal(
    recover(base + "?artProject=max&analytics=off").href,
    "/share?project=max&analytics=off",
  );
});

test("reject foreign, ambiguous, unsupported and overlong bookmarks", () => {
  for (const url of [
    "http://woodhouse.loftwah.com/share?artQ=apple",
    "https://me@woodhouse.loftwah.com/share?artQ=apple",
    "https://woodhouse.loftwah.com.example/share?artQ=apple",
    base + "/preview/?artQ=apple",
    base + "?artType=art",
    base + "?artQ=%20",
    base + "?artQ=test&artProject=unknown",
    base + "?artQ=a&artQ=b",
    base + "?artProject=bubbles&project=fighter",
    base + "?artProject=max&artProject=max",
    base + "?artQ=a%00b",
    base + "?artQ=%EF",
    base + "?artQ=" + "x".repeat(101),
    base + "?artQ=a&x=" + "x".repeat(4096),
  ])
    assert.equal(recover(url), null);
});
