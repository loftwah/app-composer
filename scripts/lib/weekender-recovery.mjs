// MIT. Compare the actual WordPress inventories. Never include the rejected values in errors.
import { isDeepStrictEqual } from "node:util";

export function requireUnprotectedInventory(inventory) {
  if (
    [...inventory.articles, ...inventory.pages].some(
      (item) => item.passwordProtected !== false,
    )
  )
    throw Error(
      "Stop the migration. This source has protected content or unconfirmed visibility. Review access before transferring any records.",
    );
}

export function requireLocalSource(run, target) {
  if (
    run.stage !== "source-exported" ||
    !Number.isInteger(run.port) ||
    run.port < 1 ||
    run.port > 65535 ||
    run.sourceOrigin !== "http://localhost:" + run.port ||
    run.cloudflared
  )
    throw Error(
      "Recovery needs the exported local Weekender source without a tunnel.",
    );
  if (
    run.project === target.project ||
    run.root === target.root ||
    run.port === target.port
  )
    throw Error(
      "Use a separate registered Weekender project, port and directory for recovery.",
    );
}

export function compareInventory(expected, actual, from, to) {
  if (
    expected.fictional !== true ||
    actual.fictional !== true ||
    expected.site?.origin !== from ||
    actual.site?.origin !== to ||
    !expected.media?.length
  )
    throw Error(
      "Recovery needs a fictional source and the intended origins and media.",
    );
  const rebased = JSON.parse(JSON.stringify(expected).replaceAll(from, to));
  for (const name of new Set([
    ...Object.keys(rebased),
    ...Object.keys(actual),
  ])) {
    if (!isDeepStrictEqual(rebased[name], actual[name]))
      throw Error(
        "Weekender inventory changed in " +
          (Object.hasOwn(expected, name) ? name : "unexpected fields") +
          ". Check the source snapshot before continuing.",
      );
  }
  return {
    articles: actual.articles.length,
    pages: actual.pages.length,
    attachments: actual.media.length,
    comments: actual.comments.length,
    categories: actual.taxonomies.category.length,
    tags: actual.taxonomies.post_tag.length,
  };
}

// Request only inventory members at the registered loopback origin. A redirect
// or an unrecognised status is evidence to reconcile, never a reason to follow.
export async function verifyRecoveredReader(inventory, origin, read, hash) {
  if (
    !inventory.fictional ||
    !/^http:\/\/localhost:\d{1,5}$/.test(origin) ||
    inventory.site.origin !== origin
  )
    throw Error("Expected the registered local recovery origin.");
  const rows = [];
  for (const item of [
    ...inventory.articles,
    ...inventory.pages,
    ...inventory.media,
  ]) {
    const url = new URL(item.url);
    if (url.origin !== origin || url.username || url.password || url.hash)
      throw Error("Unexpected Weekender route origin.");
    const response = await read(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const expected = item.sha256 || item.status === "publish" ? 200 : 404;
    if (response.status !== expected)
      throw Error(
        "Unexpected recovered route status for WordPress ID " + item.id,
      );
    const bytes = Buffer.from(await response.arrayBuffer());
    if (item.sha256) {
      if (hash(bytes) !== item.sha256 || bytes.length !== item.bytes)
        throw Error("Recovered media differ for WordPress ID " + item.id);
    } else if (
      bytes.toString("utf8").includes(item.title) !==
      (expected === 200)
    ) {
      throw Error(
        "Recovered visibility or title differs for WordPress ID " + item.id,
      );
    }
    rows.push({
      id: item.id,
      status: response.status,
      bytes: bytes.length,
      media: Boolean(item.sha256),
    });
  }
  return rows;
}
