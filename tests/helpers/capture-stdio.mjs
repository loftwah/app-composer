// Test transport. Uses the installed EmDash tool definition and route with
// disposable SQLite credentials only. No network or account setup.
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { captureLab } from "./capture-lab.mjs";
const [project, environment, capture] = process.argv.slice(2);
if (!capture) throw Error("Bind one project, environment and capture ID.");
const lab = await captureLab();
lab.issue({ project, environment, capture });
const tool = lab.plugin.mcp.tools.inspect;
const server = new McpServer({ name: "capture-lab", version: "1.0.0" });
server.registerTool(
  lab.plugin.id + "__inspect",
  { description: tool.description, inputSchema: tool.input },
  async (input) => {
    try {
      return {
        content: [
          { type: "text", text: JSON.stringify(await lab.inspect(input)) },
        ],
      };
    } catch {
      return {
        isError: true,
        content: [{ type: "text", text: "Inspection denied." }],
      };
    }
  },
);
process.on("exit", () => lab.close());
await server.connect(new StdioServerTransport());
