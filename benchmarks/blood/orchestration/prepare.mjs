import { cpSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { join, isAbsolute } from "node:path";
const target = process.argv[2];
if (!target || !isAbsolute(target))
  throw Error("Specify an absolute path to a new directory");
mkdirSync(target, { mode: 0o700 });
cpSync(new URL("./source", import.meta.url), target, { recursive: true });
for (const path of readdirSync(target, { recursive: true })) {
  if (path.endsWith(".in"))
    renameSync(join(target, path), join(target, path.slice(0, -3)));
}
