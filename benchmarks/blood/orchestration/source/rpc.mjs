import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
export async function setup() {
  const t = new StreamableHTTPClientTransport(
    new URL("http://127.0.0.1:19625/mcp"),
  );
  const c = new Client({ name: "render-check", version: "1.0.0" });
  await c.connect(t);
  return {
    close: async () => {
      await t.terminateSession();
      await c.close();
    },
    call: async (code) => {
      const r = await c.callTool({ name: "execute", arguments: { code } });
      return r.content[0].text;
    },
  };
}
