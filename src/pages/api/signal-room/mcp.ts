import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import build from "../../../lib/build.json";
import { readSignalRoom, signalRoomInput, signalSelection } from "../../../lib/signal-room";

const mcp = createMcpHandler(() => {
  const server = new McpServer({ name: "maestro-signal-room", version: "1.0.0" });
  server.registerTool("read_signal_room", {
    description: "Read public usage and dated delivery notes for one project and seven closed UTC days. Omit dates for the latest complete week. Null means unavailable. Counts are events and may include repeat visits.",
    inputSchema: signalRoomInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  }, async (input) => {
    const selection = signalSelection(input);
    if (!selection) {
      return { isError: true, content: [{ type: "text", text: "Choose a supported project and seven closed UTC days." }] };
    }
    const snapshot = await readSignalRoom(selection, env, build.commit);
    return {
      content: [{ type: "text", text: JSON.stringify(snapshot) }],
      structuredContent: snapshot,
    };
  });
  return server;
}, { maxRequestBodySize: 8192, responseMode: "json" });

export const POST: APIRoute = ({ request, url }) => {
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== url.origin) return new Response("Origin not allowed.", { status: 403 });
  return mcp.fetch(request);
};

export const ALL: APIRoute = () => new Response("Method not allowed.", {
  status: 405,
  headers: { Allow: "POST" },
});
