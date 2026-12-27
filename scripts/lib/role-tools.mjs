// Enumerate installed plugin contracts without connecting to a workspace.
// The runtime normally receives these two virtual modules from Astro.
import { registerHooks } from "node:module";
import { creatorPlugin } from "../../src/lib/creator-plugin.ts";
import { agentToolInputs } from "../../src/lib/agent-proposals.ts";

export async function roleTools() {
  const plugin = creatorPlugin("offline", {});
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (
        ["virtual:emdash/build", "virtual:emdash/config"].includes(specifier)
      ) {
        return {
          url: "data:text/javascript,export const devServer = false; export default null",
          shortCircuit: true,
        };
      }
      return next(specifier, context);
    },
  });
  try {
    const { EmDashRuntime } =
      await import("emdash/internal/plugin-test-runtime");
    const tools = await EmDashRuntime.prototype.getPluginMcpTools.call(
      {
        configuredPlugins: [plugin],
        sandboxedPluginEntries: [],
      },
      plugin.id,
    );
    return Object.entries(agentToolInputs).map(([action, schema]) => {
      const tool = tools.find((entry) => entry.inputSchema === schema);
      if (!tool || tool.destructive) throw Error("Missing proposal tool");
      const { required, properties } = schema.toJSONSchema();
      return {
        action,
        name: tool.mcpName,
        description: tool.description,
        permission: tool.permission,
        required,
        optional: Object.keys(properties).filter(
          (key) => !required.includes(key),
        ),
      };
    });
  } finally {
    hooks.deregister();
  }
}
