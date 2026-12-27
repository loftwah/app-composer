#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";

export async function connectSpin(origin) {
  const client = new Client({ name: "spin-local", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        fileURLToPath(new URL("./sp16-mcp.mjs", import.meta.url)),
        ...(origin ? [origin] : []),
      ],
    }),
  );
  return client;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const client = await connectSpin(process.argv[2]);
  console.log(
    "Pair in Spin. Enter list, a JSON command with session and id, or quit.",
  );
  const lines = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    for await (const line of lines) {
      if (line === "quit") break;
      try {
        const call =
          line === "list"
            ? { name: "spin_list_sessions", arguments: {} }
            : { name: "spin_command", arguments: JSON.parse(line) };
        const response = await client.callTool(call);
        console.log(
          JSON.stringify(response.structuredContent ?? response.content),
        );
      } catch {
        console.log("Check the command and try again.");
      }
    }
  } finally {
    lines.close();
    await client.close();
  }
}
