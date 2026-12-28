// Compare two private registration files. Paths and hashes remain local.
import { readFileSync } from "node:fs";
import { releaseChanges } from "../src/lib/share-release-changes.ts";
const inputs = process.argv.slice(2);
if (inputs.length !== 2)
  throw Error("Choose the earlier and current release exports.");
const [saved, current] = inputs.map((path) =>
  JSON.parse(readFileSync(path, "utf8")),
);
console.log(JSON.stringify(releaseChanges(saved, current)));
