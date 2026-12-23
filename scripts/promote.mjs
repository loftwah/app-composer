import {promoteComposition} from "./promotion-boundary.mjs";

const args = process.argv.slice(2);
const installedConnections = args.at(-1) === "--installed-connections";
if (installedConnections) args.pop();
if (args.length === 1 && args[0] === "--dry-run") {
  promoteComposition({workspace:process.cwd(),dryRun:true,installedConnections});
} else if (args.length === 0) {
  process.argv.splice(2, 0, "--promote-mount");
  await import("./deploy.mjs");
} else {
  throw Error("Expected compose:promote [--dry-run] [--installed-connections].");
}
