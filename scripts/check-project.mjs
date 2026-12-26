import { spawn } from "node:child_process";
import { once } from "node:events";

async function check(command, args) {
  const child = spawn(command, args, { stdio: "inherit" });
  const [code, signal] = await once(child, "close");
  if (signal) console.error(command, "stopped by", signal);
  if (code !== 0) process.exitCode = code ?? 1;
}

await Promise.all([
  check("astro", ["check"]),
  check("pnpm", ["lint"]),
]);
