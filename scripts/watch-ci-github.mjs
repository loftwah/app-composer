// Public pushes and same-repository PRs. Never forward local credentials or follow a log redirect.
export async function readGitHub(target, previous, get, selection = {}) {
  const { repository, ref, workflow, name } = target;
  const base = "/repos/" + repository;
  const missing = { status: "missing" };
  const pull = /^#[1-9][0-9]{0,8}$/.test(ref) ? Number(ref.slice(1)) : null;
  const event = pull ? "pull_request" : "push";
  let headBranch = pull ? "" : ref;
  const branch = () =>
    pull
      ? get(base + "/pulls/" + pull).then((row) => {
          if (
            row.number !== pull ||
            row.state !== "open" ||
            row.base?.repo?.full_name !== repository ||
            row.head?.repo?.full_name !== repository ||
            !row.head.ref ||
            (headBranch && headBranch !== row.head.ref)
          )
            return null;
          headBranch = row.head.ref;
          return row.head.sha;
        })
      : get(base + "/branches/" + encodeURIComponent(ref)).then(
          (row) => row.commit.sha,
        );
  const head = await branch();
  if (!/^[0-9a-f]{40}$/.test(head)) return missing;
  const query = new URLSearchParams({
    branch: headBranch,
    event,
    head_sha: head,
    per_page: "1",
  });
  const runsUrl = base + "/actions/workflows/" + workflow + "/runs?" + query;
  const runs = await get(runsUrl);
  const run = runs.workflow_runs[0];
  if (
    !run ||
    (selection.strict &&
      (run.repository?.full_name !== repository ||
        run.repository.private !== false ||
        run.repository.fork !== false)) ||
    run.head_sha !== head ||
    run.head_branch !== headBranch ||
    run.event !== event ||
    (pull &&
      !run.pull_requests?.some(
        (pr) => pr.number === pull && pr.head?.sha === head,
      )) ||
    run.path !== ".github/workflows/" + workflow ||
    run.head_repository?.full_name !== repository ||
    !Number.isSafeInteger(run.id) ||
    !Number.isSafeInteger(run.run_attempt)
  )
    return missing;
  const result = await get(
    base +
      "/actions/runs/" +
      run.id +
      "/attempts/" +
      run.run_attempt +
      "/jobs?per_page=100",
  );
  const matches = result.jobs.filter((job) => job.name === name);
  if (result.total_count !== result.jobs.length || matches.length !== 1)
    return missing;
  const job = matches[0];
  if (
    job.run_id !== run.id ||
    job.head_sha !== head ||
    job.run_attempt !== run.run_attempt
  )
    return missing;
  const row = {
    repository,
    ref,
    workflow,
    name,
    head,
    sha: head,
    run: run.id,
    attempt: run.run_attempt,
    status: "pending",
  };
  if (Number.isSafeInteger(job.id) && job.id > 0) row.jobId = job.id;
  if (job.status === "completed" && run.status === "completed") {
    if (job.conclusion === "success") {
      row.status = "pass";
      if (previous.hold && previous.hold !== head) {
        const compare = await get(
          base + "/compare/" + previous.hold + "..." + head + "?per_page=1",
        );
        if (
          compare.status === "ahead" &&
          compare.merge_base_commit?.sha === previous.hold
        )
          row.successorOf = previous.hold;
      }
    } else if (job.conclusion === "failure") {
      const step = job.steps?.find((s) => s.conclusion === "failure");
      if (!step) return missing;
      row.status = "fail";
      row.step = step.number;
      if (!Number.isSafeInteger(job.id) || job.id < 1) return missing;
    } else return missing;
  }
  // Re-check the latest attempt before clearing a hold. The branch SHA
  // stays the same when a rerun supersedes the job we just read.
  if (row.successorOf || (selection.strict && row.status !== "pending")) {
    const latest = (await get(runsUrl)).workflow_runs?.[0];
    if (
      !latest ||
      latest.id !== run.id ||
      latest.run_attempt !== run.run_attempt ||
      latest.status !== "completed" ||
      latest.conclusion !== run.conclusion ||
      latest.head_sha !== head ||
      latest.event !== run.event ||
      latest.path !== run.path ||
      latest.head_branch !== headBranch ||
      (pull &&
        !latest.pull_requests?.some(
          (pr) => pr.number === pull && pr.head?.sha === head,
        )) ||
      latest.head_repository?.full_name !== repository
    ) {
      selection.runChanged = true;
      return missing;
    }
  }
  const lastHead = await branch();
  if (lastHead !== head) {
    selection.headChanged = true;
    return missing;
  }
  if (row.status === "fail") selection.jobId = job.id;
  return row;
}

export async function observe(
  target,
  previous,
  metrics,
  transport = fetch,
  selection = {},
  requirePublic = false,
) {
  try {
    const get = async (path) => {
      metrics.calls++;
      const response = await transport("https://api.github.com" + path, {
        signal: AbortSignal.timeout(7000),
        redirect: selection.strict ? "manual" : "error",
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Composer-CI-reader",
          "Cache-Control": "no-cache",
        },
      });
      const wait = Number(response.headers.get("retry-after"));
      if (
        response.status === 429 ||
        (response.status === 403 &&
          (wait || response.headers.get("x-ratelimit-remaining") === "0"))
      ) {
        await response.body?.cancel?.();
        const reset = Number(response.headers.get("x-ratelimit-reset")) || 0;
        throw {
          status: "429",
          retryAt: Math.max(Date.now() + 1000 * (wait || 60), reset * 1000),
        };
      }
      if (!response.ok) {
        await response.body?.cancel?.();
        throw { status: "denied" };
      }
      let size = 0;
      const parts = [];
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 2000000) throw Error();
        parts.push(chunk);
      }
      return JSON.parse(Buffer.concat(parts).toString());
    };
    if (requirePublic) {
      const repo = await get("/repos/" + target.repository);
      if (
        repo.full_name !== target.repository ||
        repo.private !== false ||
        repo.visibility !== "public" ||
        repo.fork !== false
      )
        return { status: "denied" };
    }
    return await readGitHub(target, previous, get, selection);
  } catch (error) {
    return error?.status === "429" ? error : { status: "denied" };
  }
}
