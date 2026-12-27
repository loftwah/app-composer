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
  const links = [];
  for (const item of items) {
    if (
      !["post", "page"].includes(field(item, "post_type")) ||
      field(item, "status") !== "publish" ||
      field(item, "post_password") !== ""
    )
      continue;
    const link = field(item, "link", null);
    if (address(link).origin !== home.origin)
      throw new Error(
        "Check the site address. A published link belongs to another origin.",
      );
    links.push(link);
  }
  if (!links.length)
    throw new Error("No unprotected published posts or pages found.");
  return links;
}
