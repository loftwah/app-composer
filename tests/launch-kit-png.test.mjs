import { deflateSync, crc32 as referenceCRC } from "node:zlib";
import assert from "node:assert/strict";
import test from "node:test";
import { PNG } from "pngjs";
import { validatePNG } from "../lib/launch-kit/package.mjs";

test("PNG opacity follows decoded alpha across filters and stream boundaries", async () => {
  const width = 1200,
    height = 9;
  const image = new PNG({ width, height });
  image.data.fill(255);
  for (const colorType of [4, 6]) {
    for (let filterType = 0; filterType <= 4; filterType++) {
      const encode = () => PNG.sync.write(image, { colorType, filterType });
      await validatePNG(encode(), true);
      for (const pixel of [0, 1, width, width + 1, width * height - 1]) {
        image.data[pixel * 4 + 3] = 254;
        const bytes = encode();
        await validatePNG(bytes);
        await assert.rejects(validatePNG(bytes, true), /opaque background/);
        image.data[pixel * 4 + 3] = 255;
      }
    }
  }
});

test("PNG scanlines without opacity checks still enforce every filter and the exact length", async () => {
  const width = 1200,
    height = 9,
    stride = width * 4 + 1;
  const png = PNG.sync.write(new PNG({ width, height }));
  function encode(raw) {
    const compressed = deflateSync(raw);
    const data = Buffer.concat([Buffer.from("IDAT"), compressed]);
    const length = Buffer.alloc(4),
      checksum = Buffer.alloc(4);
    length.writeUInt32BE(compressed.length);
    checksum.writeUInt32BE(referenceCRC(data));
    return Buffer.concat([
      png.subarray(0, 33),
      length,
      data,
      checksum,
      png.subarray(-12),
    ]);
  }
  const rows = Buffer.alloc(stride * height);
  await validatePNG(encode(rows));
  await assert.rejects(validatePNG(encode(rows.subarray(1))), /incomplete/);
  await assert.rejects(
    validatePNG(encode(Buffer.concat([rows, Buffer.alloc(1)]))),
    /exceeds/,
  );
  rows[stride * (height - 1)] = 5;
  await assert.rejects(validatePNG(encode(rows)), /filter/);
});
