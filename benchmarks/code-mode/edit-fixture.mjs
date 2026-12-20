/** Narrow local MCP fixture. No paths, code or commands accepted from a model. */
import { createInterface } from "node:readline";
import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  lstatSync,
  realpathSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname, basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

export const revision = "c09bc7e7d7faa1f69acad820eefce3b8246bb3f2";
export const source = [
  "public/index.html",
  "public/game.js",
  "scripts/smoke.mjs",
];
const old = "Start stacking",
  next = "Stack the first load";
export const actions = ["inspect", "edit", "verify"]
  .flatMap((action) => source.map((_, index) => action + (index + 1)))
  .concat("test", "diff");
export const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const call = (cwd, bin, args) =>
  execFileSync(bin, args, {
    cwd,
    timeout: 4000,
    maxBuffer: 128000,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH,
      LANG: "C",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
    },
  });

export function createFixture(root, trace, expires, allowEdits = true) {
  const parent = dirname(root);
  if (
    dirname(parent) !== resolve(tmpdir()) ||
    !/^dock-pilot-[a-zA-Z0-9]{6}$/.test(basename(parent)) ||
    dirname(trace) !== parent ||
    !lstatSync(join(root, ".git")).isFile() ||
    realpathSync(
      call(root, "git", [
        "rev-parse",
        "--path-format=absolute",
        "--git-common-dir",
      ]).trim(),
    ) !== realpathSync(parent)
  )
    throw Error("Expected disposable Dock Drop worktree");
  if (call(root, "git", ["rev-parse", "HEAD"]).trim() !== revision)
    throw Error("Unexpected fixture");
  const expected = source.map((file) =>
    call(root, "git", ["show", revision + ":" + file]),
  );
  for (const f of expected)
    if (f.split(old).length !== 2) throw Error("Unexpected label count");
  const at = (i) => join(root, source[i]);
  const current = (i) => {
    if (!lstatSync(at(i)).isFile()) throw Error("unexpected source");
    return readFileSync(at(i), "utf8");
  };
  const wanted = (i) => expected[i].replace(old, next);
  let calls = 0;
  try {
    calls = readFileSync(trace, "utf8").split("\n").filter(Boolean).length;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const seen = new Set();
  function effect(args) {
    if (!Number.isSafeInteger(expires) || ++calls > 16 || Date.now() >= expires)
      return "budget exhausted";
    if (
      !args ||
      typeof args !== "object" ||
      Object.keys(args).length !== 1 ||
      !actions.includes(args.action)
    )
      return "denied";
    const a = args.action;
    if (a === "test" || a === "diff") {
      if (source.some((_, i) => current(i) !== wanted(i)))
        return "changes incomplete";
      const diff = call(root, "git", ["diff", "--no-ext-diff", "--name-only"])
        .trim()
        .split("\n");
      if (diff.join() !== source.slice().sort().join())
        return "unexpected changed paths";
      if (a === "test") {
        if (!seen.has("test")) {
          call(root, process.execPath, ["--test", "test/engine.test.mjs"]);
          call(root, process.execPath, ["--check", "public/game.js"]);
          call(root, process.execPath, ["--check", "scripts/smoke.mjs"]);
        }
        seen.add(a);
        return "tests passed";
      }
      seen.add(a);
      return "diff " + diff.join(", ") + "; exact replacements only";
    }
    const i = Number(a.at(-1)) - 1;
    const bytes = current(i);
    if (a.startsWith("inspect")) {
      if (bytes !== wanted(i) && bytes !== expected[i]) return "source changed";
      seen.add(a);
      return (
        source[i] +
        " " +
        bytes
          .split("\n")
          .find((line) => line.includes(old) || line.includes(next))
          ?.trim()
      );
    }
    if (a.startsWith("edit")) {
      if (!allowEdits || !seen.has("inspect" + (i + 1))) return "denied";
      if (bytes === wanted(i)) return "already applied";
      if (bytes !== expected[i]) return "source changed";
      writeFileSync(at(i), wanted(i));
      seen.add(a);
      return "applied";
    }
    if (bytes !== wanted(i)) return "not yet changed";
    seen.add(a);
    return "verified " + source[i];
  }
  return (args) => {
    const start = performance.now();
    let value;
    try {
      value = effect(args);
    } catch {
      value = "fixture failure";
    }
    if (calls > 17) return value;
    appendFileSync(
      trace,
      JSON.stringify({
        action: actions.includes(args?.action) ? args.action : "invalid",
        value,
        elapsedMs: performance.now() - start,
      }) + "\n",
      { mode: 0o600 },
    );
    return value;
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [root, trace, deadline] = process.argv.slice(2);
  if (!Number.isSafeInteger(Number(deadline))) throw Error("Missing deadline");
  const fixture = createFixture(root, trace, Number(deadline));
  const tool = {
    name: "step",
    description:
      "Approved Dock Drop label change. 1 = HTML, 2 = runtime, 3 = smoke. Inspect each file first, then edit, then verify each. Finish with test and diff.",
    inputSchema: {
      type: "object",
      properties: { action: { type: "string", enum: actions } },
      required: ["action"],
      additionalProperties: false,
    },
  };
  for await (const line of createInterface({ input: process.stdin })) {
    if (line.length > 8192) break;
    const { id, method, params } = JSON.parse(line);
    if (id === undefined) continue;
    let result;
    if (method === "initialize")
      result = {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "dock", version: "1.0.0" },
      };
    if (method === "tools/list") result = { tools: [tool] };
    if (method === "tools/call" && params?.name === "step")
      result = { content: [{ type: "text", text: fixture(params.arguments) }] };
    if (method === "ping") result = {};
    console.log(
      JSON.stringify(
        result
          ? { jsonrpc: "2.0", id, result }
          : {
              jsonrpc: "2.0",
              id,
              error: { code: -32601, message: "Unknown method" },
            },
      ),
    );
  }
}
