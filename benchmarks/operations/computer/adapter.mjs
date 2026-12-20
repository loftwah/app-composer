import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const dir = fileURLToPath(new URL(".", import.meta.url));
const modules = join(dir, "../../../node_modules/.pnpm");
const { Miniflare, convertV4MiniflareOptions } = require(
  join(
    modules,
    "miniflare@5.20261208.1_@types+node@26.6.5/node_modules/miniflare",
  ),
);
const { build } = require(join(modules, "esbuild@0.28.2/node_modules/esbuild"));

export async function bundle(scratch, entry = join(dir, "worker.mjs")) {
  const result = await build({
    entryPoints: [entry],
    nodePaths: [join(scratch, "node_modules")],
    bundle: true,
    format: "esm",
    platform: "node",
    external: ["cloudflare:*", "node:*"],
    write: false,
    conditions: ["workerd", "worker"],
  });
  return result.outputFiles[0].text;
}

export async function computer(base, script) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      resourcePersistencePath: base,
      isolatedResourcePersistencePath: base,
      workers: [
        {
          name: "local-lab",
          modules: true,
          script,
          compatibilityDate: "2026-10-13",
          compatibilityFlags: ["nodejs_compat"],
          workerLoaders: { LOADER: {} },
          durableObjects: { LAB: { className: "Lab", useSQLite: true } },
          outboundService: () => new Response(null, { status: 403 }),
        },
      ],
    }),
  );
  try {
    const namespace = await mf.getDurableObjectNamespace("LAB", "local-lab");
    return {
      async call(job, input) {
        const object = namespace.get(namespace.idFromName(job));
        const response = await object.fetch("https://local.invalid/", {
          method: "POST",
          body: JSON.stringify(input),
        });
        if (!response.ok) throw Error((await response.text()).slice(0, 400));
        return response.json();
      },
      close: () => mf.dispose(),
    };
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}
