import { dev } from "astro";
const service = await dev({
  server: { host: "localhost", port: 0 },
  logLevel: "error",
});
process.send({ port: service.address.port });
