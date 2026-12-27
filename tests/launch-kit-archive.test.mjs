import assert from "node:assert/strict";
import test from "node:test";
import { crc32 as reference } from "node:zlib";
import { crc32, MAX_PACKAGE, unzip, zip } from "../lib/launch-kit/archive.mjs";

test("CRC-32 agrees with ZIP and zlib for unaligned views and partial words", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const bytes = Uint8Array.from({ length: 1028 }, (_, i) => i * 73 + 29);
  for (let offset = 0; offset < 4; offset++) {
    for (let size = 0; size <= 1024; size++) {
      const view = bytes.subarray(offset, offset + size);
      assert.equal(crc32(view), reference(view));
    }
  }
});

test("a full ZIP keeps its checksum and rejects a changed final byte", () => {
  const name = "image.png";
  const data = new Uint8Array(MAX_PACKAGE - 30 - 46 - 22 - 2 * name.length);
  data.fill(173);
  const archive = zip(new Map([[name, data]]));
  assert.equal(archive.length, MAX_PACKAGE);
  assert.equal(new DataView(archive.buffer).getUint32(14, true), reference(data));
  assert.deepEqual(unzip(archive).get(name), data);
  archive[30 + name.length + data.length - 1] ^= 1;
  assert.throws(() => unzip(archive), /checksum failed/);
  assert.throws(() => unzip(archive.subarray(0, -1)));
});
