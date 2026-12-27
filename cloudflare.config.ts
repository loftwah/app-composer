import { readFileSync } from "node:fs";
import { bindings, defineConfig, triggers } from "cf/config";

const inventory = JSON.parse(
  readFileSync(new URL("./wrangler.jsonc", import.meta.url), "utf8"),
);

export default defineConfig(({ mode }) => {
  if (
    !["development", "production", "preview", "test"].includes(
      mode ?? "development",
    )
  )
    throw Error("Unknown Cloudflare mode");
  const preview = mode === "preview";
  const target = preview ? inventory.env.preview : inventory;
  const [db] = target.d1_databases;
  const [media] = target.r2_buckets;
  const [session] = target.kv_namespaces;
  const [limit] = target.ratelimits;
  const service = (name: string) => {
    const item = target.services.find(
      (s: { binding: string }) => s.binding === name,
    );
    return bindings.worker({
      worker: item.service,
      ...(item.entrypoint && { exportName: item.entrypoint }),
    });
  };
  return {
    accountId: inventory.account_id,
    worker: {
      name: target.name,
      compatibilityDate: inventory.compatibility_date,
      compatibilityFlags: inventory.compatibility_flags,
      entrypoint: inventory.main,
      workersDev: target.workers_dev,
      previewUrls: target.preview_urls,
      limits: { cpuMs: inventory.limits.cpu_ms },
      observability: {
        enabled: inventory.observability.enabled,
        headSamplingRate: inventory.observability.head_sampling_rate,
      },
      assets: { runWorkerFirst: inventory.assets.run_worker_first },
      ...(!preview && {
        domains: target.routes.map((r: { pattern: string }) => r.pattern),
        triggers: target.triggers.crons.map((schedule: string) =>
          triggers.scheduled({ schedule }),
        ),
      }),
      env: {
        PUBLIC_ORIGIN: bindings.text(target.vars.PUBLIC_ORIGIN),
        DB: bindings.d1({ name: db.database_name, id: db.database_id }),
        SESSION: bindings.kv({ id: session.id }),
        MEDIA: bindings.r2({ name: media.bucket_name }),
        ASSETS: bindings.assets(),
        ...(!preview && {
          CF_ACCESS_AUDIENCE: bindings.secret(),
          COMPOSER_PROFILE_BRIDGE_TOKEN: bindings.secret(),
          CREATOR_HUB_GUESTBOOK_OWNER_TOKEN: bindings.secret(),
          CREATOR_HUB_SHOWCASE_OWNER_TOKEN: bindings.secret(),
          EMDASH_ENCRYPTION_KEY: bindings.secret(),
          GUESTBOOK_MEMBER_TOKEN: bindings.secret(),
          GUESTBOOK_OWNER_TOKEN: bindings.secret(),
          MEDIA_AGENT_TOKEN: bindings.secret(),
          MEDIA_STUDIO_BRIDGE_SECRET: bindings.secret(),
          MEDIA_STUDIO_ORIGIN: bindings.secret(),
          OWNER_API_TOKEN: bindings.secret(),
          OYSTER_MEDIA_INSTALLATION: bindings.secret(),
          OYSTER_ORIGIN: bindings.secret(),
          OYSTER_OWNER_KEY: bindings.secret(),
          RESEND_ALLOWED_RECIPIENTS: bindings.secret(),
          RESEND_API_KEY: bindings.secret(),
          RESEND_FROM_ADDRESS: bindings.secret(),
          SHOWCASE_OWNER_TOKEN: bindings.secret(),
          USAGE_TOKENS: bindings.secret(),
          WOODHOUSE_GITHUB_TOKEN: bindings.secret(),
          CF_ACCESS_TEAM_DOMAIN: bindings.text(
            target.vars.CF_ACCESS_TEAM_DOMAIN,
          ),
          RESOURCE_ACCOUNT_ID: bindings.text(target.vars.RESOURCE_ACCOUNT_ID),
          RESOURCE_ENVIRONMENT: bindings.text(target.vars.RESOURCE_ENVIRONMENT),
          GUESTBOOK: service("GUESTBOOK"),
          SHOWCASE: service("SHOWCASE"),
          GUESTBOOK_MEMBERS: service("GUESTBOOK_MEMBERS"),
          CREATOR_HUB_GUESTBOOK: service("CREATOR_HUB_GUESTBOOK"),
          CREATOR_HUB_SHOWCASE: service("CREATOR_HUB_SHOWCASE"),
          USAGE_LIMIT: bindings.rateLimit({
            namespace: limit.namespace_id,
            simple: limit.simple,
          }),
        }),
      },
    },
  };
});
