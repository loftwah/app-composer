import { step, classify } from "./task.mjs";
import { Think } from "@cloudflare/think";
export class Lab extends Think {
  getModel() {
    const storage = this.ctx.storage;
    const delta = this.delta,
      slow = this.slow;
    return {
      specificationVersion: "v3",
      provider: "local",
      modelId: "fixed",
      supportedUrls: {},
      async doStream() {
        await storage.put(
          "streamCalls",
          1 + ((await storage.get("streamCalls")) ?? 0),
        );
        if (slow) await new Promise((r) => setTimeout(r, 450));
        const usage = { inputTokens: { total: 0 }, outputTokens: { total: 0 } };
        return {
          stream: new ReadableStream({
            start(c) {
              for (const event of [
                { type: "stream-start", warnings: [] },
                { type: "text-start", id: "1" },
                { type: "text-delta", id: "1", delta },
                { type: "text-end", id: "1" },
                { type: "finish", finishReason: { unified: "stop" }, usage },
              ])
                c.enqueue(event);
              c.close();
            },
          }),
        };
      },
    };
  }
  async onRequest(request) {
    const input = await request.json();
    const data = await step(this.ctx.storage, input, async (evidence, slow) => {
      this.slow = slow;
      this.delta = JSON.stringify(classify(evidence));
      await this.chat(JSON.stringify(evidence), {
        onStart() {},
        onEvent() {},
        onDone() {},
        onError(error) {
          throw new Error(error);
        },
      });
      const answer = (await this.getMessages()).at(-1);
      if (answer?.role !== "assistant") throw Error("Missing reply");
      return JSON.parse(answer.parts.find((part) => part.type === "text").text);
    });
    const replies = (await this.getMessages()).filter(
      (m) => m.role === "assistant",
    ).length;
    return Response.json({
      data,
      replies,
      streams: (await this.ctx.storage.get("streamCalls")) ?? 0,
    });
  }
}
export default {
  fetch() {
    return new Response(null, { status: 404 });
  },
};
