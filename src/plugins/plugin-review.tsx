import { useState, useRef, useEffect } from "react";
import { apiFetch } from "emdash/plugin-utils";
import type { z } from "zod";
import { decision, options } from "../lib/plugin-review";
type Choice = keyof typeof options;

export function Review({
  target,
  history,
  reload,
}: {
  target: string;
  history: z.infer<typeof decision>[];
  reload: () => void;
}) {
  const [choice, select] = useState<Choice>("defer");
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const recent = history.filter((item) => item.target === target);
  const status = useRef<HTMLParagraphElement>(null);
  const pending = useRef(false);
  useEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    notify(
      recent[0]?.choice === choice
        ? "Saved. Review history updated."
        : "The latest choice changed. Check the review history.",
    );
    if (choice === "withdraw") select("defer");
    status.current?.focus();
  }, [history]);
  async function save() {
    if (busy) return;
    setBusy(true);
    notify("Saving review…");
    try {
      const res = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/pluginTrustWatch",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            action: "review",
            target,
            prior: recent[0]?.id ?? 0,
            choice,
          }),
        },
      );
      if (!res.ok) throw Error();
      notify("Saved. Checking the review history…");
      pending.current = true;
      reload();
    } catch {
      notify(
        "Couldn’t confirm this review. Reload the page to check the last saved choice before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pt-review">
      <h3>Release review</h3>
      <p>
        For Composer production only. This records advice. It cannot grant
        access or change a plugin.
      </p>
      {recent.length ? (
        <ol>
          {recent.map((r) => (
            <li key={r.id}>
              {options[r.choice]}{" "}
              <small>
                {r.actor} · {r.decided_at}
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <p>No saved recommendation for this observation.</p>
      )}
      <label className="pt-select">
        Recommendation
        <select
          value={choice}
          disabled={busy}
          onChange={(e) => select(e.target.value as Choice)}
        >
          <option value="defer">Defer</option>
          <option value="retain">Retain with controls</option>
          <option value="report">Report upstream</option>
          <option value="replace">Replace or fork</option>
          {recent[0] && recent[0].choice !== "withdraw" && (
            <option value="withdraw">Withdraw advice</option>
          )}
        </select>
      </label>
      <p>{options[choice]}</p>
      <button
        type="button"
        className="pt-primary"
        disabled={busy}
        onClick={save}
      >
        Save recommendation
      </button>
      <p tabIndex={-1} ref={status} role="status">
        {message}
      </p>
    </section>
  );
}
