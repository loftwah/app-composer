import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { readdirSync } from "node:fs";
import {
  bookEdition,
  readBooks,
  bookSource,
} from "../src/lib/guestbook-remix.ts";
import { exportStack } from "../src/lib/stacks.mjs";
import { remix } from "../scripts/remix-guestbook.mjs";

const values = {
  title: "Ocean Friday",
  intro: "Market & workshop",
  theme: "midnight",
  layout: "editorial",
};
test("remix filters out sibling data, shared aliases and access", () => {
  const stack = bookEdition(values);
  const book = stack.document.instances[0];
  book.config.guestAccess = "postcards";
  stack.document.instances.push(
    { ...book, id: "second-book", config: { title: "Private sibling" } },
    {
      ...book,
      id: "third-book",
      config: {},
      binding: { mode: "shared", shareOf: book.id },
    },
  );
  const exported = exportStack({
    draft: stack.document,
    slug: "secret-town",
    revision: 5,
  });
  const books = readBooks(exported);
  assert.equal(books.length, 2);
  const copy = bookEdition(books[0].settings);
  assert.deepEqual(copy, bookEdition(values));
  assert.doesNotMatch(
    JSON.stringify(copy),
    /Private sibling|secret-town|postcards/,
  );
  assert.equal(copy.document.instances[0].config.guestAccess, "closed");
});
test("stale or expanded permissions, unpinned files and unknown settings cannot choose the code", () => {
  for (const change of [
    (x) => delete x.sources,
    (x) => (x.sources[0].source.commit = "0".repeat(40)),
    (x) => x.sources[0].capabilities.push("write"),
    (x) => (x.document.instances[0].config.token = "bad"),
    (x) => (x.document.instances[0].app = "unknown"),
    (x) => (x.document.version = 2),
  ]) {
    const copy = bookEdition(values);
    change(copy);
    assert.throws(() => readBooks(copy));
  }
});
test("unexpected fields, conflicting representations or an unsafe open copy stop before checkout", () => {
  const dir = mkdtempSync(join(tmpdir(), "remix-"));
  const file = join(dir, "input.json"),
    out = join(dir, "out");
  try {
    for (const change of [
      (x) => (x.run = "never"),
      (x) => (x.configuration[0].settings = { title: "different" }),
      (x) => (x.document.instances[0].config.guestAccess = "postcards"),
    ]) {
      const copy = bookEdition(values);
      change(copy);
      writeFileSync(file, JSON.stringify(copy));
      assert.throws(
        () => remix(file, join(dir, "absent"), out),
        /Download one closed/,
      );
      assert(!existsSync(out));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test(
  "independent commit renders the selected defaults with no remote or release binding",
  { skip: !process.env.GUESTBOOK_ROOT },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "book-"));
    try {
      const file = join(dir, "book.json"),
        out = join(dir, "output");
      writeFileSync(
        file,
        JSON.stringify(
          bookEdition({ ...values, title: 'Friday "book" <b>one</b>' }),
        ),
      );
      const result = remix(file, process.env.GUESTBOOK_ROOT, out);
      const git = (...args) =>
        execFileSync("git", args, { cwd: out, encoding: "utf8" }).trim();
      assert.equal(result.base, bookSource.commit);
      assert.equal(result.output, git("rev-parse", "HEAD"));
      assert.notEqual(result.output, result.base);
      assert.equal(git("remote"), "");
      assert.equal(git("status", "--porcelain"), "");
      assert.equal(
        git("show", "HEAD:LICENSE"),
        execFileSync("git", ["show", result.base + ":LICENSE"], {
          cwd: process.env.GUESTBOOK_ROOT,
          encoding: "utf8",
        }).trim(),
      );
      assert.equal(
        JSON.parse(git("show", "HEAD:UPSTREAM.json")).commit,
        result.base,
      );
      assert(!existsSync(join(out, "wrangler.jsonc")));
      assert.throws(() => remix(file, process.env.GUESTBOOK_ROOT, out), {
        code: "EEXIST",
      });
      assert.equal(git("rev-parse", "HEAD"), result.output);
      const { default: app } = await import(
        pathToFileURL(join(out, "src/app.ts")).href
      );
      const sql = new DatabaseSync(":memory:");
      for (const name of readdirSync(join(out, "migrations")).sort())
        sql.exec(readFileSync(join(out, "migrations", name), "utf8"));
      const db = {
        prepare(query) {
          const s = sql.prepare(query);
          return {
            first: async () => s.get(),
            all: async () => ({ results: s.all() }),
          };
        },
      };
      globalThis.BUILD_SHA = result.output;
      try {
        const res = await app.fetch(
          new Request("https://book.example.test/"),
          { DB: db, PUBLIC_ORIGIN: "https://book.example.test" },
          { waitUntil() {} },
        );
        assert.equal(res.status, 200);
        const page = await res.text();
        assert.match(page, /Friday &quot;book&quot; &lt;b&gt;one&lt;\/b&gt;/);
        assert.match(page, /Market &amp; workshop/);
        assert.match(page, /data-theme="dark"/);
        assert.match(page, /Postcards are closed/);
      } finally {
        delete globalThis.BUILD_SHA;
        sql.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
