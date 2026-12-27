import { constants, closeSync, openSync, fstatSync, readSync } from "node:fs";
import { createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/server";
import {
  serveStdio,
  StdioServerTransport,
} from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { spinSupport } from "../src/lib/spin-support.ts";

const [file, expected, build, ...rest] = process.argv.slice(2);
if (
  !file ||
  !/^[a-f0-9]{64}$/.test(expected) ||
  !/^[a-f0-9]{40}$/.test(build) ||
  rest.length
) {
  process.stderr.write(
    "Save Spin’s Copy technical details text as private JSON. Pass its path, file SHA-256 and expected 40-character build commit. The reader closes access after ten minutes.\n",
  );
  process.exit(2);
}
const expires = performance.now() + 600000;
function inspect() {
  if (performance.now() >= expires) throw Error();
  const fd = openSync(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > 8192) throw Error();
    const buffer = Buffer.alloc(8193);
    const size = readSync(fd, buffer, 0, buffer.length, 0);
    if (size !== info.size) throw Error();
    const bytes = buffer.subarray(0, size);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (sha256 !== expected) throw Error();
    const raw = bytes.toString("utf8").replace(/\r?\n$/, "");
    return { sha256, ...spinSupport(raw, build) };
  } finally {
    closeSync(fd);
  }
}

const server = new McpServer({ name: "spin-support", version: "1.0.0" });
server.registerTool(
  "inspect_spin_details",
  {
    title: "Read the selected Spin report",
    description:
      "Read one private copy of Spin’s technical details. The ten-minute access window starts when the reader opens. The report has no capture time.",
    inputSchema: z.object({}).strict(),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async () => {
    try {
      return { content: [{ type: "text", text: JSON.stringify(inspect()) }] };
    } catch {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "Cannot read this selection. Check the report, digest and build, then reopen the reader.",
          },
        ],
      };
    }
  },
);
serveStdio(() => server, {
  transport: new StdioServerTransport(process.stdin, process.stdout, {
    maxBufferSize: 8192,
  }),
  maxSubscriptions: 0,
  onerror: () =>
    process.stderr.write("The local Spin reader could not read the request.\n"),
});
