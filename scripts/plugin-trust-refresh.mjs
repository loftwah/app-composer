// Read-only, bounded discovery. Emits a review candidate; never writes the
// shipped snapshot, installs code, fetches artifacts or reads private inventory.
// The refresh mapping is shared with the scheduled Worker.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { refreshPluginTrust } from "../src/lib/plugin-trust-refresh.ts";

const aggregator = "https://registry.emdashcms.com";
export async function registryFetch(input, init, fetcher = fetch) {
  const url = new URL(input instanceof Request ? input.url : input);
  if (
    url.origin !== aggregator ||
    !url.pathname.startsWith("/xrpc/") ||
    (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase() !== "GET"
  )
    throw Error("Discovery target refused");
  const response = await fetcher(input, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || !response.body) throw Error("Discovery unavailable");
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 512 * 1024) throw Error("Discovery response too large");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return new Response(Buffer.concat(chunks), {
    status: response.status,
    headers: response.headers,
  });
}

export async function installedDiscovery(fetcher = fetch) {
  const requireEmdash = createRequire(import.meta.resolve("emdash"));
  const clientPackage = JSON.parse(
    readFileSync(
      new URL(
        "../../package.json",
        pathToFileURL(
          requireEmdash.resolve("@emdash-cms/registry-client/discovery"),
        ),
      ),
      "utf8",
    ),
  );
  // Resolve the exact dependency already installed by EmDash, never acquire a
  // second registry package or execute registry configuration.
  if (clientPackage.version !== "0.7.3")
    throw Error("Unreviewed registry client version");
  const { DiscoveryClient } = await import(
    requireEmdash.resolve("@emdash-cms/registry-client/discovery")
  );
  return new DiscoveryClient({
    aggregatorUrl: aggregator,
    fetch: (input, init) => registryFetch(input, init, fetcher),
  });
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    if (process.argv.length !== 2)
      throw Error("This command accepts no target overrides.");
    const discovery = await installedDiscovery();
    const { dependencies } = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    );
    const input = JSON.parse(
      readFileSync(
        new URL("../src/data/plugin-trust-20261107.json", import.meta.url),
        "utf8",
      ),
    );
    input.host = {
      emdash: dependencies.emdash,
      cloudflare: dependencies["@emdash-cms/cloudflare"],
      astro: dependencies.astro,
    };
    const output = await refreshPluginTrust(input, discovery);
    console.log(JSON.stringify(output, null, 2));
    if (output.packages.some((plugin) => plugin.refreshFailed))
      process.exitCode = 1;
  } catch {
    console.error(
      "Registry refresh unavailable. Keep the previous dated observation and retry after checking the selected source and official registry.",
    );
    process.exitCode = 1;
  }
}
