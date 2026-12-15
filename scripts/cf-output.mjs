import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";

export const productionSecretNames = [
  "CF_ACCESS_AUDIENCE",
  "COMPOSER_PROFILE_BRIDGE_TOKEN",
  "CREATOR_HUB_GUESTBOOK_OWNER_TOKEN",
  "CREATOR_HUB_SHOWCASE_OWNER_TOKEN",
  "EMDASH_ENCRYPTION_KEY",
  "GUESTBOOK_MEMBER_TOKEN",
  "GUESTBOOK_OWNER_TOKEN",
  "MEDIA_AGENT_TOKEN",
  "MEDIA_STUDIO_BRIDGE_SECRET",
  "MEDIA_STUDIO_ORIGIN",
  "OWNER_API_TOKEN",
  "OYSTER_MEDIA_INSTALLATION",
  "OYSTER_ORIGIN",
  "OYSTER_OWNER_KEY",
  "RESEND_ALLOWED_RECIPIENTS",
  "RESEND_API_KEY",
  "RESEND_FROM_ADDRESS",
  "SHOWCASE_OWNER_TOKEN",
  "USAGE_TOKENS",
  "WOODHOUSE_GITHUB_TOKEN",
];

export function expectedOutput(cfg, mode = "production") {
  if (!["preview", "production"].includes(mode))
    throw Error("Unknown deployment mode");
  const selected = mode === "preview" ? cfg.env.preview : cfg;
  const env = {};
  for (const [key, value] of Object.entries(selected.vars))
    env[key] = { type: "text", value };
  for (const db of selected.d1_databases) {
    if (db.migrations_dir !== "migrations")
      throw Error("Unexpected D1 migration directory");
    env[db.binding] = {
      type: "d1",
      name: db.database_name,
      id: db.database_id,
    };
  }
  for (const kv of selected.kv_namespaces)
    env[kv.binding] = { type: "kv", id: kv.id };
  for (const bucket of selected.r2_buckets)
    env[bucket.binding] = { type: "r2", name: bucket.bucket_name };
  for (const service of selected.services) {
    env[service.binding] = { type: "worker", worker: service.service };
    if (service.entrypoint)
      env[service.binding].exportName = service.entrypoint;
  }
  for (const limit of selected.ratelimits)
    env[limit.name] = {
      type: "rate-limit",
      namespace: limit.namespace_id,
      simple: limit.simple,
    };
  if (mode === "production")
    for (const name of productionSecretNames) env[name] = { type: "secret" };
  env[cfg.assets.binding] = { type: "assets" };
  const worker = {
    name: selected.name,
    compatibilityDate: cfg.compatibility_date,
    compatibilityFlags: cfg.compatibility_flags,
    assets: { runWorkerFirst: cfg.assets.run_worker_first },
    limits: { cpuMs: cfg.limits.cpu_ms },
    observability: {
      enabled: cfg.observability.enabled,
      headSamplingRate: cfg.observability.head_sampling_rate,
    },
    workersDev: selected.workers_dev,
    previewUrls: selected.preview_urls,
    env,
  };
  if (selected.routes.length)
    worker.domains = selected.routes.map((route) => {
      if (!route.custom_domain) throw Error("Unsupported non-domain route");
      return route.pattern;
    });
  if (selected.triggers.crons.length)
    worker.triggers = selected.triggers.crons.map((schedule) => ({
      type: "scheduled",
      schedule,
    }));
  const config = {
    producer: { name: "@cloudflare/vite-plugin", version: "2.0.3" },
    settings: { accountId: cfg.account_id },
    buildContext: { isPreview: false, mode },
  };
  return { config, worker };
}

export function readCfOutput(workspace, cfg, mode = "production") {
  const directory = resolve(workspace, ".cloudflare/output/v1");
  const header = readFileSync(resolve(directory, "config.json"));
  const bundle = readFileSync(
    resolve(directory, "workers/default/worker.config.json"),
  );
  const config = JSON.parse(header);
  const { manifest, ...worker } = JSON.parse(bundle);
  const expected = expectedOutput(cfg, mode);
  if (
    !isDeepStrictEqual(config, expected.config) ||
    !isDeepStrictEqual(worker, expected.worker)
  )
    throw Error(
      "Cloudflare build output differs from the reviewed " + mode + " target.",
    );
  return { config, worker, bytes: Buffer.concat([header, bundle]) };
}
