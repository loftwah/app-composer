import {promoteComposition} from "./promotion-boundary.mjs";

if (process.argv.length === 3 && process.argv[2] === "--dry-run") {
  promoteComposition({workspace:process.cwd(),dryRun:true});
} else if (process.argv.length === 2) {
  process.argv.push("--promote-mount");
  await import("./deploy.mjs");
} else {
  throw Error("Expected compose:promote with no arguments or --dry-run.");
}
