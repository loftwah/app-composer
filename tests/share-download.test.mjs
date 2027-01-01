import assert from "node:assert/strict";
import test from "node:test";
import { shareDownload } from "../src/lib/share-download.ts";

const name = "Chance-of-Barry.mp4";
const size = 62579899;
const etag = "0503f94763bbda178377a87e274f0dda";

test("two ranges cannot splice a replacement into a reviewed short", async () => {
  let metadata = { size, etag };
  let contents = "ABCD";
  let sendBody = true;
  let condition;
  const bucket = {
    head: async () => metadata,
    get: async (_, { onlyIf, range }) => {
      condition = onlyIf;
      if (!sendBody) return metadata;
      return {
        ...metadata,
        body: new Response(
          contents.slice(range.offset, range.offset + range.length),
        ).body,
      };
    },
  };
  function read(range, method = "GET") {
    return shareDownload(
      bucket,
      name,
      new Request("https://example.org/", { method, headers: { range } }),
    );
  }
  const first = await read("bytes=0-1");
  assert.equal(first.status, 206);
  assert.equal(first.headers.get("Content-Range"), "bytes 0-1/62579899");
  assert.equal(first.headers.get("Content-Length"), "2");
  assert.equal(await first.text(), "AB");
  assert.deepEqual(condition, { etagMatches: etag });
  assert.equal((await read("bytes=2-3", "HEAD")).status, 200);
  assert.equal(await (await read("bytes=2-3")).text(), "CD");
  contents = "WXYZ";
  for (metadata of [{ size, etag: "new" }, { size: size - 1, etag }, null]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await read("bytes=2-3", method);
      assert.equal(response.status, 503);
      assert.equal(response.body, null);
    }
  }
  metadata = { size, etag };
  sendBody = false;
  assert.equal((await read("bytes=2-3")).status, 503);
  assert.equal((await read("bytes=62579899-")).status, 416);
});

test("the combined archive checks each backing revision independently", async () => {
  const request = new Request("https://example.org/", { method: "HEAD" });
  let count = 0;
  const bucket = {
    head: async () =>
      ++count === 1
        ? { size: 142953963, etag: "61c71c635e17f057fa46b0b83d7d77ab" }
        : { size: 107363193, etag: "replaced" },
  };
  assert.equal(
    (await shareDownload(bucket, "Loftwah-TV.zip", request)).status,
    503,
  );
  assert.equal(count, 2);
  assert.equal(
    (await shareDownload(bucket, "unknown.zip", request)).status,
    404,
  );
});

test("private inventory and download route agree on a same-size replacement", async () => {
  const { compareBucket } = await import("../scripts/share-watch-report.mjs");
  const release = { revision: "a".repeat(40), rows: [] };
  const key = "share/loftwah-shorts-v1/" + name;
  const compare = (tag) => compareBucket(release, [{ key, size, etag: tag }]);
  assert.equal((await compare(etag)).downloads.confirmed, 1);
  assert.equal((await compare("replacement")).downloads.confirmed, 0);
});
