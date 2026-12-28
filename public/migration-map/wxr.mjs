// @ts-check
const wp = "http://wordpress.org/export/1.2/";
const invalid = () =>
  new Error("Choose a complete WordPress 1.2 export with unambiguous fields.");

/** @param {Element} parent @param {string} name @param {string|null} ns */
function children(parent, name, ns) {
  return Array.from(parent.children).filter(
    (e) => e.localName === name && e.namespaceURI === ns,
  );
}

/** @param {Element} parent @param {string} name @param {string|null} ns */
function field(parent, name, ns = wp) {
  const found = children(parent, name, ns);
  if (found.length !== 1 || found[0].childElementCount) throw invalid();
  return found[0].textContent ?? "";
}

/** @param {string} raw */
function address(raw) {
  const fail = () =>
    new Error(
      "Check the published links for unsupported addresses or private parameters.",
    );
  if (
    !/^https?:\/\/[^/]/i.test(raw) ||
    /[\s\\#@\u0000-\u001f\u007f]/u.test(raw) ||
    raw.length > 2048 ||
    (raw.includes("?") && !/^[^?]+\?(p|page_id)=[1-9]\d*$/.test(raw)) ||
    /\/(?:\.|%2e){1,2}(?:\/|\?|$)/i.test(raw)
  )
    throw fail();
  try {
    return new URL(raw);
  } catch {
    throw fail();
  }
}

/**
 * Only collect explicit public permalink candidates. No content, titles or
 * attachment references leave this function. Never infer a path from a slug.
 * @param {string} xml
 * @returns {string[]}
 */
export function readWxr(xml) {
  return inspectWxr(xml).entries.map((entry) => entry.link);
}

/** @param {string} xml @param {string} custom */
export function inspectWxr(xml, custom = "") {
  const types = new Set(
    custom.trim() ? custom.split(",").map((s) => s.trim()) : [],
  );
  for (const type of types) {
    if (
      !/^[a-z0-9_-]{1,20}$/.test(type) ||
      /^(wp_|nav_menu_item$|revision$|attachment$|post$|page$|custom_css$|customize_changeset$|oembed_cache$|user_request$)/.test(
        type,
      )
    )
      throw new Error(
        "Use custom type keys such as event or product. Leave out built-in types and separate keys with commas.",
      );
  }
  if (xml.length > 2097152 || new TextEncoder().encode(xml).length > 2097152)
    throw new Error("Choose a WordPress export up to 2 MiB.");
  if (
    /<!\s*(DOCTYPE|ENTITY)|<\?(?!xml\s)|\u0000|\ufffd/i.test(xml) ||
    xml.split("<", 40001).length > 40000
  )
    throw new Error(
      "Use a smaller export without document types, external entities or processing instructions.",
    );
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const rss = doc.documentElement;
  if (
    !rss ||
    rss.tagName !== "rss" ||
    rss.namespaceURI ||
    doc.doctype ||
    doc.getElementsByTagNameNS("*", "parsererror").length
  )
    throw invalid();
  const channels = children(rss, "channel", null);
  if (channels.length !== 1 || field(channels[0], "wxr_version") !== "1.2")
    throw invalid();
  const channel = channels[0];
  const home = address(field(channel, "base_blog_url"));
  const items = children(channel, "item", null);
  if (items.length > 200)
    throw new Error(
      "Export up to 200 items at a time, including drafts and attachments.",
    );
  /** @type {{ link: string, type: string }[]} */
  const entries = [];
  const excluded = {
    attachments: 0,
    drafts: 0,
    private: 0,
    scheduled: 0,
    pending: 0,
    protected: 0,
    other: 0,
  };
  for (const item of items) {
    const type = field(item, "post_type");
    // Excluded types need no status, password or link to be counted.
    if (type === "attachment") {
      excluded.attachments++;
      continue;
    }
    if (type !== "post" && type !== "page" && !types.has(type)) {
      excluded.other++;
      continue;
    }
    const status = field(item, "status");
    if (status === "draft") excluded.drafts++;
    else if (status === "private") excluded.private++;
    else if (status === "future") excluded.scheduled++;
    else if (status === "pending") excluded.pending++;
    else if (status !== "publish") excluded.other++;
    else if (field(item, "post_password") !== "") excluded.protected++;
    else {
      const link = field(item, "link", null);
      if (address(link).origin !== home.origin)
        throw new Error(
          "Check the site address. A published link belongs to another origin.",
        );
      entries.push({ link, type });
    }
  }
  const counts = Object.entries(excluded)
    .filter(([, n]) => n)
    .map(([label, n]) => label + " " + n)
    .join(" · ");
  const summary =
    entries.length +
    " of " +
    items.length +
    " items selected" +
    (counts ? ". Left out — " + counts : "");
  if (!entries.length)
    throw new Error(
      summary +
        ". Check the export or specify a public custom type before choosing the file again.",
    );
  if ([...types].some((type) => !entries.some((entry) => entry.type === type)))
    throw new Error(
      "A selected type has no unprotected published links. Check the type keys or clear them and choose the file again.",
    );
  return { entries, summary };
}
