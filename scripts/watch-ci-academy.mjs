// Optional, explicit historical check of three immutable teaching jobs.
// Always separate from current branch state. No new runner job is started.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import receipt from "../benchmarks/watch-ci/academy.json" with { type: "json" };
import { cliMetadata, openWatch, readLog } from "./watch-ci-local.mjs";
import { academy, appleReview, marker } from "./watch-ci-review.mjs";

export async function replay(
  file,
  {
    investigator,
    transport = cliMetadata(academy.repository),
    log = readLog,
  } = {},
) {
  const target = { workspace: "academy-history", ...academy };
  const { repository, ref, workflow, name } = target,
    base = "https://api.github.com/repos/" + repository;
  const sources = [
    receipt.observations[0].observed,
    receipt.brief,
    receipt.recovery,
  ];
  const metrics = { metadata: 0, logs: 0 };
  const get = async (path) => {
    metrics.metadata++;
    const res = await transport(base + path, {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok)
      throw Error("GitHub read refused. Stop and check your allowance.");
    return res.json();
  };
  const repo = await get("");
  if (
    repo.full_name !== repository ||
    repo.private !== false ||
    repo.visibility !== "public" ||
    repo.fork !== false
  )
    throw Error("Unverified public repository.");
  const rows = [];
  for (const item of sources) {
    const { run, attempt, sha, jobId, step } = item;
    const conclusion = step ? "failure" : "success";
    const r = await get("/actions/runs/" + run);
    if (
      r.repository?.private !== false ||
      r.repository.full_name !== repository ||
      r.head_repository?.full_name !== repository ||
      r.head_branch !== ref ||
      r.event !== "push" ||
      r.path !== ".github/workflows/" + workflow ||
      r.id !== run ||
      r.run_attempt !== attempt ||
      r.head_sha !== sha ||
      r.status !== "completed" ||
      r.conclusion !== conclusion
    )
      throw Error("Recorded run has changed.");
    const result = await get(
      "/actions/runs/" + run + "/attempts/" + attempt + "/jobs?per_page=100",
    );
    const candidates = result.jobs.filter((j) => j.name === name);
    const j = candidates[0];
    if (
      result.total_count !== result.jobs.length ||
      candidates.length !== 1 ||
      j.id !== jobId ||
      j.run_id !== run ||
      j.head_sha !== sha ||
      j.run_attempt !== attempt ||
      j.status !== "completed" ||
      j.conclusion !== conclusion ||
      j.steps?.find((s) => s.conclusion === "failure")?.number !== step
    )
      throw Error("Recorded job has changed.");
    rows.push({
      repository,
      ref,
      workflow,
      name,
      run,
      sha,
      head: sha,
      attempt,
      jobId,
      step,
      status: step ? "fail" : "pass",
    });
  }
  const compare = await get(
    "/compare/" + rows[1].sha + "..." + rows[2].sha + "?per_page=1",
  );
  if (
    compare.status !== "ahead" ||
    compare.merge_base_commit?.sha !== rows[1].sha
  )
    throw Error("Recovery ancestry not verified.");
  rows[2].successorOf = rows[1].sha;
  let position = 0;
  const watch = openWatch(file, target, {
    reader: () => rows[position],
    investigator,
    excerpt: async (job) => {
      if (job.jobId !== receipt.brief.jobId) throw Error();
      metrics.logs++;
      const value = await log(repository, job.jobId, metrics);
      return value === marker ? value : null;
    },
  });
  try {
    const initial = await watch.command("inspect");
    if (
      initial.state?.result === "healthy" &&
      initial.state.latest?.sha === rows[2].sha
    )
      return {
        historical: true,
        previous: true,
        metrics,
        history: initial.history,
        findings: initial.findings,
      };
    const polls = [];
    let investigation = null;
    for (const n of [0, 1, 1, 0, 2, 2]) {
      position = n;
      const { poll } = await watch.command("run");
      polls.push(poll);
      if (poll.result === "investigate")
        investigation = await watch.command("investigate");
      if (["unknown", "backoff", "busy", "paused"].includes(poll.result))
        throw Error("Historical observation unavailable. No further checks.");
    }
    const end = await watch.command("inspect");
    return {
      historical: true,
      metrics,
      polls,
      investigation,
      findings: end.findings,
      recovered:
        end.state.hold === null && end.state.latest.sha === rows[2].sha,
    };
  } finally {
    watch.close();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const flags = process.argv.slice(2);
  if (
    !["--gh-logs", "--gh-logs --apple-investigator"].includes(flags.join(" "))
  )
    throw Error("Choose --gh-logs and optionally --apple-investigator.");
  process.umask(0o077);
  const dir = join(homedir(), ".composer", "watch-ci");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  console.log(
    JSON.stringify(
      await replay(join(dir, "academy-history.sqlite"), {
        investigator: flags.length === 2 ? appleReview : undefined,
      }),
      null,
      2,
    ),
  );
}
