import { useState, useRef } from "react";
import type { AgentGrantView } from "../../lib/agent-proposal-contract";
import { grantsCall } from "./api";
import { proposalGoal } from "./goal";

export function BriefAgent({ grant }: { grant: AgentGrantView }) {
  const [goal, setGoal] = useState("");
  const [prompt, setPrompt] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const output = useRef<HTMLTextAreaElement>(null);
  async function prepare() {
    if (busy) return;
    setError("");
    setPrompt("");
    setNotice("");
    setBusy(true);
    try {
      const fresh = await grantsCall(grant.workspace);
      setPrompt(proposalGoal(fresh, grant, goal));
      setNotice("Check the brief before sharing it with your connected agent.");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not check this connection. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setNotice(
        "Copied. Paste the brief into your connected agent. Refresh proposals here to review its reply.",
      );
    } catch {
      output.current?.focus();
      output.current?.select();
      setNotice("Copy the selected brief manually. Nothing was sent.");
    }
  }
  return (
    <details className="ap-brief">
      <summary>Ask for a proposal</summary>
      <p>
        Describe one change for <strong>{grant.app}</strong> in{" "}
        {grant.environment.id}. Leave out credentials and private records.
        Preparing a brief sends nothing to your agent.
      </p>
      <label>
        What should change?
        <textarea
          rows={3}
          maxLength={400}
          value={goal}
          disabled={busy}
          onChange={(e) => {
            setGoal(e.target.value);
            setPrompt("");
            setNotice("");
            setError("");
          }}
        />
      </label>
      <button
        type="button"
        disabled={busy || goal.trim().length < 8}
        onClick={() => void prepare()}
      >
        {busy ? "Checking connection…" : "Prepare brief"}
      </button>
      {error && (
        <p role="alert" className="ap-error">
          {error}
        </p>
      )}
      {prompt && (
        <>
          <label>
            Proposal brief
            <textarea rows={7} ref={output} readOnly value={prompt} />
          </label>
          <button type="button" onClick={() => void copy()}>
            Copy brief
          </button>
        </>
      )}
      <p role="status">{notice}</p>
    </details>
  );
}
