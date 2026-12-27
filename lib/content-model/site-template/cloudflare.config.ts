import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "composer-content-local",
    compatibilityDate: "2026-10-13",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/worker.ts",
    workersDev: false,
    previewUrls: false,
    triggers: [
      triggers.scheduled({
        schedule: "* * * * *",
      }),
    ],
    env: {
      DB: bindings.d1({
        name: "composer-content-local",
        id: "00000000-0000-0000-0000-000000000000",
      }),
      MEDIA: bindings.r2({
        name: "composer-content-local-media",
      }),
      ASSETS: bindings.assets(),
    },
  },
});
