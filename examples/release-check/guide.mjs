// Local documentation for the public synthetic examples only.
import worker from "./plain/index.ts";
import { scenarios, sample } from "./plain/contract.ts";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const title = "What happens when a receipt is late?";
const intro = "Compare each target even when one read stalls. The timeout example leaves the guide unresolved. In the recovery example, the second attempt succeeds. A denied request reads nothing.";
const limits = "These are local examples with fictional records. They make no provider calls. A remote Workers AI binding needs Cloudflare authentication and can incur charges. A mock response cannot verify a model.";
const escape = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export async function render() {
  const version = sample().version;
  const operationId = "inspectReceiptV" + version;
  const diagnostics = [];
  const responses = {};
  for (const scenario of scenarios) {
    const response = await worker.fetch(new Request("https://example.invalid/check?scenario=" + scenario));
    const result = await response.json();
    if (!result.synthetic || result.version !== version || result.code === "malformed")
      throw new Error("Unexpected synthetic response for " + scenario);
    const { status } = response;
    diagnostics.push({ scenario, status, ...result });
    responses[status] ??= { description: response.statusText || "Receipt report",
      content: { "application/json": { examples: {} } } };
    responses[status].content["application/json"].examples[scenario] = { value: result };
  }
  const api = {
    openapi: "3.1.0", info: { title, version: String(version), description: limits },
    paths: { "/check": { get: { operationId, summary: intro,
      parameters: [{ name: "scenario", in: "query", required: false,
        schema: { type: "string", enum: scenarios, default: "ready" } }],
      responses } } },
  };
  const lines = diagnostics.map(({ scenario, status, code, reads, results }) =>
    [scenario, "HTTP " + status, code, reads + " reads",
      ...results.filter(row => row.code !== "matched" || row.attempts > 1)
        .map(row => row.target + " · " + row.code + " × " + row.attempts)].join(" · "));
  const route = operationId + " · GET /check?scenario=recover";
  const markdown = ["# " + title, intro, "`" + route + "`", lines.map(line => "- " + line).join("\n"),
    limits, "[OpenAPI](openapi.json) · [Results](diagnostics.json)"].join("\n\n") + "\n";
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>body{font:1rem/1.55 system-ui;margin:2rem auto;padding:0 1rem;max-width:44rem;color:#182435;background:white;overflow-wrap:anywhere}h1{line-height:1.1}ul{padding:0;list-style:none}li{border-top:1px solid #ccd5e1;padding:.6rem 0}a{display:inline-block;padding:.75rem .5rem;color:#1646a4}</style>
<h1>${escape(title)}</h1><p>${escape(intro)}</p><code>${escape(route)}</code>
<ul>${lines.map(line => "<li>" + escape(line) + "</li>").join("")}</ul>
<p>${escape(limits)}</p><a href="guide.md">Markdown</a><a href="openapi.json">OpenAPI</a><a href="diagnostics.json">Results</a></html>`;
  return { "guide.md": markdown, "index.html": html, "openapi.json": JSON.stringify(api, null, 2),
    "diagnostics.json": JSON.stringify({ operationId, diagnostics }, null, 2) };
}

if (import.meta.main) {
  const folder = process.argv[2];
  if (!folder || process.argv.length !== 3) throw new Error("Supply one new local output folder");
  const documents = await render();
  await mkdir(folder);
  for (const [name, body] of Object.entries(documents)) await writeFile(join(folder, name), body, { flag: "wx" });
}
