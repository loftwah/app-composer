import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const types = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/bench.css", ["bench.css", "text/css; charset=utf-8"]],
  ["/bench.mjs", ["bench.mjs", "text/javascript; charset=utf-8"]],
  ["/signal.mjs", ["signal.mjs", "text/javascript; charset=utf-8"]],
  ["/player.mjs", ["player.mjs", "text/javascript; charset=utf-8"]],
]);

export function audioBenchServer() {
  return createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    response.setHeader("Permissions-Policy", "microphone=(), camera=(), geolocation=(), speaker-selection=(self)");
    response.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    if (!/^127\.0\.0\.1:\d+$/.test(request.headers.host ?? "") ||
        (request.headers["sec-fetch-site"] && !["same-origin", "none"].includes(request.headers["sec-fetch-site"]))) {
      response.writeHead(403).end();
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const entry = types.get(request.url);
    if (!entry) {
      response.writeHead(404).end();
      return;
    }
    const [file, type] = entry;
    try {
      const contents = await readFile(new URL(file, import.meta.url));
      response.writeHead(200, { "Content-Type": type, "Content-Length": contents.length });
      response.end(request.method === "HEAD" ? undefined : contents);
    } catch {
      response.writeHead(500).end();
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.argv[2] ?? 4378);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Choose a port from 1024 to 65535");
  const server = audioBenchServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`Tinnitus Lab audio bench (local only): http://127.0.0.1:${port}/`);
  });
}
