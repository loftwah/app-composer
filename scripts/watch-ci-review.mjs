// Optional on-device investigator for the public Academy counting exercise.
// No command, URL, prompt or model name comes from an incident or tool input.
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const marker = "FAIL Fern: 2 (expected 2) · Moss: 0 (expected 1)";
export const academy = {
  repository: "loftwah/depot-educator-lab",
  ref: "lab/tenant-check",
  workflow: "tenant-counts.yml",
  name: "tenant-counts",
};
export function supported(request) {
  return (
    request.excerpt === marker &&
    Object.entries(academy).every(([k, v]) => request.target[k] === v)
  );
}
const note = z
  .string()
  .trim()
  .min(10)
  .max(400)
  .regex(/^[^\p{Cc}\p{Cf}<>]+$/u)
  .refine(
    (value) =>
      !/(?:https?:|www\.|@|bearer |api[_ -]?key|token[ =:])/i.test(value),
  );
export const proposal = z.strictObject({ hypothesis: note, verify: note });
const count = z.number().int().nonnegative().max(1000000);
const answer = z.strictObject({
  fernObserved: count,
  mossObserved: count,
  mossExpected: count,
  fernIfMossFirst: count,
  mossIfMossFirst: count,
  hypothesis: note,
  verify: note,
  inputTokens: count,
  outputTokens: count,
});
// Independent hand-coded check against the public teaching inputs. Never run
// repository code fetched from CI, and never feed a model the expected replay.
export function counterexample() {
  const fern = [
      ["Fern", "A"],
      ["Fern", "A"],
      ["Fern", "B"],
    ],
    moss = [["Moss", "A"]];
  function count(events, scoped) {
    const total = { Fern: 0, Moss: 0 },
      seen = new Set();
    for (const [name, id] of events) {
      const key = scoped ? name + "/" + id : id;
      if (!seen.has(key)) total[name]++;
      seen.add(key);
    }
    return total;
  }
  return {
    original: count([...fern, ...moss], false),
    reversed: count([...moss, ...fern], false),
    scoped: count([...fern, ...moss], true),
    scopedReversed: count([...moss, ...fern], true),
    fresh: count([...moss, ...fern, ["Fern", "C"]], true),
  };
}
export function verifyAnswer(raw) {
  const x = answer.parse(raw);
  const text = x.hypothesis + " " + x.verify;
  // A factual mismatch vetoes the draft. Passing these checks is not a
  // semantic judgement. Only the owner may accept the proposed diagnosis.
  const replay = counterexample();
  const plausible =
    x.fernObserved === replay.original.Fern &&
    x.mossObserved === replay.original.Moss &&
    x.mossExpected === replay.scoped.Moss &&
    x.fernIfMossFirst === replay.reversed.Fern &&
    x.mossIfMossFirst === replay.reversed.Moss &&
    /Moss/i.test(x.hypothesis) &&
    /Fern/i.test(text) &&
    /event/i.test(text) &&
    /(first|order|before|reverse)/i.test(x.verify) &&
    !/cache|network|timeout|database|server|Moss.{0,40}before Fern/i.test(
      x.hypothesis,
    );
  return {
    state: plausible ? "proposed" : "rejected",
    answer: x,
    ...(plausible ? { hypothesis: x.hypothesis, verify: x.verify } : {}),
  };
}
function run(executable, args, cwd, input = "") {
  return new Promise((resolve, reject) => {
    const child = execFile(
      executable,
      args,
      {
        cwd,
        timeout: 45000,
        maxBuffer: 32000,
        env: { HOME: process.env.HOME, PATH: "/usr/bin:/bin", TMPDIR: cwd },
      },
      (error, stdout) =>
        error
          ? reject(Error("Local investigator unavailable."))
          : resolve(stdout),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
export async function appleReview(request) {
  if (
    !supported(request) ||
    process.platform !== "darwin" ||
    process.arch !== "arm64"
  )
    throw Error("Unsupported case");
  const dir = mkdtempSync(join(tmpdir(), "watch-ci-model-"));
  try {
    const binary = join(dir, "investigate");
    await run(
      "/usr/bin/swiftc",
      [
        "-target",
        "arm64-apple-macosx26.4",
        fileURLToPath(
          new URL("./watch-ci-investigator.swift", import.meta.url),
        ),
        "-o",
        binary,
      ],
      dir,
    );
    return JSON.parse(await run(binary, [], dir, marker));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The claim precedes inference, so a loss of acknowledgement is an unknown
// outcome, never permission to spend a second request on the same case.
export function localReviews(db, key) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS ci_reviews(id TEXT PRIMARY KEY,k TEXT NOT NULL,body TEXT NOT NULL)",
  );
  const current = `EXISTS (SELECT 1 FROM watches WHERE k=? AND json_extract(body,'$.incident')=?
 AND revision=? AND json_extract(body,'$.paused')=0 AND json_extract(body,'$.leaseUntil')=0
 AND json_extract(body,'$.result') IN ('investigate','repeat')
 AND json_extract(body,'$.lastRead') BETWEEN ? AND ?)`;
  const params = (brief, now) => [
    key,
    brief.caseKey,
    brief.revision,
    now - 600000,
    now,
  ];
  function read(id) {
    const hit = db
      .prepare("SELECT body FROM ci_reviews WHERE id=? AND k=?")
      .get(id, key);
    return hit ? JSON.parse(hit.body) : null;
  }
  const write = (brief, data, now) =>
    db
      .prepare("INSERT OR IGNORE INTO ci_reviews SELECT ?,?,? WHERE " + current)
      .run(brief.caseKey, key, JSON.stringify(data), ...params(brief, now))
      .changes;
  return {
    read,
    async run(brief, investigate, now) {
      if (!brief.ready || !supported(brief.request)) return null;
      const id = brief.caseKey,
        claim = {
          source: "Apple Foundation Models",
          caseKey: id,
          jobId: brief.observation.jobId,
          state: "unconfirmed",
          at: now,
        };
      const start = Date.now();
      if (!write(brief, claim, now)) return null;
      let result;
      try {
        result = verifyAnswer(await investigate(brief.request));
      } catch {
        result = { state: "unconfirmed" };
      }
      const elapsedMs = Date.now() - start;
      const value = { ...claim, ...result, elapsedMs };
      const changed = db
        .prepare(
          "UPDATE ci_reviews SET body=? WHERE id=? AND k=? AND body=? AND " +
            current,
        )
        .run(
          JSON.stringify(value),
          id,
          key,
          JSON.stringify(claim),
          ...params(brief, now + elapsedMs),
        ).changes;
      return changed ? value : { ...claim, elapsedMs };
    },
    submit(brief, submission, now) {
      if (
        !brief.ready ||
        submission?.caseKey !== brief.caseKey ||
        submission.jobId !== brief.observation.jobId ||
        !submission.jobId
      )
        return { accepted: false };
      const data = {
        source: "Local MCP agent",
        caseKey: brief.caseKey,
        jobId: brief.observation.jobId,
        state: "proposed",
        ...proposal.parse(submission.proposal),
      };
      const previous = read(brief.caseKey);
      if (previous)
        return {
          accepted: Object.entries(data).every(([k, v]) => previous[k] === v),
          duplicate: true,
        };
      return { accepted: !!write(brief, { ...data, at: now }, now) };
    },
    decline(brief, now) {
      if (!brief.ready) return { declined: false };
      const old = read(brief.caseKey);
      if (!old || old.state !== "proposed") return { declined: false };
      return {
        declined: !!db
          .prepare(
            "UPDATE ci_reviews SET body=? WHERE id=? AND k=? AND body=? AND " +
              current,
          )
          .run(
            JSON.stringify({ ...old, state: "declined", declinedAt: now }),
            brief.caseKey,
            key,
            JSON.stringify(old),
            ...params(brief, now),
          ).changes,
      };
    },
  };
}
