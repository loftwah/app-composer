import { publicationPrivateValues } from "./check-publication.mjs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import {
  archiveMembers,
  textFindings,
  riskyPath,
} from "./lib/publication-secrets.mjs";

const risky = [
  "/.env",
  "/.env.production",
  "/.env.local",
  "/.dev.vars",
  "/.git/config",
  "/.git/HEAD",
  "/id_rsa",
  "/.npmrc",
  "/service-account.json",
];
// A stale HTML response can point at the previous build's hashed assets.
// Re-read the entire shell and all probes twice. Never retry a privacy finding.
export async function auditPublication(origin, options = {}) {
  const first = await inspectPublication(origin, options);
  if (first.ok || !first.findings.every(f => f.label === "missing Astro asset")) return first;
  await delay(options.propagationDelay ?? 12000);
  const next = await inspectPublication(origin, options);
  if (!next.ok) return { ...next, initialFindings: first.findings };
  const final = await inspectPublication(origin, options);
  return { ...final, initialFindings: first.findings };
}

async function inspectPublication(
  origin,
  {
    fetcher = fetch,
    values = publicationPrivateValues(),
    downloads = [],
    shellPath = "/",
    downloadRetryDelays = [2000, 5000, 10000],
  } = {},
) {
  const records = [],
    findings = [];
  const base = new URL(origin);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw Error("Select an HTTPS origin");
  async function get(path) {
    try {
      const response = await fetcher(new URL(path, base), {
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
        headers: { "User-Agent": "Publication prevention verification" },
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 64 * 1024 * 1024) throw Error("oversized response");
      return { response, bytes };
    } catch {
      findings.push({ path, label: "unreachable or unreadable response" });
      return null;
    }
  }
  function inspect(path, bytes) {
    if (textFindings(path, values).length)
      findings.push({ path, label: "private value in public asset path" });
    const labels = textFindings(bytes, values);
    for (const label of labels) findings.push({ path, label });
    return labels.length > 0;
  }
  // Bound concurrent response buffers and consume each batch in request order.
  const batchSize = 3;
  for (let i = 0; i < risky.length; i += batchSize) {
    const paths = risky.slice(i, i + batchSize);
    const results = await Promise.all(paths.map(get));
    for (const [index, path] of paths.entries()) {
      const result = results[index];
      if (!result) continue;
      const { response, bytes } = result;
      const secret = inspect(path, bytes);
      const outcome = secret
        ? "exposed"
        : [403, 404, 410].includes(response.status)
          ? "absent"
          : /^text\/html\b/i.test(response.headers.get("content-type") ?? "")
            ? "HTML fallback; local artifact proof still required"
            : "unexpected response";
      records.push({ path, status: response.status, outcome });
      if (outcome === "unexpected response")
        findings.push({ path, label: outcome });
    }
  }
  const shellUrl = new URL(shellPath, base);
  if (shellUrl.origin !== base.origin) throw Error("Select a shell on the audited origin");
  const shell = await get(shellPath);
  const assets = new Set(downloads);
  if (shell) {
    inspect(shellPath, shell.bytes);
    if (!shell.response.ok)
      findings.push({ path: shellPath, label: "public shell unavailable" });
    for (const match of shell.bytes
      .toString("utf8")
      .matchAll(/(?:src|href)=["']([^"']+\.(?:m?js|css)(?:\?[^"']*)?)["']/g)) {
      const url = new URL(match[1], shellUrl);
      if (url.origin === base.origin && !url.pathname.startsWith("/cdn-cgi/"))
        assets.add(url.pathname + url.search);
      else if (url.origin === base.origin)
        records.push({
          path: url.pathname,
          status: null,
          outcome:
            "Cloudflare-generated asset excluded from app artifact sample",
        });
    }
  }
  if (assets.size > 100)
    findings.push({
      path: "/",
      label: "asset sample exceeds inspection bound",
    });
  // Keep the existing three-response limit. Validate the whole batch before
  // starting a request, then inspect in order, including any retry or map.
  const selected = [...assets].slice(0, 100);
  for (let i = 0; i < selected.length; i += batchSize) {
    const paths = selected.slice(i, i + batchSize);
    if (paths.some(path => new URL(path, base).origin !== base.origin))
      throw Error("Asset must belong to selected origin");
    const results = await Promise.all(paths.map(get));
    for (const [index, path] of paths.entries()) {
      let result = results[index];
      results[index] = null;
      if (downloads.includes(path) && /\.(?:zip|tgz|tar\.gz)$/i.test(path)) {
        // Workers Assets can temporarily serve an empty 5xx immediately after
        // activation. An available body or a different failure gets no retry.
        for (const wait of downloadRetryDelays) {
          if (!result || result.bytes.length || ![500, 502, 503, 504].includes(result.response.status)) break;
          records.push({ path, status: result.response.status, outcome: "retrying after an empty download response" });
          await delay(wait);
          result = await get(path);
        }
      }
      if (!result) continue;
      if (!result.response.ok) {
        inspect(path, result.bytes);
        // During propagation Maestro can hand a missing asset back to
        // Composer. Never follow the redirect or treat it as a successful read.
        const staleRedirect = base.origin === "https://maestro.loftwah.com" &&
          result.response.status === 302 && result.bytes.length === 0 &&
          result.response.headers.get("location") === "https://composer.loftwah.com" + path;
        const missingBuildAsset = (result.response.status === 404 || staleRedirect) &&
          !downloads.includes(path) && /^\/_astro\/[\w.-]+\.[\w-]{8}\.(?:css|js)$/.test(path);
        findings.push({ path, label: missingBuildAsset ? "missing Astro asset" : "public asset unavailable" });
        continue;
      }
      inspect(path, result.bytes);
      try {
        const members = archiveMembers(path, result.bytes);
        for (const [member, data] of members ?? []) {
          inspect(path + "!" + member, data);
          if (riskyPath(member))
            findings.push({
              path: path + "!" + member,
              label: "published " + riskyPath(member),
            });
        }
        records.push({
          path,
          status: result.response.status,
          outcome: members
            ? `${members.length} archive members inspected`
            : "sampled public asset",
        });
      } catch {
        findings.push({ path, label: "archive could not be inspected" });
      }
      const map = /[#@]\s*sourceMappingURL=([^\s*]+)/.exec(
        result.bytes.toString("utf8"),
      );
      if (map && !map[1].startsWith("data:")) {
        const url = new URL(map[1], new URL(path, base));
        if (url.origin !== base.origin) {
          findings.push({
            path,
            label: "external source map requires separate review",
          });
          continue;
        }
        const source = await get(url.pathname + url.search);
        if (source?.response.ok) {
          inspect(url.pathname, source.bytes);
          records.push({
            path: url.pathname,
            status: source.response.status,
            outcome: "referenced source map inspected",
          });
        }
      }
    }
  }
  const redact = (item) => ({
    ...item,
    path: textFindings(item.path, values).length
      ? "<redacted publication path>"
      : item.path,
  });
  return {
    ok: findings.length === 0,
    origin: base.origin,
    records: records.map(redact),
    findings: findings.map(redact),
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [origin, ...downloads] = process.argv.slice(2);
  const result = await auditPublication(origin, { downloads });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}
