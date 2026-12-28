import { useEffect, useRef, useState } from "react";
import { grantsCall } from "../proposals/api";
import { reviewPackets } from "../../lib/maintenance-review";
import type { MaintenanceCheck } from "./protocol";

export function Review({
  workspace,
  check,
  recheck,
}: {
  workspace: string;
  check: MaintenanceCheck;
  recheck: () => Promise<MaintenanceCheck | undefined>;
}) {
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const [list, setList] = useState<ReturnType<typeof reviewPackets>>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, select] = useState("");
  const current = list.find((g) => g.grant === selected);
  const prompt =
    "Review this Guestbook connection. Check composer-stacks__agent_scope against the expected app, environment and role. Stop if scope differs or the check is over five minutes old. Use composer-stacks__agent_brief with the brief below. Propose a verification step and the safest next action via composer-stacks__agent_submit. Stop for owner review. Do not change the app, credentials, data or access.\n";
  async function inspect(copy = false) {
    setBusy(true);
    setNotice("");
    try {
      const [grants, result] = await Promise.all([
        grantsCall(workspace),
        copy ? recheck() : Promise.resolve(check),
      ]);
      if (
        !live.current ||
        !result ||
        JSON.stringify({ ...result, checkedAt: null }) !==
          JSON.stringify({ ...check, checkedAt: null })
      )
        throw Error();
      const choices = reviewPackets(grants, workspace, check, Date.now());
      setList(choices);
      if (copy) {
        if (
          !current ||
          !choices.some(
            (g) =>
              g.packet === current.packet && g.revision === current.revision,
          )
        )
          throw Error();
        try {
          await navigator.clipboard.writeText(prompt + current.packet);
          setNotice("Copied. Nothing has been sent or changed.");
        } catch {
          setNotice(
            "Clipboard unavailable. Select and copy the reviewed text below.",
          );
        }
      } else if (!choices.length)
        setNotice(
          "No current connection matches this workspace, app, account and environment. You can still check the app yourself.",
        );
    } catch {
      setList([]);
      setNotice(
        "The check or connection could not be confirmed. Check the app again before sharing.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (/^(production|prod|live)$/i.test(check.expected.environment))
    return (
      <p>
        Agent proposals support local and preview work only. Review this
        production check yourself.
      </p>
    );
  return (
    <details className="ca-disclosure">
      <summary>Ask a connected agent to review</summary>
      <p>
        Use an existing proposal connection. Review the identifiers and check
        result before copying. No enquiry text, settings or credentials are
        included.
      </p>
      <button type="button" disabled={busy} onClick={() => void inspect()}>
        Find matching agents
      </button>
      {list.length > 0 && (
        <label>
          Agent
          <select
            aria-label="Agent"
            disabled={busy}
            value={selected}
            onChange={(e) => {
              select(e.target.value);
              setNotice("");
            }}
          >
            <option value="">Choose an agent</option>
            {list.map((g) => (
              <option key={g.grant} value={g.grant}>
                {g.agent} · {g.grant}
              </option>
            ))}
          </select>
        </label>
      )}
      {current && (
        <>
          <textarea
            aria-label="Review request"
            readOnly
            rows={10}
            value={prompt + current.packet}
          />
          <button
            disabled={busy}
            type="button"
            onClick={() => void inspect(true)}
          >
            Recheck and copy request
          </button>
        </>
      )}
      <p role="status">{busy ? "Checking access…" : notice}</p>
      <a
        href={
          "/_emdash/admin/plugins/composer-stacks/proposals?workspace=" +
          workspace
        }
      >
        Open Agent proposals
      </a>
    </details>
  );
}
