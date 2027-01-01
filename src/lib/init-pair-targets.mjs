// Check the relationship only. Each app still verifies its tracked bindings,
// source and remote before release. No handles, file paths or secrets returned.
/**
 * @param {unknown} value
 * @param {string[]} keys
 * @returns {value is Record<string, unknown>}
 */
function shape(value, keys) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}

/** @param {unknown} value */
function host(value) {
  if (typeof value !== "string") return false;
  try {
    const { hostname } = new URL(value);
    return (
      value === "https://" + hostname &&
      hostname.length <= 253 &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
        hostname,
      ) &&
      !/(^|\.)(loftwah\.com|workers\.dev|localhost|invalid|example|local|example\.(com|net|org))$/.test(
        hostname,
      )
    );
  } catch {
    return false;
  }
}
/** @param {unknown} value */
const name = (value) =>
  typeof value === "string" && /^[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(value);
/**
 * @param {unknown} row
 * @param {string} app
 * @param {string} extra
 */
const target = (row, app, extra) =>
  shape(row, [
    "version",
    "app",
    "repository",
    "accountId",
    "worker",
    "publicOrigin",
    "database",
    "composerOrigin",
    extra,
  ]) &&
  row.version === 1 &&
  row.app === app &&
  typeof row.repository === "string" &&
  /^https:\/\/github\.com\/[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(
    row.repository,
  ) &&
  !/(?:\.git|\/\.{1,2}|\/loftwah\/app-composer-(guestbook|showcase))$/i.test(
    row.repository,
  ) &&
  typeof row.accountId === "string" &&
  /^[0-9a-f]{32}$/.test(row.accountId) &&
  name(row.worker) &&
  host(row.publicOrigin) &&
  host(row.composerOrigin) &&
  shape(row.database, ["name", "id"]) &&
  name(row.database.name) &&
  typeof row.database.id === "string" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(row.database.id);
/** @param {unknown} records */
export function checkPair(records) {
  /** @param {string} message */
  const bad = (message) => ({ ok: false, message });
  if (!Array.isArray(records) || records.length !== 2)
    return bad("Choose one Guestbook file and one Linkarooie file.");
  const [g, s] =
    records[0]?.app === "guestbook" ? records : [records[1], records[0]];
  if (
    !target(g, "guestbook", "bucket") ||
    !name(g.bucket) ||
    !target(s, "showcase", "provider") ||
    !shape(s.provider, ["worker", "publicOrigin"])
  )
    return bad(
      "Use the two version 1 destination files. Remove extra fields and keep credentials out of both.",
    );
  if (g.accountId !== s.accountId || g.composerOrigin !== s.composerOrigin)
    return bad(
      "Choose the same Cloudflare account and Composer site for both apps.",
    );
  if (
    g.worker === s.worker ||
    new Set([g.composerOrigin, g.publicOrigin, s.publicOrigin]).size !== 3 ||
    g.repository.toLowerCase() === s.repository.toLowerCase()
  )
    return bad(
      "Give each app its own repository, Worker and site address. Keep the Composer site separate.",
    );
  if (g.database.name === s.database.name || g.database.id === s.database.id)
    return bad(
      "These apps share a database name or ID. Choose a separate database for each.",
    );
  if (
    g.worker !== s.provider.worker ||
    g.publicOrigin !== s.provider.publicOrigin
  )
    return bad(
      "The profile points to a different visitor book. Check the provider Worker and address.",
    );
  return {
    ok: true,
    message:
      "The files agree on one account, two databases and the visitor book behind the profile. Your agent still needs to check both repositories and the live destinations.",
  };
}
