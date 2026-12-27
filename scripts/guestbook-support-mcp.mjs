#!/usr/bin/env node
// Only the selected, already exported file. No browser session or remote grant.
import { constants, closeSync, openSync, fstatSync, readSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import {
  serveStdio,
  StdioServerTransport,
} from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import {
  invitationCapture,
  currentCapture,
  supportReport,
  reportDigest,
} from "../src/lib/invitation-report.ts";

const [file, expected, ...rest] = process.argv.slice(2);
if (!file || !/^[0-9a-f]{64}$/.test(expected) || rest.length) {
  process.stderr.write(
    "Choose one private support JSON file and its SHA-256 from App resources.\n",
  );
  process.exit(2);
}
function selected() {
  const fd = openSync(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > 4096) throw Error();
    const buffer = Buffer.alloc(4097);
    const size = readSync(fd, buffer, 0, buffer.length, 0);
    if (size !== info.size) throw Error();
    return buffer.subarray(0, size).toString("utf8");
  } finally {
    closeSync(fd);
  }
}
const server = new McpServer({ name: "guestbook-support", version: "1.0.0" });
server.registerTool(
  "inspect_invitation",
  {
    title: "Read the selected Guestbook check",
    description:
      "Read one private snapshot from App resources, valid for ten minutes. This file cannot establish current membership or live status.",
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
      const raw = selected();
      const { finding, reproduce, limitsOfCheck, ...data } = JSON.parse(raw);
      const report = supportReport(invitationCapture.parse(data));
      if (
        raw !== JSON.stringify(report) ||
        (await reportDigest(report)) !== expected ||
        !currentCapture(report)
      )
        throw Error();
      return { content: [{ type: "text", text: raw }] };
    } catch {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "The selected report is missing, different, unsupported or too old. Ask the owner to check the invitation again and select the new file and digest.",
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
    process.stderr.write(
      "The local Guestbook reader could not read the request.\n",
    ),
});
