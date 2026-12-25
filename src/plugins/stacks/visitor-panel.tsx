import { useRef, useState } from "react";
import { appView, stackArtwork } from "../../components/StackView";
import type {
  AgentGrantSnapshot,
  AgentGrantView,
  AgentProposalView,
} from "../../lib/agent-proposal-contract";
import { grantsCall, proposalCall } from "../proposals/api";
import { canBrief, proposalGoal } from "../proposals/goal";
import { call, type Stack, type StackInstance, type Workspace } from "./api";
import { startWith, visitAdvice, visitObjective } from "./visitor-plan.ts";

function VisitorReview({
  workspace,
  stack,
}: {
  workspace: Workspace;
  stack: Stack;
}) {
  const [agents, setAgents] = useState<AgentGrantSnapshot>();
  const [answers, setAnswers] = useState<AgentProposalView[]>([]);
  const [brief, setBrief] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const visible = stack.draft.instances.filter((item) => item.visible);
  const path =
    "/_emdash/admin/plugins/composer-stacks/proposals?workspace=" +
    workspace.id;

  async function inspect(selected?: {
    grant: AgentGrantView;
    instance: StackInstance;
  }) {
    setError("");
    setBusy(true);
    setBrief("");
    try {
      const [fresh, snapshot, inbox] = await Promise.all([
        call("open", { workspace: workspace.id, stack: stack.id }),
        grantsCall(workspace.id),
        proposalCall("list", workspace.id),
      ]);
      if (
        fresh.workspace.role !== "owner" ||
        snapshot.workspace.role !== "owner" ||
        inbox.workspace.role !== "owner" ||
        inbox.self !== snapshot.self ||
        fresh.stack?.id !== stack.id ||
        fresh.stack.revision !== stack.revision ||
        fresh.stack.status === "archived"
      )
        throw Error(
          "This page or your access changed. Refresh the workspace before continuing.",
        );
      setAgents(snapshot);
      setAnswers(inbox.proposals);
      if (selected)
        setBrief(
          proposalGoal(
            snapshot,
            selected.grant,
            visitObjective(fresh.stack, selected.instance),
          ),
        );
    } catch (cause) {
      setAgents(undefined);
      setAnswers([]);
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not check this page. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const choices = agents
    ? visible.flatMap((instance) =>
        agents.grants
          .filter(
            (grant) => grant.app === instance.app && canBrief(agents, grant),
          )
          .map((grant) => ({ grant, instance })),
      )
    : [];
  const reports = agents
    ? answers.flatMap((answer) =>
        visible.flatMap((instance) => {
          const advice = visitAdvice(answer, agents, stack, instance);
          return advice ? [{ answer, advice, instance }] : [];
        }),
      )
    : [];

  return (
    <details className="ca-visit-advice">
      <summary>Ask an agent or check its reply</summary>
      <p>
        Get a second opinion on which app should come first. The brief includes
        the connection scope, stack and app IDs, revision, position and number
        of visible apps. It leaves out your page text. Nothing is sent
        automatically.
      </p>
      <button type="button" disabled={busy} onClick={() => void inspect()}>
        {busy ? "Checking…" : "Check connections and replies"}
      </button>
      {error && <p role="alert">{error}</p>}
      {agents && (
        <div role="status">
          {reports.length ? (
            reports.map(({ answer, advice, instance }) => (
              <article key={answer.id}>
                <strong>
                  {instance.label} · {answer.proposer.name} · {answer.state}
                </strong>
                <p>{advice}</p>
                <p>
                  {answer.evidence.length}{" "}
                  {answer.evidence.length === 1 ? "source" : "sources"} ·
                  Revision {stack.revision} · No edits applied
                </p>
                <small>
                  Proposal {answer.id} · Version {answer.version} ·{" "}
                  {answer.digest}
                </small>
              </article>
            ))
          ) : (
            <p>
              No matching replies in the latest 20 proposals for this workspace.
            </p>
          )}
          <a href={path}>Review evidence and decisions in Agent proposals</a>
        </div>
      )}
      {agents && !choices.length && (
        <p>
          No active connection covers these apps for you. You can still pick the
          first app yourself.
        </p>
      )}
      {choices.map(({ grant, instance }) => (
        <button
          type="button"
          disabled={busy}
          key={grant.id + ":" + instance.id}
          onClick={() => void inspect({ grant, instance })}
        >
          Prepare brief for {instance.label} · {grant.agent.name} ·{" "}
          {grant.environment.id}
        </button>
      ))}
      {brief && (
        <label>
          Copy into your connected agent
          <textarea
            readOnly
            rows={6}
            value={brief}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </details>
  );
}

export function VisitorPlan({
  workspace,
  stack,
  instances,
  dirty,
  busy,
  setInstances,
  make,
}: {
  workspace: Workspace;
  stack: Stack;
  instances: StackInstance[];
  dirty: boolean;
  busy: boolean;
  setInstances: (items: StackInstance[]) => void;
  make: (app: string) => StackInstance;
}) {
  const summary = useRef<HTMLParagraphElement>(null);
  const visible = instances.filter((item) => item.visible);
  const live = stack.published?.instances.find((item) => item.visible);
  const address =
    "/_emdash/admin/plugins/composer-stacks/stacks?" +
    new URLSearchParams({ workspace: workspace.id, stack: stack.id });
  return (
    <section className="ca-visit" aria-label="Visitor order">
      {!instances.length ? (
        <>
          <h2>Make a page for an event</h2>
          <p>
            Give visitors a place to meet the host and leave a message. Try the
            pair in your draft or add individual apps below.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setInstances([
                { ...make("showcase"), label: "Meet the host" },
                { ...make("guestbook"), label: "Leave a message" },
              ])
            }
          >
            Add Linkarooie and Here / there
          </button>
          <p>Saving a draft creates no visitor book and publishes nothing.</p>
        </>
      ) : !visible.length ? (
        <p>No visible apps. Show an app below to include it on your page.</p>
      ) : (
        <>
          <h2>What should visitors see first?</h2>
          <p role="status" tabIndex={-1} ref={summary}>
            {dirty ? "Unsaved" : "Saved"} · {visible[0].label} first ·{" "}
            {visible.length} visible
          </p>
          {stack.status === "published" && live && (
            <p>Public page starts with {live.label}.</p>
          )}
          <ol>
            {visible.map((item, index) => (
              <li key={item.id}>
                <img
                  src={stackArtwork(item.app)}
                  alt=""
                  width={42}
                  height={42}
                />
                <span>
                  <strong>{item.label}</strong>
                  <small>{appView(item.app)?.name}</small>
                </span>
                {index > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Put ${item.label} first`}
                    onClick={() => {
                      setInstances(startWith(instances, item.id));
                      summary.current?.focus();
                    }}
                  >
                    Put first
                  </button>
                )}
              </li>
            ))}
          </ol>
          <nav aria-label="Check your page">
            <button
              type="button"
              onClick={() => {
                const heading = document.getElementById("stack-preview-title");
                heading?.focus();
                heading?.scrollIntoView({ block: "start" });
              }}
            >
              Preview this order
            </button>
            {!dirty && <a href={address}>Reopen saved stack</a>}
          </nav>
          {dirty ? (
            <p>Save the draft to come back to this order.</p>
          ) : (
            workspace.role === "owner" && (
              <VisitorReview
                key={stack.id + ":" + stack.revision}
                stack={stack}
                workspace={workspace}
              />
            )
          )}
        </>
      )}
    </section>
  );
}
