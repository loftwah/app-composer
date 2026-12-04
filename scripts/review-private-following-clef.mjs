import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const model = "@cf/cloudflare/clef-flash";
const criteria = {
  keep: "Recent repeated direct interaction is evidence of a continuing connection worth preserving.",
  review: "Dated interaction or mutual following gives the owner a point to discuss. Present relevance remains open.",
  defer: "Sparse evidence leaves the relationship unresolved. Missing activity is not a reason to remove someone.",
};
const version = "x-following-v2";
const instructions = [
  "Assess only the anonymised evidence class referenced by this question.",
  "This is a dated following export. Labels are discussion suggestions only.",
  "Never infer an account is inactive, who it is, or why the owner followed from missing evidence.",
].join(" ");
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const band = (value) => value >= 2 ? "repeated" : value === 1 ? "once" : "absent";

function evidenceClass(account, generated) {
  const last = account.last.interaction && Date.parse(account.last.interaction);
  return {
    mutual: account.mutual,
    directInteractions: band(["reply", "repost", "mention"].reduce((total, action) => total + (account.counts[action] ?? 0), 0)),
    recentInteractions: band(account.recent ?? 0),
    archivedLikeJoin: Boolean(account.counts.like),
    interactionTime: !last ? "unknown" : Date.parse(generated) - last <= 365 * 86_400_000 ? "within-year" : "older",
    referencedAccountPost: Boolean(account.last.accountPost),
  };
}

const filepath = resolve(process.argv[2] ?? "");
const snapshot = JSON.parse(await readFile(filepath, "utf8"));
const classes = new Map();
const keys = new Map();
for (const account of snapshot.accounts) {
  const evidence = evidenceClass(account, snapshot.generated);
  const key = digest({ evidence, version, criteria, instructions, model });
  classes.set(key, evidence);
  keys.set(account.id, key);
}
const cachePath = join(dirname(filepath), "clef-evidence-classes.json");
const cache = await readFile(cachePath, "utf8").then(JSON.parse, (error) => {
  if (error.code !== "ENOENT") throw error;
  return { answers: {}, receipts: [] };
});
const pending = [...classes].filter(([key]) => !cache.answers[key]);
if (pending.length) {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_EMAIL, CLOUDFLARE_API_KEY } = process.env;
  if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_EMAIL || !CLOUDFLARE_API_KEY)
    throw new Error("The existing Workers AI credentials are unavailable.");
  const evidence = pending.map(([, facts], index) => ({ id: `class-${index}`, ...facts }));
  const payload = {
    model: "clef-flash",
    state: JSON.stringify({ evidence }),
    questions: Object.fromEntries(evidence.map(({ id }) => [
      id, { type: "choice", instructions: `Classify ${id}. ${instructions}`, criteria },
    ])),
  };
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", "X-Auth-Email": CLOUDFLARE_API_EMAIL, "X-Auth-Key": CLOUDFLARE_API_KEY,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
  const document = await response.json();
  if (!response.ok || !document.success || !document.result?.answers)
    throw new Error(`Clef batch did not complete (HTTP ${response.status}).`);
  for (const [index, [key]] of pending.entries()) {
    const { choice: action, confidence } = document.result.answers[`class-${index}`] ?? {};
    if (!Object.hasOwn(criteria, action) || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)
      throw new Error("Clef returned an invalid recommendation.");
    cache.answers[key] = { action, confidence };
  }
  cache.receipts.push({ model, version, classes: pending.length, inputHash: digest(payload), usage: document.result.usage });
  await writeFile(cachePath, JSON.stringify(cache, null, 2) + "\n", { mode: 0o600 });
}
for (const account of snapshot.accounts) account.clef = cache.answers[keys.get(account.id)];
const swap = filepath + ".clef";
await writeFile(swap, JSON.stringify(snapshot), { mode: 0o600, flag: "wx" });
await rename(swap, filepath);
const counts = {};
for (const account of snapshot.accounts) counts[account.clef.action] = (counts[account.clef.action] ?? 0) + 1;
console.log(JSON.stringify({ model, accounts: snapshot.accounts.length, classes: classes.size, evaluatedNow: pending.length, counts,
  ...(pending.length && { usage: cache.receipts.at(-1).usage }) }));
