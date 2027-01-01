import { defineConfig, sessionDrivers } from "astro/config";
import node from "@astrojs/node";
import react from "@astrojs/react";
import emdash, { s3 } from "emdash/astro";
import { postgres } from "emdash/db";

export default defineConfig({
  output: "server",
  session: {
    driver: sessionDrivers.redis({ host: "sessions", port: 6379 }),
    ttl: 900,
  },
  adapter: node({ mode: "standalone" }),
  integrations: [
    react(),
    emdash({
      database: postgres({ host: "db", database: "cms", user: "cms" }),
      storage: s3(),
    }),
  ],
});
