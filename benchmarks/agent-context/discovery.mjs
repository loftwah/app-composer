import { execFileSync, spawn } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";

function command(binary, args) {
  return execFileSync(binary, args, {
    encoding: "utf8", timeout: 10000, maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

async function codex(root) {
  const child = spawn("codex", ["app-server"], {
    stdio: ["pipe", "pipe", "ignore"], timeout: 10000,
  });
  const output = createInterface({ input: child.stdout });
  const send = message => child.stdin.write(JSON.stringify(message) + "\n");
  const errors = () => output.close();
  child.on("error", errors);
  child.stdin.on("error", errors);
  try {
    send({ method: "initialize", id: 1, params: {
      clientInfo: { name: "composer-discovery", version: "1" },
    } });
    for await (const line of output) {
      const message = JSON.parse(line);
      if (message.id === 1 && message.result) {
        send({ method: "initialized" });
        send({ method: "skills/list", id: 2, params: { cwds: [root], forceReload: true } });
      }
      if (message.id === 2) {
        const row = message.result.data[0];
        return { directory: row.cwd, entries: row.skills };
      }
    }
    throw new Error("No skill list");
  } finally {
    output.close();
    child.kill();
  }
}

function opencode(root, binary) {
  const result = JSON.parse(command(binary, [
    "api", "skill.list", "--header", "x-opencode-directory:" + root,
  ]));
  return { directory: result.location.directory, entries: result.data };
}

// Never print private paths, other skills, returned instructions or CLI errors.
export function qualify({ directory, entries }, root, skills, client) {
  if (directory !== root) return { status: "wrong-project" };
  const results = skills.map(({ name, path, source }) => {
    const candidates = entries.filter(entry => entry.name === name);
    const match = candidates[0];
    let status = "resolved";
    if (!match) status = "missing";
    else if (candidates.length > 1) status = "ambiguous";
    else if (match.path !== path) status = "different-source";
    else if (client === "codex" && (match.scope !== "repo" || !match.enabled))
      status = "not-enabled";
    else if (client === "opencode" && match.content?.trim() !==
      source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim()) status = "different-content";
    return { name, status, sourceSha256: createHash("sha256").update(source).digest("hex") };
  });
  const ok = results.length > 0 && results.every(row => row.status === "resolved");
  return { status: ok ? "resolved" : "unconfirmed", results };
}

export async function probe(read, root, skills, client, pause = delay) {
  for (let attempt = 1; ; attempt++) {
    const result = qualify(await read(), root, skills, client);
    if (attempt === 4 || !result.results?.some(row => row.status === "missing"))
      return { ...result, attempts: attempt };
    await pause(300 * attempt);
  }
}

if (import.meta.main) {
  const [, , client, binary = client] = process.argv;
  if (!["codex", "opencode"].includes(client) || (client === "codex" && binary !== client)) {
    console.error("Use codex or opencode [path to the installed OpenCode CLI]");
    process.exit(2);
  }
  try {
    const root = realpathSync(".");
    const files = command("git", ["ls-files", "-z", ".agents/skills"]).split("\0")
      .filter(file => /^\.agents\/skills\/[a-z0-9-]+\/SKILL\.md$/.test(file));
    const skills = files.map(file => ({
      name: file.split("/")[2], path: resolve(file), source: readFileSync(file, "utf8"),
    }));
    const version = command(binary, ["--version"]).match(/\d+\.\d+\.\d+\b/)?.[0];
    const read = () => client === "codex" ? codex(root) : opencode(root, binary);
    const result = await probe(read, root, skills, client);
    console.log(JSON.stringify({ client, version, ...result }, null, 2));
    if (result.status !== "resolved") process.exitCode = 1;
  } catch {
    console.error("Discovery unavailable. Check the CLI and selected checkout.");
    process.exitCode = 1;
  }
}
