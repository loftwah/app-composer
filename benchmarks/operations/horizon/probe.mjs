// One event in a fresh local directory. No service, cron entry or stored grant.
import { once } from "node:events";
import { watch } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  probeProject,
  projectMonitors,
} from "../../../src/lib/project-monitors.ts";

const target = projectMonitors.find(
  ({ project }) => project === "app-composer",
);
const url = "https://composer.loftwah.com/healthz";

export async function probeOnce(send = fetch) {
  if (target?.url !== url || target.shape !== "composer")
    throw Error("Unexpected public monitor configuration");
  const root = await mkdtemp(join(tmpdir(), "horizon-event-"));
  const wake = join(root, "wake");
  const scope = new AbortController();
  const receipt = { url, requests: 0, denied: 0, nextWake: null };
  const observe = async () => {
    if (scope.signal.aborted || receipt.requests !== 0) {
      receipt.denied++;
      return;
    }
    receipt.requests++;
    return probeProject(target, Date.now(), (address, init) =>
      send(address, {
        ...init,
        method: "GET",
        credentials: "omit",
        signal: AbortSignal.any([scope.signal, init.signal]),
      }),
    );
  };
  try {
    await writeFile(wake, "ready");
    const watcher = watch(wake, { signal: scope.signal });
    const closed = once(watcher, "close");
    try {
      const event = once(watcher, "change", {
        signal: AbortSignal.timeout(5000),
      });
      receipt.triggeredAt = new Date().toISOString();
      await writeFile(wake, "read");
      await event;
      receipt.probe = await observe();
    } finally {
      scope.abort();
      await closed;
    }
    receipt.stoppedAt = new Date().toISOString();
    await writeFile(wake, "read again");
    // Also deliver a late callback directly so a passing test cannot rely on
    // a race between file system notification and process exit.
    await observe();
    receipt.stopped =
      scope.signal.aborted && receipt.requests === 1 && receipt.denied === 1;
    return receipt;
  } finally {
    scope.abort();
    await rm(root, { recursive: true, force: true });
  }
}
