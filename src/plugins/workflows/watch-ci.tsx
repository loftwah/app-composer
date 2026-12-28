import { localProposal } from "../../lib/watch-ci-return";
import { useEffect, useState, useRef } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type { WatchView } from "../../lib/watch-ci-workflow";

const base = "/_emdash/api/plugins/composer-stacks/workflows";
const example = {
  repository: "rust-lang/rustlings",
  ref: "main",
  workflow: "rust.yml",
  name: "fmt",
};
const labels = {
  repository: "Public GitHub repository",
  ref: "Branch or PR number (#42)",
  workflow: "Workflow file",
  name: "Required job",
};
const when = (n?: number | null) =>
  n
    ? new Date(n).toLocaleString() +
      " · " +
      new Date(n).toISOString().slice(11, 16) +
      " UTC"
    : "None";
const outcomes = {
  ready: "Waiting for a new check",
  healthy: "Passed",
  pending: "Job pending",
  stale: "Unverified revision",
  unknown: "Could not verify",
  repeat: "Same failure",
  investigate: "Review this failure",
  rejected: "Investigation unavailable",
  uncertain: "Check delivery",
  recovered: "Verified recovery",
};
export function WatchCI({ workspace }: { workspace: string }) {
  const [info, set] = useState<WatchView | null>(null),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  const [fields, edit] = useState(example),
    [notice, say] = useState(""),
    [now, tick] = useState(Date.now());
  const [local, showLocal] = useState<ReturnType<typeof localProposal> | null>(
      null,
    ),
    generation = useRef(0);
  const lock = useRef(false),
    context = useRef<string | null>(null);
  async function call(
    operation?: string,
    options: Record<string, unknown> = {},
  ) {
    if (lock.current) return;
    generation.current++;
    showLocal(null);
    lock.current = true;
    working(true);
    fail("");
    say("");
    try {
      const res = await apiFetch(
        base +
          (operation
            ? "Write"
            : "Read?" + new URLSearchParams({ workspace, action: "watch-ci" })),
        operation
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workspace,
                action: "watch-ci",
                actor: info?.actor,
                membership: info?.membership,
                expected: info?.revision,
                confirm: true,
                operation,
                ...options,
              }),
            }
          : { cache: "no-store" },
      );
      const value = await parseApiResponse<WatchView>(
        res,
        "Could not confirm the watch. Refresh its history.",
      );
      if (value?.workspace !== workspace || value.host !== "Composer")
        throw Error();
      if (context.current !== null && context.current !== value.membership)
        throw Error();
      context.current = value.membership;
      set(value);
      tick(Date.now());
      say(
        operation === "configure"
          ? "Saved with automatic checks off. Run once to verify the job."
          : operation === "remove"
            ? "Watch removed."
            : operation === "review"
              ? "Review recorded. The failure stays open until a verified pass."
              : operation === "evidence"
                ? "Matched the local evidence to this job."
                : operation === "run"
                  ? "Check recorded."
                  : operation === "pause"
                    ? "Automatic checks stopped."
                    : operation === "start"
                      ? "Five-minute checks enabled."
                      : "",
      );
    } catch {
      set(null);
      fail(
        "Could not confirm this watch. Check your owner access and the exact GitHub names. Refresh before retrying.",
      );
    } finally {
      lock.current = false;
      working(false);
    }
  }
  useEffect(() => {
    void call();
    const timer = setInterval(() => tick(Date.now()), 5000);
    const clear = () => {
      generation.current++;
      showLocal(null);
    };
    window.addEventListener("pagehide", clear);
    return () => {
      clear();
      clearInterval(timer);
      window.removeEventListener("pagehide", clear);
    };
  }, []);
  const s = info?.state,
    t = info?.target,
    last = info?.history[0],
    job = s?.latest;
  const held = !!info?.lease,
    blocked = held && info!.lease > now;
  const earliest = Math.max(s?.retryAt ?? 0, info?.cooldown ?? 0);
  const stale = info?.stale || !s?.lastRead || now - s.lastRead >= 600000;
  const brief = !stale && info?.brief;
  const command =
    t &&
    "node scripts/watch-ci.mjs investigate " +
      [t.repository, t.ref, t.workflow, t.name]
        .map((v) => "'" + v + "'")
        .join(" ");
  async function compare(file: File) {
    const epoch = ++generation.current;
    showLocal(null);
    fail("");
    try {
      if (!brief || !job || file.size > 16000) throw Error();
      const value = localProposal(
        JSON.parse(await file.text()),
        job,
        brief.request,
      );
      if (epoch === generation.current) showLocal(value);
    } catch {
      if (epoch === generation.current)
        fail(
          "Choose a proposal for this exact active job and attempt. Rejected, historical and mismatched returns stay closed.",
        );
    }
  }
  async function upload(file: File) {
    const epoch = ++generation.current;
    try {
      if (!t || !job || file.size > 16000) throw Error();
      const { ready, target, observation, request } = JSON.parse(
        await file.text(),
      );
      if (
        !ready ||
        Object.keys(labels).some(
          (k) => target[k] !== t[k as keyof typeof labels],
        ) ||
        ["sha", "run", "attempt", "jobId", "step"].some(
          (k) => observation[k] !== job[k as keyof typeof job],
        ) ||
        request.sha !== job.sha ||
        request.step !== job.step ||
        typeof request.excerpt !== "string" ||
        !/^(FAIL Fern: \d{1,3} \(expected [23]\) · Moss: \d{1,3} \(expected 1\)|AssertionError in the job log\.|Diff in the job log\.|##\[error\] annotation in the job log\.)$/.test(
          request.excerpt,
        )
      )
        throw Error();
      if (epoch !== generation.current) return;
      const { sha, run, attempt, jobId, step } = job;
      if (
        confirm(
          "Save this locally reported marker for job " +
            jobId +
            "?\n" +
            request.excerpt +
            "\nComposer cannot independently verify this log.",
        )
      )
        await call("evidence", {
          evidence: {
            sha,
            run,
            attempt,
            jobId,
            step,
            excerpt: request.excerpt,
          },
        });
    } catch {
      fail(
        "Choose a current investigation JSON for this exact job, attempt and step. No local data was sent.",
      );
    }
  }
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(info, null, 2)], { type: "application/json" }),
    );
    link.download = "watch-ci.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <details
      className="cw-ci"
      id="watch-ci"
      open={typeof location !== "undefined" && location.hash === "#watch-ci"}
    >
      <summary>
        Watch CI{" "}
        <span>
          {!info
            ? ""
            : info.active
              ? "Every five minutes"
              : t
                ? "Automatic checks off"
                : "Check a GitHub job"}
        </span>
      </summary>
      {!t && (
        <p>
          Check a public branch or an open pull request from the same
          repository. Composer reads GitHub without credentials. This watch
          belongs to your account in this workspace.
        </p>
      )}
      <div className="cw-actions">
        <button disabled={busy} onClick={() => void call()}>
          Refresh watch
        </button>
        <a href="/benchmarks/watch-ci#academy" target="_blank" rel="noreferrer">
          Try the recorded example
        </a>
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status">{busy ? "Checking the watch…" : notice}</p>
      {info && !t && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void call("configure", { target: fields });
          }}
        >
          <p>
            Replace the Rustlings example with your job. Use the exact spelling
            on GitHub.
          </p>
          <div className="cw-ci-grid">
            {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
              <label key={k}>
                {labels[k]}
                <input
                  required
                  maxLength={160}
                  value={fields[k]}
                  disabled={busy}
                  onChange={(e) => edit({ ...fields, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <button disabled={busy}>Save with automatic checks off</button>
        </form>
      )}
      {info && t && (
        <>
          <h3>
            {t.name} · {t.repository}
          </h3>
          <p>
            {t.ref} · {t.workflow}
          </p>
          <p>
            <strong>
              {held
                ? blocked
                  ? "Check in progress"
                  : "Interrupted check"
                : s
                  ? outcomes[s.result]
                  : "No check yet"}
            </strong>{" "}
            {stale && s && "· No current confirmation"}{" "}
            {s?.hold && "· Failure remains open"}
          </p>
          {s?.reason && (
            <p>
              {s.reason === "429"
                ? "GitHub rate limit reached."
                : s.reason === "missing"
                  ? "GitHub did not confirm the exact run, attempt and job."
                  : last?.logs
                    ? "The job failed. Composer could not verify a complete public log."
                    : "Check repository access and the current branch or PR."}
            </p>
          )}
          {job && (
            <p>
              Last observed job{" "}
              <a
                href={
                  "https://github.com/" +
                  t.repository +
                  "/actions/runs/" +
                  job.run +
                  (job.jobId ? "/job/" + job.jobId : "")
                }
                target="_blank"
                rel="noreferrer"
              >
                {job.sha.slice(0, 9)} · attempt {job.attempt}
              </a>{" "}
              {job.step ? " · failed step " + job.step : ""}
            </p>
          )}
          <p>
            Last confirmed check · {when(s?.lastRead)}
            <br />
            Next scheduled check · {info.active ? when(info.due) : "Off"}
          </p>
          <p>
            Checks run on Composer even when your computer is off. Missed checks
            are skipped. A typical pass uses five public reads. GitHub’s shared
            limits may interrupt checks. No model calls, messages or code
            changes. Hosting cost unknown.
          </p>
          {earliest > now && <p>Check again after {when(earliest)}.</p>}
          <div className="cw-actions">
            <button
              disabled={busy || blocked || earliest > now}
              onClick={() => void call("run")}
            >
              Check once now
            </button>
            {info.active ? (
              <button disabled={busy} onClick={() => void call("pause")}>
                Pause checks
              </button>
            ) : (
              last && (
                <button
                  disabled={busy || blocked}
                  onClick={() => void call("start")}
                >
                  Check every five minutes
                </button>
              )
            )}
            <button onClick={download}>Export watch history</button>
            <button
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "Remove this watch, including its private history and cases?",
                  )
                )
                  void call("remove");
              }}
            >
              Remove watch
            </button>
          </div>
          {brief && (
            <section>
              <h3>Investigation for {brief.request.sha.slice(0, 9)}</h3>
              <p>
                {brief.source === "local evidence" ? "Reported locally · " : ""}
                {brief.request.excerpt}
              </p>
              <p>{brief.hypothesis}</p>
              <p>{brief.verify}</p>
              <label>
                Read-only handoff for your agent
                <textarea
                  readOnly
                  rows={7}
                  value={brief.request.prompt}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <p>
                Nothing has been sent. A review leaves the failure open. Only a
                passing successor clears it.
              </p>
              <details>
                <summary>Compare your agent’s proposal</summary>
                <p>
                  In a Composer checkout, connect your chosen agent to this
                  local MCP server only if it may inspect this job and its log.
                </p>
                <pre>
                  {command?.replace(" investigate ", " mcp ")} --gh-metadata
                  --gh-logs --receive-review
                </pre>
                <p>
                  Ask the agent to check once with watch_ci, investigate a
                  current failure and use watch_ci_return to suggest a cause and
                  a test. Review what your agent may send to its provider. Then
                  run
                </p>
                <pre>{command} &gt; proposal.json</pre>
                <label>
                  Read proposal on this device
                  <input
                    type="file"
                    accept=".json"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void compare(f);
                    }}
                  />
                </label>
                {local && (
                  <>
                    <h3>Unverified proposal · {local.source}</h3>
                    <p>{local.hypothesis}</p>
                    <p>{local.verify}</p>
                    <p>
                      Only visible in this tab. Refreshing clears it. Use the
                      local decline command to reject it in the agent’s inbox.
                    </p>
                    <pre>
                      {command?.replace(" investigate ", " decline ")} --job-id=
                      {job?.jobId}
                    </pre>
                    <button
                      onClick={() => {
                        generation.current++;
                        showLocal(null);
                      }}
                    >
                      Clear local proposal
                    </button>
                  </>
                )}
              </details>
              {info.canOpenDecisions && (
                <p>
                  Need a release decision?{" "}
                  <a
                    href="/_emdash/admin/plugins/composer-decisions/review?id=new"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open a blank decision
                  </a>
                  . Only add evidence cleared for other administrators. Nothing
                  is copied.
                </p>
              )}
              {brief.reviewed ? (
                <p>Reviewed {when(brief.reviewed)}</p>
              ) : (
                <button disabled={busy} onClick={() => void call("review")}>
                  Mark reviewed and keep on hold
                </button>
              )}
            </section>
          )}
          {s?.result === "unknown" &&
            !!last?.logs &&
            job?.status === "fail" && (
              <section>
                <h3>Bring a local investigation</h3>
                <p>
                  With an existing GitHub CLI login and permission to read the
                  job log, check this same target in a Composer checkout. Review
                  the result before sharing the marker. Composer checks the job
                  identity and cannot verify a local excerpt independently.
                </p>
                <pre>
                  {command?.replace(" investigate ", " run ")} --gh-metadata
                  --gh-logs{"\n"}
                  {command} &gt; investigation.json
                </pre>
                {now - last.at <= 300000 ? (
                  <label>
                    Review local investigation JSON
                    <input
                      type="file"
                      accept=".json"
                      disabled={busy}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void upload(f);
                      }}
                    />
                  </label>
                ) : (
                  <p>
                    Check again to confirm the current job before adding
                    evidence.
                  </p>
                )}
              </section>
            )}
          {last && (
            <details>
              <summary>Recent checks · {info.history.length}</summary>
              <p>
                Up to 24 checks and 8 investigations retained. Export before
                removing a watch. No automatic agent delivery.
              </p>
              <ol>
                {info.history.map((h, i) => (
                  <li key={i}>
                    <strong>{outcomes[h.result]}</strong> · {h.source} ·{" "}
                    {when(h.at)}
                    <br />
                    {h.calls} metadata reads · {h.logs} log reads ·{" "}
                    {h.elapsedMs} ms · {h.missed} intervals missed{" "}
                    {h.run && (
                      <a
                        href={
                          "https://github.com/" +
                          t.repository +
                          "/actions/runs/" +
                          h.run
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        {h.sha?.slice(0, 9)} · attempt {h.attempt}
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </details>
  );
}
