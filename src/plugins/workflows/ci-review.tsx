import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type { WatchView } from "../../lib/watch-ci-workflow";
import type { watchChoice } from "../../lib/watch-ci-decision";
import type { AgentGrantView } from "../../lib/agent-proposal-contract";
import { grantsCall } from "../proposals/api";
import { ciBrief, matchingGrants } from "./ci-brief";

type Review = Awaited<ReturnType<typeof watchChoice>>;
export function CIReview({ watch, now }: { watch: WatchView; now: number }) {
  const [review, show] = useState<Review | null>(null),
    [grants, list] = useState<AgentGrantView[] | null>(null);
  const [busy, working] = useState(false),
    [error, fail] = useState("");
  const [prepared, ready] = useState<{ text: string; expires: number } | null>(
    null,
  );
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function contact(
    action: "choice" | "connections",
    grant?: AgentGrantView,
    confirm?: string,
  ) {
    if (busy) return;
    const request = ++generation.current;
    working(true);
    fail("");
    ready(null);
    try {
      if (action === "choice") {
        const res = await apiFetch(
          "/_emdash/api/plugins/composer-decisions/watch-ci",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspace: watch.workspace,
              actor: watch.actor,
              membership: watch.membership,
              expected: watch.revision,
              confirm,
            }),
          },
        );
        const next = await parseApiResponse<Review>(
          res,
          "Refresh the saved watch.",
        );
        if (
          !/^ci-[a-f0-9]{56}$/.test(next?.decision?.id) ||
          (confirm && next.decision.id !== confirm) ||
          (next.href &&
            next.href !==
              "/_emdash/admin/plugins/composer-decisions/review?id=" +
                next.decision.id)
        )
          throw Error();
        if (request === generation.current) show(next);
      } else {
        const response = await apiFetch(
          "/_emdash/api/plugins/composer-stacks/workflowsRead?" +
            new URLSearchParams({
              workspace: watch.workspace,
              action: "watch-ci",
            }),
          { cache: "no-store" },
        );
        const current = await parseApiResponse<WatchView>(
          response,
          "Refresh the watch.",
        );
        if (
          !current?.brief ||
          current.membership !== watch.membership ||
          current.revision !== watch.revision
        )
          throw Error();
        if (request !== generation.current) return;
        const snapshot = await grantsCall(watch.workspace);
        if (request !== generation.current) return;
        list(matchingGrants(current, snapshot));
        if (grant)
          ready({
            text: ciBrief(current, snapshot, grant),
            expires: Date.parse(grant.expiresAt),
          });
      }
    } catch {
      if (request !== generation.current) return;
      show(null);
      list(null);
      fail(
        "Could not confirm this watch and your current access. Refresh the watch and check again before retrying.",
      );
    } finally {
      if (request === generation.current) working(false);
    }
  }
  return (
    <>
      {watch.canOpenDecisions && (
        <details>
          <summary>Ask which investigation comes first</summary>
          <p>
            Preview a private decision for this job. No local proposal or agent
            notes will be included. A saved question stays in Decisions even
            after the watch is removed.
          </p>
          <button disabled={busy} onClick={() => void contact("choice")}>
            {review ? "Check saved decision" : "Preview decision"}
          </button>
          {review && (
            <section>
              <h3>{review.decision.question}</h3>
              <p>{review.decision.context}</p>
              {review.decision.options.map((o) => (
                <div key={o.id}>
                  <strong>{o.title}</strong>
                  <p>
                    {o.pitch} {o.outcome}
                  </p>
                  <p>
                    {o.pro} {o.con}
                  </p>
                </div>
              ))}
              {review.decision.sources.map((s) => (
                <a key={s.url} target="_blank" rel="noreferrer" href={s.url}>
                  {s.label}
                </a>
              ))}
              <p>
                Saving a question grants no permission to run or release
                anything.
              </p>
              {review.href ? (
                <>
                  <a href={review.href} target="_blank" rel="noreferrer">
                    Open saved decision
                  </a>
                  <p>
                    {review.response
                      ? "Response saved · revision " + review.response
                      : "Waiting for an answer"}
                  </p>
                </>
              ) : (
                <button
                  disabled={busy}
                  onClick={() =>
                    void contact("choice", undefined, review.decision.id)
                  }
                >
                  Save question in Decisions
                </button>
              )}
            </section>
          )}
        </details>
      )}
      <details>
        <summary>Use an existing Composer connection</summary>
        <p>
          Check for a proposal-only connection to this repository in the current
          workspace. Choose an agent and a local or preview environment to
          prepare a brief. No new access is requested.
        </p>
        <button disabled={busy} onClick={() => void contact("connections")}>
          Check matching connections
        </button>
        {grants?.length === 0 && (
          <p>
            No matching active connection with a recorded app repository. Use
            the read-only handoff above.
          </p>
        )}
        {grants?.map((g) => (
          <p key={g.id}>
            <button
              disabled={busy || Date.parse(g.expiresAt) <= now}
              onClick={() => void contact("connections", g)}
            >
              Prepare for {g.agent.name} · {g.app} · {g.environment.id} ·{" "}
              {g.rolePack}
            </button>
          </p>
        ))}
        {prepared && prepared.expires > now && (
          <>
            <label>
              Inspect the exact brief before copying
              <textarea
                rows={9}
                value={prepared.text}
                readOnly
                onFocus={(e) => e.target.select()}
              />
            </label>
            <p>
              Nothing has been sent. The agent must recheck its scope.{" "}
              <a
                href={
                  "/_emdash/admin/plugins/composer-stacks/proposals?workspace=" +
                  watch.workspace
                }
              >
                Review submitted proposals
              </a>
            </p>
          </>
        )}
      </details>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
