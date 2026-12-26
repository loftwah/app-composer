// Optional local-only harness. The existing Composer task owns the draft.
// Pi owns the two turns, including attribution and replay after restart.
import { DurableObject } from "cloudflare:workers";
import { createModels, createProvider } from "@earendil-works/pi-ai/models";
import { AssistantMessageEventStream } from "@earendil-works/pi-ai/utils/event-stream";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { PiHarness } from "agents/harness/pi";
import { Lifecycle } from "agents/lifecycle";
import { classify, step } from "./task.mjs";
import evidence from "./evidence.json";

const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const model = {
  id: "fixture",
  name: "Local classifier",
  provider: "fixture",
  api: "fixture",
  baseUrl: "https://local.invalid",
  reasoning: false,
  input: ["text"],
  cost,
  contextWindow: 16384,
  maxTokens: 512,
};

export class Lab extends DurableObject {
  pi = new PiHarness({
    harness: ({ storage, context, instrument }) => {
      const models = createModels();
      const stream = (_model, transcript) => {
        this.ctx.storage.sql.exec("INSERT INTO calls DEFAULT VALUES");
        const out = new AssistantMessageEventStream();
        const text =
          transcript.messages.filter((item) => item.role === "user").length ===
          1
            ? "Revision 3 is a candidate. The deployment receipt is for revision 2."
            : JSON.stringify(classify(evidence));
        const message = {
          role: "assistant",
          content: [{ type: "text", text }],
          api: model.api,
          provider: model.provider,
          model: model.id,
          timestamp: Date.now(),
          stopReason: "stop",
          usage: { ...cost, totalTokens: 0, cost: { ...cost, total: 0 } },
        };
        // Leave time to observe generation and cancel before completion.
        const finish = () =>
          out.push({ type: "done", reason: "stop", message });
        if (text.startsWith("{")) setTimeout(finish, 500);
        else finish();
        return out;
      };
      models.setProvider(
        createProvider({
          id: model.provider,
          models: [model],
          auth: {
            apiKey: { name: "fixture", resolve: async () => ({ auth: {} }) },
          },
          api: { stream, streamSimple: stream },
        }),
      );
      return Harness.open(
        storage,
        instrument({ models, registry: createRegistry() }),
        context,
      );
    },
    defaults: { model, maxTurns: 1 },
  });
  lifecycle = Lifecycle.install(this).use(this.pi);

  async fetch(request) {
    const { operation, id, actor, cursor } = await request.json();
    const store = this.ctx.storage;
    store.sql.exec("CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY)");
    async function ask(pi, prompt) {
      const receipt = await pi.submit(prompt, {
        operationId: id + "-" + operation,
        entry: { kind: "app.client", data: { actor } },
      });
      const reply = await pi.wait(receipt.operationId);
      if (reply.status !== "done") throw Error("Fixture reply incomplete");
      return reply.text;
    }
    if (operation === "start") {
      await step(store, { id, operation, evidence });
      await ask(this.pi, "Explain this release's verified status.");
    } else if (operation === "finish") {
      await step(store, { id, operation }, async () =>
        JSON.parse(
          await ask(this.pi, "Save the private draft with source references."),
        ),
      );
    } else if (operation === "cancel") {
      await step(store, { id, operation });
    } else if (operation !== "read") return new Response(null, { status: 400 });

    const saved = await step(store, { id, operation: "read" });
    const messages = await this.pi.session().messages();
    const turns = messages
      .filter((m) => m.id > cursor)
      .map((m) => ({
        cursor: m.id,
        actor: m.data?.actor ?? m.model[0].role,
        text:
          m.model[0].role === "assistant"
            ? m.model[0].content[0].text
            : m.model[0].content,
      }));
    return Response.json({
      turns,
      state: saved.state,
      draft: saved.draft,
      calls: store.sql.exec("SELECT COUNT(*) AS n FROM calls").one().n,
    });
  }
}

export default { fetch: () => new Response(null, { status: 404 }) };
