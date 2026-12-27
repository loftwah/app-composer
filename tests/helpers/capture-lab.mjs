import { registerHooks } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { fixture } from "./owner-feedback.mjs";

export async function captureLab() {
  const cleanup = [];
  const { sql, db } = fixture({ after: (fn) => cleanup.push(fn) });
  const runtime = "data:text/javascript,export const env={}; // game capture";
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "cloudflare:workers")
        return { url: runtime, shortCircuit: true };
      return next(specifier, context);
    },
  });
  const { env } = await import(runtime);
  const { createPlugin } =
    await import("../../src/plugins/game-capture.ts").finally(() =>
      hooks.deregister(),
    );
  env.DB = db;
  const plugin = createPlugin();
  const token = "ec_pat_" + randomBytes(32).toString("base64url");
  const owner = { id: "capture-lab", role: 50 };
  return {
    plugin,
    owner,
    close() {
      for (const done of cleanup) done();
    },
    revoke() {
      sql.exec("DELETE FROM _emdash_api_tokens");
    },
    issue(
      { project, environment, capture },
      until = Date.now() + 3600000,
      scope = "mcp:tools:composer-game-capture",
    ) {
      sql
        .prepare("INSERT INTO _emdash_api_tokens VALUES (?,?,?,?,?,?)")
        .run(
          "lab",
          owner.id,
          createHash("sha256").update(token).digest("base64url"),
          "capture:" + project + ":" + environment + ":" + capture,
          JSON.stringify([scope]),
          new Date(until).toISOString(),
        );
    },
    inspect(input, user = owner) {
      return plugin.routes.inspect.handler({
        input,
        user,
        request: new Request("https://example.test/_emdash/api/mcp", {
          method: "POST",
          headers: { Authorization: "Bearer " + token },
        }),
      });
    },
  };
}
