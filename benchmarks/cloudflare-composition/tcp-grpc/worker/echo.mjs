import { create, createFileRegistry } from "@bufbuild/protobuf";
import {
  BytesValueSchema,
  FileDescriptorProtoSchema,
} from "@bufbuild/protobuf/wkt";
import { createConnectRouter } from "@connectrpc/connect";
import { createFetchHandler } from "@connectrpc/connect/protocol";

// One local service. Build the descriptors in memory to avoid a protoc toolchain.
const file = create(FileDescriptorProtoSchema, {
  name: "echo.proto",
  package: "trial",
  syntax: "proto3",
  dependency: [BytesValueSchema.file.proto.name],
  service: [
    {
      name: "Echo",
      method: ["Unary", "Repeat", "Chat"].map((name) => ({
        name,
        inputType: ".google.protobuf.BytesValue",
        outputType: ".google.protobuf.BytesValue",
        clientStreaming: name === "Chat",
        serverStreaming: name !== "Unary",
      })),
    },
  ],
});
const service = createFileRegistry(
  file,
  () => BytesValueSchema.file,
).getService("trial.Echo");
const router = createConnectRouter({
  grpc: false,
  connect: false,
  readMaxBytes: 66000,
});
router.service(service, {
  unary(message, context) {
    context.responseTrailer.set("x-count", "1");
    return message;
  },
  async *repeat(message, context) {
    for (let i = 0; i < 3; i++) yield message;
    context.responseTrailer.set("x-count", "3");
  },
  async *chat(messages, context) {
    let count = 0;
    for await (const message of messages) {
      yield message;
      count++;
    }
    context.responseTrailer.set("x-count", String(count));
  },
});
const handlers = new Map(
  router.handlers.map((h) => [h.requestPath, createFetchHandler(h)]),
);

// Disposable, single-process fixture only. No bindings or production secrets.
const grants = new Map([
  ["Bearer sample-a", "a"],
  ["Bearer sample-b", "b"],
]);
export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const tenant = grants.get(request.headers.get("authorization"));
    if (!tenant) return new Response(null, { status: 401 });
    if (request.headers.get("x-tenant") !== tenant)
      return new Response(null, { status: 403 });
    if (path === "/retire" && tenant === "b" && request.method === "POST") {
      grants.delete(request.headers.get("authorization"));
      return new Response(null, { status: 204 });
    }
    if (path === "/events" && request.method === "POST") {
      return new Response("data: " + (await request.text()) + "\n\n", {
        headers: { "content-type": "text/event-stream" },
      });
    }
    if (path === "/socket" && request.headers.get("Upgrade") === "websocket") {
      const [client, server] = Object.values(new WebSocketPair());
      server.accept();
      server.addEventListener("message", (e) => server.send(e.data));
      return new Response(null, { status: 101, webSocket: client });
    }
    return handlers.get(path)?.(request) ?? new Response(null, { status: 404 });
  },
};
