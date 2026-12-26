import { readFileSync, lstatSync } from "node:fs";
import { checkPair } from "../src/lib/init-pair-targets.mjs";
let result;
try {
  const paths = process.argv.slice(2);
  if (paths.length !== 2) throw Error();
  result = checkPair(
    paths.map((path) => {
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size > 16384) throw Error();
      return JSON.parse(readFileSync(path, "utf8"));
    }),
  );
} catch {
  result = {
    ok: false,
    message: "Choose two local destination JSON files up to 16 KiB each.",
  };
}
console.log(
  JSON.stringify({
    ...result,
    scope: "destination-pair",
    deploymentVerified: false,
  }),
);
if (!result.ok) process.exitCode = 1;
