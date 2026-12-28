import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  reviewPrompt,
  workshopReview,
} from "../../lib/maintenance-suggestions";
import { maintenanceRevision } from "../../lib/spec.mjs";
import { promptModule } from "../../lib/prompt-library";
import type { TaskView } from "../../lib/maintenance-task";
const base = "/_emdash/api/plugins/composer-stacks/workflows";
const times = { manual: 0, once: 60, daily: 1440, weekly: 10080, release: 15 };
const labels = {
  manual: "Only when I ask",
  once: "Once in an hour",
  daily: "Every day",
  weekly: "Every week",
  release: "Watch for changes every 15 minutes",
};
const date = (n: number) =>
  new Date(n).toLocaleString() +
  " · " +
  new Date(n).toISOString().slice(11, 16) +
  " UTC";
function download(name: string, text: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
type Config = NonNullable<TaskView["config"]>;
function Suggestions({
  target,
  state,
}: {
  target: TaskView["targets"][number];
  state?: string;
}) {
  const [goal, type] = useState("Keep my app healthy, lean and cheap.");
  const [notice, say] = useState("");
  const journey =
    target.app === "guestbook"
      ? "Check whether a new visitor can reach the note form. Stop before posting."
      : "Check that a visitor can reach a public profile and follow its visible links.";
  const cards = [
    ...(state && state !== "matched"
      ? [
          [
            "find-bug",
            "The last read could not confirm this release. Check the live version before reviewing its code.",
          ],
        ]
      : []),
    ["health", journey + " A release check can miss a broken page."],
    ...(/cheap|cost|money|bill|budget|spend/i.test(goal)
      ? [
          [
            "costs",
            "Trace the largest change using authorised usage totals. Stop if figures are missing.",
          ],
        ]
      : []),
    ...(/lean|unused|smaller|simpl/i.test(goal)
      ? [
          [
            "remove-unused",
            "Trace callers before suggesting removal. A missed caller could break a rarely used path.",
          ],
        ]
      : []),
    ...(/access|keyboard|screen reader/i.test(goal)
      ? [
          [
            "accessibility",
            "Test the main controls without a mouse. Review any changes before release.",
          ],
        ]
      : []),
    ...(/update|secur|depend|cve/i.test(goal)
      ? [
          [
            "updates",
            "Check installed versions first. Updates can change compatibility.",
          ],
        ]
      : []),
    [
      "regressions",
      "Compare recent changes with the last working release. Stop if the baseline is unclear.",
    ],
  ].slice(0, 4);
  return (
    <details>
      <summary>Choose a task for {target.title}</summary>
      <label>
        Your goal
        <textarea
          autoComplete="off"
          maxLength={400}
          value={goal}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      <p>
        Keywords choose suggestions here. Your note stays in this tab and out of
        the prompts. Each is one read-only review in your agent. Allow time for
        a code review and check your agent’s usage fees first. Stop if it needs
        extra access.
      </p>
      {/share|campaign|weird useful|poster|manifesto/i.test(goal) && (
        <section>
          <h4>Try the Workshop campaign in Share</h4>
          <p>
            Check whether someone who saw{" "}
            <a href="/share/artwork/composer-workshop-01-manifesto">
              the public poster
            </a>{" "}
            knows what to try next. One manual review keeps draft changes
            private.
          </p>
          <details>
            <summary>Inspect campaign brief</summary>
            <pre>{workshopReview}</pre>
          </details>
          <button
            onClick={() => download("workshop-review.txt", workshopReview)}
          >
            Download campaign check
          </button>
        </section>
      )}
      <div className="cw-ci-grid">
        {cards.map(([id, why]) => {
          const prompt = reviewPrompt(id, target, journey).text;
          return (
            <div key={id}>
              <strong>{promptModule(id)?.title}</strong>
              <p>{why}</p>
              <details>
                <summary>Inspect prompt</summary>
                <pre>{prompt}</pre>
              </details>
              <div className="cw-actions">
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(prompt);
                      say(
                        "Copied. Run it in your agent and review the reply there.",
                      );
                    } catch {
                      say(
                        "Select the text under Inspect prompt or download it.",
                      );
                    }
                  }}
                >
                  Copy prompt
                </button>
                <button onClick={() => download(id + ".txt", prompt)}>
                  Download
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p role="status">{notice}</p>
      <a href="/prompts">All prompts and change permissions</a>
    </details>
  );
}
export function MaintenanceTask({ workspace }: { workspace: string }) {
  const [v, set] = useState<TaskView | null>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    lock = useRef(false),
    epoch = useRef(0),
    editor = useRef<string | null>(null),
    baseline = useRef(0);
  const [draft, edit] = useState<Config | null>(null),
    [now, tick] = useState(Date.now());
  const [open, toggle] = useState(
    typeof location !== "undefined" && location.hash === "#maintenance",
  );
  async function call(operation?: string) {
    if (lock.current) return;
    const request = ++epoch.current;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const res = await apiFetch(
        base +
          (operation
            ? "Write"
            : "Read?" +
              new URLSearchParams({ action: "maintenance", workspace })),
        operation
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "maintenance",
                workspace,
                actor: v?.actor,
                scope: v?.scope,
                expected: v?.revision,
                confirm: true,
                operation,
                config: operation === "save" ? draft : undefined,
                response:
                  operation === "reply" ? v?.reply?.revision : undefined,
              }),
            }
          : { cache: "no-store" },
      );
      const data = await parseApiResponse<TaskView>(
        res,
        "Refresh the check before trying again.",
      );
      if (request !== epoch.current) return;
      if (
        !data?.ok ||
        data.workspace !== workspace ||
        (v && v.actor !== data.actor)
      )
        throw Error();
      const identity = data.actor + "|" + data.scope;
      const preserve =
        !operation &&
        draft &&
        editor.current === identity &&
        data.targets.some((t) => t.app === draft.app && t.pin === draft.pin) &&
        (!draft.grant ||
          data.agents.some(
            (g) => g.id === draft.grant && g.revision === draft.grantRevision,
          ));
      editor.current = identity;
      set(data);
      if (!preserve) {
        edit(null);
        baseline.current = data.revision;
      } else
        fail(
          "Your unsaved settings are still here. Cancel to see the saved task or review the settings before saving.",
        );
      tick(Date.now());
    } catch {
      if (request !== epoch.current) return;
      set(null);
      fail(
        "Could not confirm this task. Check your sign-in and refresh before trying again. A request may have completed.",
      );
    } finally {
      if (request === epoch.current) {
        lock.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    if (!open) {
      set(null);
      return;
    }
    void call();
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      epoch.current++;
      lock.current = false;
    };
  }, [open]);
  const c = v?.config,
    d = draft ?? c;
  const target = v?.targets.find((t) => t.app === d?.app) ?? v?.targets[0];
  const agent = v?.agents.find((g) => g.id === d?.grant);
  const last = v?.latest;
  const proposals =
    "/_emdash/admin/plugins/composer-stacks/proposals?workspace=" +
    encodeURIComponent(workspace);
  const start = (app: Config["app"]) =>
    edit({
      app,
      task: "verify",
      version: maintenanceRevision,
      pin: v!.targets.find((t) => t.app === app)!.pin,
      cadence: "manual",
      notify: false,
      policy: "report",
      grant: null,
      grantRevision: null,
    });
  const held = !!v && v.lease > now;
  const expiring =
    !!agent &&
    !!d &&
    d.cadence !== "manual" &&
    Date.parse(agent.expires) <=
      ((!draft && v?.due) || now + times[d.cadence] * 60000);
  return (
    <details
      className="cw-ci"
      id="maintenance"
      open={open}
      onToggle={(e) => {
        if (e.target === e.currentTarget) toggle(e.currentTarget.open);
      }}
    >
      <summary>
        Keep your app working{" "}
        <span>
          {v?.blocked
            ? "Review access"
            : v?.due
              ? "Scheduled"
              : c && v?.paused
                ? "Paused"
                : "Check a release"}
        </span>
      </summary>
      {error && <p role="alert">{error}</p>}
      {!v && (
        <button disabled={busy} onClick={() => call()}>
          {busy ? "Loading…" : "Refresh task"}
        </button>
      )}
      {open && v && target && (
        <>
          <p>
            Does the public app report the release Composer expects? Check one
            standalone app in this workspace. This reads a public address and
            leaves app data alone.
          </p>
          {!c && (
            <details>
              <summary>Try a sample result</summary>
              <p>
                Imagine the app reports a different release. Check the revision
                on the release page. A second read can rule out a delay. If the
                revisions still differ, pause and check with the maintainer.
                This example makes no request.
              </p>
            </details>
          )}
          <Suggestions
            target={target}
            state={!draft ? last?.state : undefined}
          />
          {(!c || draft) && (
            <>
              <label>
                App
                <select
                  value={target.app}
                  disabled={busy}
                  onChange={(e) => start(e.target.value as Config["app"])}
                >
                  {v.targets.map((t) => (
                    <option key={t.app} value={t.app}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
              {!draft && (
                <div className="cw-actions">
                  <button onClick={() => start(target.app as Config["app"])}>
                    Set up release check
                  </button>
                </div>
              )}
            </>
          )}
          {draft && (
            <>
              <div className="cw-ci-grid">
                <label>
                  When to check
                  <select
                    disabled={busy}
                    value={draft.cadence}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        cadence: e.target.value as Config["cadence"],
                      })
                    }
                  >
                    {Object.entries(labels).map(([value, title]) => (
                      <option value={value} key={value}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Who reviews the evidence?
                  <select
                    disabled={busy}
                    value={draft.grant ?? ""}
                    onChange={(e) => {
                      const g = v.agents.find((a) => a.id === e.target.value);
                      edit({
                        ...draft,
                        grant: g?.id ?? null,
                        grantRevision: g?.revision ?? null,
                        policy: "report",
                      });
                    }}
                  >
                    <option value="">I’ll review it here</option>
                    {v.agents
                      .filter((g) => g.app === draft.app)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} · {g.environment} · {g.id.slice(-6)}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              {agent ? (
                <label>
                  Agent instructions
                  <select
                    disabled={busy}
                    value={draft.policy}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        policy: e.target.value as Config["policy"],
                      })
                    }
                  >
                    <option value="report">Report evidence only</option>
                    <option value="recommend">
                      Suggest a verification step
                    </option>
                  </select>
                </label>
              ) : (
                <p>
                  To use your own agent,{" "}
                  <a href={proposals}>check its proposal connection</a> for{" "}
                  {target.app}. Open Choose a task to copy a prompt.
                </p>
              )}
              {v.admin && (
                <label>
                  <input
                    type="checkbox"
                    checked={draft.notify}
                    disabled={busy}
                    onChange={(e) =>
                      edit({ ...draft, notify: e.target.checked })
                    }
                  />
                  Ask me in Decisions about a failed check or different release
                </label>
              )}
              <p>
                Saving keeps automatic checks off.
                {c
                  ? " Replacing this task clears its check history and stops future checks. Saved proposals and Decisions remain."
                  : ""}
              </p>
              {baseline.current !== v.revision && (
                <p role="alert">
                  This task changed while you edited it. Cancel to inspect the
                  latest saved task before making another change.
                </p>
              )}
              <div className="cw-actions">
                <button
                  disabled={busy || baseline.current !== v.revision}
                  onClick={() => {
                    if (
                      !c ||
                      confirm("Replace this task and clear its check history?")
                    )
                      call("save");
                  }}
                >
                  Save check
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    edit(null);
                    baseline.current = v.revision;
                    fail("");
                  }}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {d && (
            <section>
              <h3>
                {target.title} · {labels[d.cadence]}
              </h3>
              <p>
                <a href={target.url}>{target.url}</a> against{" "}
                <a href={target.repository + "/commit/" + d.pin}>
                  {d.pin.slice(0, 12)}
                </a>
                . Composer reads up to 8 KB once per check. Your computer can
                stay offline.
              </p>
              <p>
                {d.notify ? "Decisions and Workflows" : "Workflows only"}. No
                email or Discord messages.{" "}
                {agent
                  ? agent.name +
                    " · " +
                    agent.environment +
                    " · " +
                    (d.policy === "report"
                      ? "Report only"
                      : "Recommend a check") +
                    " until " +
                    date(Date.parse(agent.expires)) +
                    ". Your agent must collect the latest brief within 24 hours. Its own usage charges may apply."
                  : "You review the results."}{" "}
                No edits or releases.
              </p>
              {expiring && (
                <p role="alert">
                  This connection expires before the next check. Choose an
                  earlier time or review the evidence yourself.
                </p>
              )}
              {d.cadence !== "manual" && (
                <p>
                  {d.cadence === "release"
                    ? "Up to 96 reads per day. Only a changed result prompts a new scheduled agent review."
                    : "One read per interval."}{" "}
                  No automatic retries. Pause to stop future reads. Fixed UTC
                  intervals can shift by an hour locally. Missed runs combine
                  into one.{" "}
                  {v.due && !draft
                    ? "Next check " + date(v.due)
                    : "If enabled now, first check around " +
                      date(now + times[d.cadence] * 60000)}
                  .
                </p>
              )}
            </section>
          )}
          {c && !draft && (
            <>
              {v.blocked ? (
                <p role="alert">
                  The app, permissions or connection changed. Review the current
                  release and save a new check.
                </p>
              ) : (
                <>
                  <p role="status">
                    {held
                      ? "Checking. Refresh for the result."
                      : v.lease
                        ? "Interrupted check. Verify the previous outcome before running again."
                        : v.paused
                          ? v.interrupted
                            ? "Stopped after an interruption or authority change. Review the last result before resuming."
                            : "Paused. Existing agent work can still finish."
                          : v.due && now - v.due > 120000
                            ? "Check overdue. Refresh before starting another."
                            : v.due
                              ? "Automatic checks on."
                              : "Automatic checks off."}{" "}
                    {v.cooldown > now &&
                      "Check again in " +
                        Math.ceil((v.cooldown - now) / 1000) +
                        " seconds."}
                  </p>
                  <div className="cw-actions">
                    {!v.paused && (
                      <button
                        disabled={busy || held || v.cooldown > now}
                        onClick={() => call("run")}
                      >
                        {agent ? "Check and prepare agent brief" : "Check now"}
                      </button>
                    )}
                    {(v.paused || (!v.due && c.cadence !== "manual")) && (
                      <button
                        disabled={busy || held || expiring}
                        onClick={() => call("enable")}
                      >
                        {v.paused
                          ? "Resume task"
                          : "Enable " + labels[c.cadence].toLowerCase()}
                      </button>
                    )}
                    {!v.paused && (
                      <button disabled={busy} onClick={() => call("pause")}>
                        Pause task
                      </button>
                    )}
                  </div>
                </>
              )}
              <div className="cw-actions">
                <button disabled={busy} onClick={() => call()}>
                  Refresh result
                </button>
                <button
                  disabled={busy}
                  onClick={() => (v.blocked ? start(c.app) : edit(c))}
                >
                  Edit task
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this task and its check history? Existing agent work, proposals and Decisions remain.",
                      )
                    )
                      call("remove");
                  }}
                >
                  Delete task
                </button>
              </div>
              {last && (
                <section>
                  <h3>
                    {last.state === "matched"
                      ? "Release matched"
                      : last.state === "different"
                        ? "Different release"
                        : "Could not verify release"}
                  </h3>
                  <p>
                    {date(last.at)} · {last.source} · {last.elapsed} ms · HTTP{" "}
                    {last.status ?? "unavailable"}.{" "}
                    {last.observed
                      ? "Reported " + last.observed + "."
                      : "No verified revision."}{" "}
                    {last.missed > 0 && last.missed + " missed intervals."}{" "}
                    {now - last.at > 86400000 &&
                      "Historical check. Run again for a fresh result."}{" "}
                    This cannot confirm a visitor’s full journey.
                  </p>
                  {v.decision &&
                    !v.blocked &&
                    (v.notified ? (
                      <p>
                        <a
                          href={
                            "/_emdash/admin/plugins/composer-decisions/review?id=" +
                            v.decision
                          }
                        >
                          Open request in Decisions
                        </a>
                        . Return here and refresh to confirm your answer.
                      </p>
                    ) : (
                      <button
                        disabled={busy || v.paused || held}
                        onClick={() => call("notify")}
                      >
                        Retry failed Decisions request
                      </button>
                    ))}
                  {v.reply?.action && (
                    <button
                      disabled={
                        busy ||
                        held ||
                        v.paused ||
                        (v.reply.action === "recheck" && v.cooldown > now)
                      }
                      onClick={() => call("reply")}
                    >
                      {v.reply.action === "pause"
                        ? "Confirm pause"
                        : "Confirm another check"}{" "}
                      · answer {v.reply.revision}
                    </button>
                  )}
                  {last.briefingError && (
                    <p>
                      Could not prepare the agent brief. Check your connection
                      before running again.
                    </p>
                  )}
                  {last.briefing && agent && !v.blocked && (
                    <>
                      {v.proposal ? (
                        <>
                          <h4>Agent finding · {v.proposal.state}</h4>
                          <p>{v.proposal.summary}</p>
                          <a href={proposals}>
                            Open proposals and find {v.proposal.id}
                          </a>
                        </>
                      ) : (
                        <p>
                          {v.paused
                            ? "Pickup paused."
                            : now - (last.briefingAt ?? last.at) >= 86400000
                              ? "Brief expired. Run again for fresh evidence."
                              : "Waiting for your agent to collect or return the brief."}
                        </p>
                      )}
                      <details>
                        <summary>Agent handoff</summary>
                        <p>
                          Ask your signed-in agent to call
                          composer-stacks__agent_scope with these arguments.
                          Return the cited finding through
                          composer-stacks__agent_submit against this exact
                          repository and commit. A proposal needs human review.
                        </p>
                        <pre>
                          {JSON.stringify(
                            {
                              workspace,
                              grant: agent.id,
                              agent: { id: agent.agent, name: agent.name },
                              maintenance: true,
                            },
                            null,
                            2,
                          )}
                        </pre>
                        <p>Brief {last.briefing}</p>
                      </details>
                    </>
                  )}
                  <details>
                    <summary>Recent checks ({v.history.length} of 12)</summary>
                    {v.history.map((h) => (
                      <p key={h.id}>
                        {date(h.at)} · {h.source} · {h.state} · {h.id}
                      </p>
                    ))}
                    <button
                      onClick={() =>
                        download(
                          "release-checks.json",
                          JSON.stringify(
                            { config: c, checks: v.history },
                            null,
                            2,
                          ),
                        )
                      }
                    >
                      Download checks
                    </button>
                  </details>
                </section>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
