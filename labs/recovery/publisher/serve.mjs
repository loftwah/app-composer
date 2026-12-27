import { dev } from "astro";
const service = await dev({
  server: { host: "localhost", port: 0 },
  logLevel: "error",
});
if (!service.address) throw new Error("Local publisher failed to start.");
process.send({ port: service.address.port });
