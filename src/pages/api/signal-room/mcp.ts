import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import build from "../../../lib/build.json";
import { composerOrigin } from "../../../lib/public-pages.mjs";
import { listImportantLinks } from "../../../lib/important-links.mjs";
import { signalReadingPath } from "../../../lib/signal-reading.mjs";
import {
  readSignalRoom, signalReadingInput, signalReadingSelection, signalRoomInput, signalSelection,
} from "../../../lib/signal-room";

import { analyticsProjectInput } from "../../../lib/project-analytics-contract";
import { analyticsSelection, readAnalyticsUsage } from "../../../lib/project-analytics";

const mcp = createMcpHandler(() => {
  const server = new McpServer({ name: "maestro-signal-room", version: "1.0.0" });
  server.registerTool("list_important_links", {
    description: "List the important public Maestro links for building with an agent, finding projects and getting help or release evidence.",
    inputSchema: {},
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  }, async () => {
    const links = listImportantLinks();
    return { content: [{ type: "text", text: JSON.stringify(links) }], structuredContent: links };
  });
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
  server.registerTool("read_signal_day", {
    description: "Read one public Signal Room measurement for a UTC day and return a link that opens the same reading. Use read_signal_room to find the project’s measure keys.",
    inputSchema: signalReadingInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  }, async (input) => {
    const selection = signalReadingSelection(input);
    if (!selection) {
      return { isError: true, content: [{ type: "text", text: "Choose a measure from that project and a UTC date within the selected week." }] };
    }
    const { project, period, metric: key, date } = selection;
    const snapshot = await readSignalRoom(selection, env, build.commit);
    const metric = snapshot.metrics.find((entry) => entry.key === key);
    const reading = {
      project,
      date,
      metric: key,
      label: metric?.label,
      unit: metric?.unit,
      definition: metric?.definition,
      quality: metric?.quality ?? "unavailable",
      point: metric?.days.find((day) => day.date === date) ?? null,
      deliveryNote: snapshot.deliveryNotes.find((note) => note.date === date),
      source: snapshot.source,
      url: new URL(signalReadingPath(project, period, key, date), composerOrigin).href,
    };
    return { content: [{ type: "text", text: JSON.stringify(reading) }], structuredContent: reading };
  });
  server.registerTool("compare_project_activity", {
    description: "Read public project usage for 7 or 30 closed UTC days. Compare with the immediately preceding equal window when both sets of daily values are complete and comparable. Missing data and ineligible comparisons are null.",
    inputSchema: analyticsProjectInput,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  }, async (input) => {
    const selection = analyticsSelection(input);
    if (!selection || !selection.project.endpoint) {
      return { isError: true, content: [{ type: "text", text: "Choose a project with a public report and 7 or 30 closed UTC days." }] };
    }
    const report = await readAnalyticsUsage(selection, env, build.commit);
    return { content: [{ type: "text", text: JSON.stringify(report) }], structuredContent: report };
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
