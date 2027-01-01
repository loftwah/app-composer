import {
  S3Client,
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const e = process.env;
const Bucket = e.S3_BUCKET;
const client = new S3Client({
  region: e.S3_REGION,
  endpoint: e.S3_ENDPOINT,
  forcePathStyle: true,
  maxAttempts: 1,
  credentials: {
    accessKeyId: e.S3_ACCESS_KEY_ID,
    secretAccessKey: e.S3_SECRET_ACCESS_KEY,
  },
});
if (process.argv[2] === "setup") {
  await client.send(new CreateBucketCommand({ Bucket }));
} else {
  await assert.rejects(
    client.send(new HeadBucketCommand({ Bucket: "other-team" })),
    (err) => err.$metadata.httpStatusCode === 403,
  );
  const Key = process.argv[2];
  const read = async (key) => {
    const result = await client.send(
      new GetObjectCommand({ Bucket, Key: key }),
    );
    return {
      bytes: await result.Body.transformToByteArray(),
      type: result.ContentType,
    };
  };
  const { bytes, type } = await read(Key);
  assert.equal(type, "image/png");
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    process.argv[3],
  );
  const target = "restore/" + Key;
  await client.send(
    new PutObjectCommand({
      Bucket,
      Key: target,
      Body: bytes,
      ContentType: type,
    }),
  );
  assert.deepEqual(await read(target), { bytes, type });
  console.log(
    "Team denied, PNG content type, SHA-256 and restored copy verified",
  );
}
