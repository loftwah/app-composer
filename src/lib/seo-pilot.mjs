import {
  composerOrigin,
  maestroPublicOrigin,
  publicPagePaths,
  publicPageCanonical,
} from "./public-pages.mjs";
export const PILOT_ORIGIN = composerOrigin;
export const PROFILE = "composer.public-html/2";
export const SITE_LIMIT = 256;
const CHUNK = 64;
const published = new Set(publicPagePaths);
const MAX_PAGES = 128;
const MAX_BYTES = 1_048_576;

/** @param {string} s */
const entity = (s) =>
  s
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
/** @param {unknown} s */
const clean = (s) =>
  entity(String(s ?? ""))
    .replace(/\s+/g, " ")
    .trim();

/** @param {string} html @param {string} name */
function tags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))].map(
    (match) => {
      /** @type {Record<string,string>} */
      const attrs = Object.create(null);
      for (const m of match[1].matchAll(
        /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
      )) {
        attrs[m[1].toLowerCase()] = clean(m[2] ?? m[3] ?? m[4]);
      }
      return attrs;
    },
  );
}

/** @param {string} html */
function metadata(html) {
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "";
  const title = clean(
    /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "",
  );
  const metas = tags(head, "meta");
  const links = tags(head, "link");
  /** @param {string} name */
  const getMeta = (name) =>
    metas.find(
      (a) =>
        a.name?.toLowerCase() === name || a.property?.toLowerCase() === name,
    )?.content ?? "";
  const canonicals = links.filter((a) =>
    a.rel?.toLowerCase().split(/\s+/).includes("canonical"),
  );
  const canonical = canonicals[0]?.href ?? "";
  const descriptions = metas.filter(
    (a) => a.name?.toLowerCase() === "description",
  );
  return {
    canonicalCount: canonicals.length,
    descriptionCount: descriptions.length,
    title,
    description: getMeta("description"),
    canonical,
    robots: metas
      .filter((m) => /^(?:robots|googlebot)$/i.test(m.name))
      .map((m) => m.content)
      .join(","),
    ogTitle: getMeta("og:title"),
    ogDescription: getMeta("og:description"),
    ogImage: getMeta("og:image"),
    ogImageAlt: getMeta("og:image:alt"),
    ogUrl: getMeta("og:url"),
    twitterImage: getMeta("twitter:image"),
    twitterImageAlt: getMeta("twitter:image:alt"),
    twitterCard: getMeta("twitter:card"),
    h1Count: [...html.matchAll(/<h1\b/gi)].length,
  };
}

/** @param {unknown} raw @param {string} base */
export function safePage(raw, base) {
  if (
    ![composerOrigin, maestroPublicOrigin].includes(base) ||
    typeof raw !== "string" ||
    !raw.startsWith(base + "/")
  )
    return null;
  const path = raw.slice(base.length);
  if (
    !published.has(path) &&
    !(
      base === composerOrigin &&
      /^\/catalogue\/[a-z0-9][a-z0-9-]{0,63}$/.test(path)
    )
  )
    return null;
  return raw;
}

/** @param {string} raw @param {string} base */
export function sitePage(raw, base) {
  const href = safePage(raw, base);
  return href && publicPageCanonical(new URL(href).pathname).origin === base ? href : null;
}

/** @param {string} robots @param {string} path */
function blockedBy(robots, path) {
  // Conservative for these two sites. Never override a disallow with a narrower allow.
  return robots.split(/\r?\n/).some((line) => {
    const rule = /^\s*disallow:\s*(\S+)/i.exec(line.split("#")[0])?.[1];
    if (!rule) return false;
    if (rule.includes("%") || rule.includes("\\")) return true;
    return path.startsWith(rule.split("*")[0].replace(/\$$/, ""));
  });
}
/**
 * @typedef {ReturnType<typeof import("./seo-workbench.mjs").readAudit>} Audit
 * @typedef {Audit["findings"][number]} Finding
 * @typedef {{fetcher?:typeof fetch, now?:()=>Date, maestro?:boolean, signal?:AbortSignal,
 *   onProgress?:(done:number, total:number)=>void, maxPages?:number}} ScanOptions
 */

/** @param {string} url @param {typeof fetch} fetcher @param {AbortSignal} [signal] */
async function fetchText(url, fetcher, signal) {
  signal?.throwIfAborted();
  const response = await fetcher(url, {
    method: "GET",
    redirect: "manual",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    headers: { "User-Agent": "AppComposer-SEO-Pilot/1.0 (owner audit)" },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });
  if (
    response.redirected ||
    response.type === "opaqueredirect" ||
    (response.status >= 300 && response.status < 400) ||
    (response.url && response.url !== url)
  ) {
    await response.body?.cancel().catch(() => {});
    throw Error("Redirect refused");
  }
  const announced = Number(response.headers.get("content-length") || 0);
  if (announced > MAX_BYTES) {
    await response.body?.cancel().catch(() => {});
    throw Error("response exceeds 1 MiB");
  }
  // Bounded stream reading: never allocate an unbounded HTML/XML body.
  if (!response.body) throw Error("empty response body");
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) throw Error("response exceeds 1 MiB");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  signal?.throwIfAborted();
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return {
    status: response.status,
    type: response.headers.get("content-type") ?? "",
    xrobots: response.headers.get("x-robots-tag") ?? "",
    body: new TextDecoder().decode(data),
  };
}

// The original one-window function keeps its 128-page maximum. The full-site
// replay rechecks both public manifests across windows and after the final page.
/** @param {ScanOptions} [options] */
export function auditComposerSEO(options = {}) {
  const max = options.maxPages ?? MAX_PAGES;
  if (!Number.isInteger(max) || max < 1 || max > MAX_PAGES)
    return Promise.reject(Error(`maxPages must be 1–${MAX_PAGES}`));
  return scan(options, max, false);
}
/** @param {ScanOptions} [options] */
export function auditSite(options = {}) {
  return scan(options, SITE_LIMIT, true);
}

/** @param {ScanOptions} options @param {number} maxPages @param {boolean} replay */
async function scan(
  {
    fetcher = fetch,
    now = () => new Date(),
    maestro = false,
    signal,
    onProgress = () => {},
  },
  maxPages,
  replay,
) {
  const base = maestro === true ? maestroPublicOrigin : composerOrigin;
  /** @type {Finding[]} */
  const findings = [];
  /** @type {Audit["pages"]} */
  const pages = [];
  /** @type {Map<string,string>} */
  const titles = new Map();
  /** @type {string[]} */
  const accepted = [];
  const seen = new Set();
  const startedAt = now().toISOString();
  /** @param {Finding["severity"]} severity @param {string} url @param {Finding["code"]} code @param {string} advice */
  const add = (severity, url, code, advice) =>
    findings.push({ severity, url, code, advice });
  const robotsURL = base + "/robots.txt",
    mapURL = base + "/sitemap.xml";
  /** @type {Awaited<ReturnType<typeof fetchText>>} */
  let robots;
  /** @type {Awaited<ReturnType<typeof fetchText>>} */
  let sitemap;
  /** @type {boolean | null} */
  let stable = null;
  let rejected = 0,
    complete = false;
  /** @returns {Audit} */
  const report = () => ({
    contract: 1,
    kind: "seo-pilot",
    profile: PROFILE,
    origin: base,
    startedAt,
    checkedAt: now().toISOString(),
    complete,
    stable,
    checkedPages: pages.length,
    advertisedPages: accepted.length,
    rejected,
    pages,
    findings,
  });
  /** @param {string} url */
  const get = (url) => fetchText(url, fetcher, signal);
  try {
    robots = await get(robotsURL);
    if (robots.status !== 200 || !/(?:user-agent|disallow):/i.test(robots.body))
      throw Error();
  } catch {
    signal?.throwIfAborted();
    add(
      "error",
      robotsURL,
      "robots-unavailable",
      "Public crawl rules could not be confirmed. No pages requested.",
    );
    return report();
  }
  if (
    !robots.body
      .split(/\r?\n/)
      .some((line) => /^sitemap:\s*(\S+)\s*$/i.exec(line)?.[1] === mapURL)
  )
    add(
      "warning",
      robotsURL,
      "sitemap-not-declared",
      "Declare the canonical XML sitemap.",
    );
  if (!/Disallow:\s*\/_emdash\//i.test(robots.body))
    add(
      "warning",
      robotsURL,
      "admin-not-disallowed",
      "Review robots controls. Authentication must still protect admin.",
    );
  try {
    if (blockedBy(robots.body, "/sitemap.xml")) throw Error();
    sitemap = await get(mapURL);
    if (
      sitemap.status !== 200 ||
      !/^\s*(?:<\?xml[^>]*>\s*)?<urlset\b[^>]*>[\s\S]*<\/urlset>\s*$/i.test(
        sitemap.body,
      ) ||
      /<(?:!|\?[^x])/i.test(sitemap.body)
    )
      throw Error();
  } catch {
    signal?.throwIfAborted();
    add(
      "error",
      mapURL,
      "sitemap-unavailable",
      "A complete public URL set was unavailable or disallowed.",
    );
    return report();
  }
  const locs = [...sitemap.body.matchAll(/<loc>([^<]*)<\/loc>/gi)].map((m) =>
    m[1].trim(),
  );
  const containers = sitemap.body.match(/<url\b/gi)?.length ?? 0;
  const xml = sitemap.body
    .replace(/^\s*(?:<\?xml[^>]*>\s*)?<urlset\b[^>]*>/i, "")
    .replace(/<\/urlset>\s*$/i, "");
  const unparsed = xml
    .replace(
      containers
        ? /<url>\s*<loc>[^<]*<\/loc>\s*<\/url>/gi
        : /<loc>[^<]*<\/loc>/gi,
      "",
    )
    .trim();
  if (
    unparsed ||
    (replay && !containers && locs.length) ||
    (containers && containers !== locs.length) ||
    locs.length !== (sitemap.body.match(/<loc\b/gi)?.length ?? 0) ||
    locs.length > 1024
  ) {
    add(
      "error",
      mapURL,
      "sitemap-unavailable",
      "The sitemap is malformed or above 1,024 entries. No page checks ran.",
    );
    return report();
  }
  for (const loc of locs) {
    const href = replay ? sitePage(loc, base) : safePage(loc, base);
    if (!href || blockedBy(robots.body, href.slice(base.length))) {
      rejected++;
      add(
        "warning",
        mapURL,
        "unsafe-sitemap-entry",
        "An entry is outside the public route list, on another host or disallowed.",
      );
      continue;
    }
    if (seen.has(href)) {
      add(
        "warning",
        href,
        "repeated-location",
        "List this page once in the sitemap.",
      );
      continue;
    }
    seen.add(href);
    accepted.push(href);
  }
  if (!accepted.length)
    add(
      "error",
      mapURL,
      "empty-sitemap",
      "No eligible page URLs were declared.",
    );
  complete = accepted.length > 0 && accepted.length <= maxPages && !rejected;
  if (accepted.length > maxPages)
    add(
      "warning",
      mapURL,
      "partial-coverage",
      `Only ${maxPages} eligible URLs fit in this run.`,
    );
  async function unchanged() {
    try {
      const latest = await get(robotsURL);
      if (latest.status === 200 && latest.body === robots.body) {
        const current = await get(mapURL);
        if (current.status === 200 && current.body === sitemap.body)
          return true;
      }
    } catch {
      signal?.throwIfAborted();
    }
    complete = false;
    add(
      "error",
      mapURL,
      "manifest-changed",
      "The sitemap or crawl rules changed or became unavailable. Start a new run.",
    );
    return false;
  }
  /** @param {string} url */
  async function inspect(url) {
    try {
      const page = await get(url);
      /** @type {Audit["pages"][number]} */
      const record = {
        url,
        status: page.status,
        type: page.type.split(";")[0].trim().slice(0, 80),
      };
      pages.push(record);
      if (page.status !== 200) {
        complete = false;
        add(
          "error",
          url,
          "page-unavailable",
          `Sitemap page returned HTTP ${page.status}.`,
        );
        return;
      }
      if (!/^text\/html$/i.test(record.type ?? "")) {
        record.kind = "non-html";
        if (replay) {
          complete = false;
          add(
            "warning",
            url,
            "non-html",
            "HTML checks could not run on this document.",
          );
        }
        return;
      }
      record.kind = "html";
      const html = page.body.replace(
        /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,
        "",
      );
      const m = metadata(html);
      record.title = m.title.slice(0, 240);
      record.description = m.description.slice(0, 500);
      record.canonical = safePage(m.canonical, base);
      record.headings = m.h1Count;
      record.structured = (
        page.body.match(
          /<script\b[^>]*\btype=["']application\/ld\+json["']/gi,
        ) || []
      ).length;
      record.alternates = tags(html, "link").filter((t) => t.hreflang).length;
      record.internal = tags(html, "a").filter(
        (t) =>
          t.href && (t.href.startsWith(base + "/") || /^\/(?!\/)/.test(t.href)),
      ).length;
      if (!m.title)
        add(
          "error",
          url,
          "missing-title",
          "Add a unique, descriptive HTML title.",
        );
      if (m.canonicalCount > 1)
        add(
          "error",
          url,
          "multiple-canonicals",
          "Declare one canonical URL in the page head.",
        );
      if (m.descriptionCount > 1)
        add(
          "warning",
          url,
          "multiple-descriptions",
          "Keep one description in the page head.",
        );
      if (!m.description)
        add(
          "warning",
          url,
          "missing-description",
          "Provide an accurate page-specific meta description.",
        );
      if (m.h1Count !== 1)
        add(
          "warning",
          url,
          "heading-count",
          `Found ${m.h1Count} h1 elements; review document hierarchy.`,
        );
      if (!m.canonical)
        add(
          "error",
          url,
          "missing-canonical",
          "Declare the intended canonical page URL.",
        );
      else if (safePage(m.canonical, base) !== url)
        add(
          "warning",
          url,
          "canonical-mismatch",
          "Compare the declared canonical with the sitemap URL.",
        );
      if (/\b(?:noindex|none)\b/i.test(m.robots + "," + page.xrobots))
        add(
          "error",
          url,
          "sitemap-noindex",
          "An advertised sitemap page is marked noindex.",
        );
      if (!m.ogTitle || !m.ogDescription || !m.ogImage)
        add(
          "warning",
          url,
          "incomplete-social-metadata",
          "Review Open Graph title, description and image.",
        );
      if (m.twitterCard !== "summary_large_image")
        add(
          "warning",
          url,
          "unexpected-twitter-card",
          "Declare a large-image X card.",
        );
      if (!m.ogImageAlt || m.ogImageAlt !== m.twitterImageAlt)
        add(
          "warning",
          url,
          "social-image-alt-mismatch",
          "Provide the same descriptive image alt text on both card types.",
        );
      if (m.ogImage !== m.twitterImage)
        add(
          "warning",
          url,
          "social-image-mismatch",
          "Use the same artwork on both card types.",
        );
      if (m.ogUrl !== m.canonical)
        add(
          "warning",
          url,
          "og-canonical-mismatch",
          "Open Graph URL should match the canonical.",
        );
      if (m.title) {
        const previous = titles.get(m.title.toLowerCase());
        if (previous) {
          if (
            !findings.some(
              (f) => f.code === "duplicate-title" && f.url === previous,
            )
          )
            add("warning", previous, "duplicate-title", `Also used on ${url}`);
          add("warning", url, "duplicate-title", `Also used on ${previous}`);
        } else titles.set(m.title.toLowerCase(), url);
      }
    } catch {
      signal?.throwIfAborted();
      complete = false;
      add(
        "error",
        url,
        "page-unreachable",
        "Request failed, redirected, timed out or exceeded 1 MiB.",
      );
      if (!pages.some((p) => p.url === url))
        pages.push({ url, status: null, kind: "unreachable" });
    }
  }
  const total = Math.min(accepted.length, maxPages);
  for (let i = 0; i < total;) {
    signal?.throwIfAborted();
    if (replay && i && i % CHUNK === 0 && !(stable = await unchanged())) break;
    const queue = accepted.slice(i, Math.min(total, i + (replay ? 4 : 1)));
    await Promise.all(queue.map(inspect));
    i += queue.length;
    signal?.throwIfAborted();
    onProgress(i, total);
  }
  if (replay && stable !== false && total) stable = await unchanged();
  signal?.throwIfAborted();
  pages.sort((a, b) => a.url.localeCompare(b.url));
  const rank = { error: 0, warning: 1 };
  findings.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      a.url.localeCompare(b.url) ||
      a.code.localeCompare(b.code),
  );
  return report();
}
