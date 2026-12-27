// Offline consumer. Supply the digest from an independently reviewed receipt.
// Keep this file beside postcard-observation.ts using the layout below.
import {createHash} from "node:crypto";
import {readFileSync, statSync} from "node:fs";
import {reviewPostcardExport} from "../src/lib/postcard-observation.ts";

const [, , file, expected] = process.argv;
try {
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 4096 || !/^[a-f0-9]{64}$/.test(expected ?? "")) throw Error();
  const bytes = readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== expected) throw Error();
  const review = reviewPostcardExport(JSON.parse(bytes.toString("utf8")));
  console.log(JSON.stringify(review, null, 2));
} catch {
  console.error("Check the file, its source and the independently reviewed SHA-256.");
  process.exitCode = 1;
}
