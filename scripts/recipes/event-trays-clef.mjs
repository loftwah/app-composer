import { dirname } from "node:path";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const email = process.env.CLOUDFLARE_API_EMAIL;
const key = process.env.CLOUDFLARE_API_KEY;
if (!accountId || !email || !key)
  throw new Error("Workers AI credentials are unavailable.");
const published = "https://composer.loftwah.com/diagrams/event-trays/";
const source = [
  { id: "arrival-order", file: "linkarooie-order-v1.png" },
  { id: "tenant-trays", file: "linkarooie-trays-v1.png" },
];
for (const image of source) {
  image.data = await readFile("public/diagrams/event-trays/" + image.file);
  image.sha256 = createHash("sha256").update(image.data).digest("hex");
}
const questions = {
  repeatedFirst: {
    type: "choice",
    instructions:
      "Read only the first picture. Which numbered delivery is a repeat of the same tenant and event ID?",
    criteria: {
      one: "Delivery 1",
      two: "Delivery 2",
      three: "Delivery 3",
      four: "Delivery 4",
      unknown: "Missing or unreadable picture",
    },
  },
  repeatedSecond: {
    type: "choice",
    instructions:
      "Read only the second picture. Which numbered delivery is a repeat of the same tenant and event ID?",
    criteria: {
      one: "Delivery 1",
      two: "Delivery 2",
      three: "Delivery 3",
      four: "Delivery 4",
      unknown: "Missing or unreadable picture",
    },
  },
  groupLabels: {
    type: "choice",
    instructions:
      "Which picture places the events in clearly separate labelled areas for each tenant?",
    criteria: {
      first: "First picture",
      second: "Second picture",
      equal: "Both or neither",
      unknown: "Missing or unreadable pictures",
    },
  },
  eventOrder: {
    type: "choice",
    instructions:
      "Which picture makes the order of arrivals easier to follow without needing to read colour?",
    criteria: {
      first: "First picture",
      second: "Second picture",
      equal: "Comparable clarity",
      unknown: "Missing or unreadable pictures",
    },
  },
};
const state =
  "Two draft cards for a fictional, first-party click replay. The reader needs to trace the exact arrival order and separate repeat IDs by tenant. The pictures arrive in order before this text. Do not infer missing facts or infer owner taste. Answer unknown if the needed picture is absent or unreadable.";
const model = "clef-flash";
const endpoint = "@cf/cloudflare/" + model;
const output = process.argv[2] ?? "output/asset-hunter/clef/replayed.json";
await mkdir(dirname(output), { recursive: true });
const runs = [];
for (const [label, order] of [
  ["forward", source],
  ["reversed", [...source].reverse()],
  ["no-image", []],
]) {
  const payload = { model, state, questions };
  if (order.length)
    payload.images = order.map(
      (image) => "data:image/png;base64," + image.data.toString("base64"),
    );
  const started = performance.now();
  const response = await fetch(
    "https://api.cloudflare.com/client/v4/accounts/" +
      accountId +
      "/ai/run/" +
      endpoint,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Auth-Email": email,
        "X-Auth-Key": key,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(22000),
    },
  );
  const body = await response.json();
  const used = body.result?.usage?.input_tokens;
  const run = {
    label,
    httpStatus: response.status,
    seconds: Number(((performance.now() - started) / 1000).toFixed(3)),
    order: order.map((image) => ({
      id: image.id,
      url: published + image.file,
      sha256: image.sha256,
    })),
    result: body.result?.answers,
    usage: body.result?.usage,
    estimateUsd: Number.isFinite(used) ? (used * 0.038) / 1e6 : null,
    errors: body.errors,
  };
  runs.push(run);
  await writeFile(
    output,
    JSON.stringify(
      {
        endpoint,
        state,
        questions,
        runs,
        tariff: "USD 0.038 per million input tokens, before free allowance",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(JSON.stringify(run));
  if (!response.ok || !body.success || !run.result) break;
}
