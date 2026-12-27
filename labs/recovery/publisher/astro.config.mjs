import { defineConfig, sessionDrivers } from "astro/config";
import react from "@astrojs/react";
import emdash, { local } from "emdash/astro";
import { sqlite } from "emdash/db";
export default defineConfig({
  session: { driver: sessionDrivers.memory() },
  integrations: [
    react(),
    emdash({
      database: sqlite({
        url: "file:" + process.env.EXIT_DATA + "/publisher.sqlite",
      }),
      storage: local({
        directory: process.env.EXIT_DATA + "/uploads",
        baseUrl: "/_emdash/api/media/file",
      }),
      toolbar: false,
    }),
  ],
  devToolbar: { enabled: false },
});
