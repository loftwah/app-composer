import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { readCfOutput } from "./cf-output.mjs";

const mode = process.env.CLOUDFLARE_ENV || "production";
if (!["production", "preview"].includes(mode))
  throw Error("Unsupported build mode");
const cfg = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const env = { ...process.env };
delete env.CLOUDFLARE_ENV;
execFileSync("cf", ["build", "--mode", mode], { stdio: "inherit", env });
readCfOutput(process.cwd(), cfg, mode);
import { packInstrument } from "./sp16-release.mjs";
packInstrument(".cloudflare/output/v1/workers/default/assets/sp16");

import {guardSpinArchive} from "./lib/guard-spin-archive.mjs";
await guardSpinArchive(".cloudflare/output/v1/workers/default/assets",
  JSON.parse(readFileSync("src/lib/spin-share-20261127.json","utf8")));
