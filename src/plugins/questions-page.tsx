import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { mountOwner } from "../miniapps/questions/public/questions.mjs";
import "../miniapps/questions/public/style.css";
import { useNavigationGuard } from "./stacks/use-navigation-guard";
const endpoint = "/_emdash/api/plugins/composer-stacks/questions";
type Desk = {
  actor: string;
  workspaces: { name: string; id: string }[];
  workspace: string | null;
  key?: string;
  review?: string;
  room?: { visible: boolean; revision: number };
};
async function desk(workspace = "", body?: object) {
  const response = await apiFetch(
    endpoint +
      (body
        ? "Write"
        : "Read" +
          (workspace ? "?workspace=" + encodeURIComponent(workspace) : "")),
    {
      cache: "no-store",
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    },
  );
  const value = await parseApiResponse<Desk>(
    response,
    "Couldn’t confirm this room. Check your workspace and reload.",
  );
  if (value.workspace !== (workspace || null) || (workspace && !value.room))
    throw Error("Workspace changed.");
  return value;
}
export function QuestionsPage() {
  const [state, setState] = useState<Desk>();
  const [dirty, setDirty] = useState(false);
  const [pending, busy] = useState(false);
  const [error, setError] = useState("");
  const [key, setKey] = useState("");
  const [selected, select] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useNavigationGuard({
    changed: dirty,
    pending,
    onPending: () => setError("Wait for this change to finish."),
  });
  useEffect(() => {
    let cancelled = false;
    setError("");
    busy(true);
    setDirty(false);
    setState(undefined);
    setKey("");
    root.current?.replaceChildren();
    desk(selected)
      .then((data) => {
        if (cancelled) return;
        setState(data);
        if (!selected || !root.current) return;
        const update = (next: Desk) => {
          if (!cancelled) {
            setKey(next.room?.visible && next.key ? next.key : "");
            setDirty(false);
          }
          return next.room;
        };
        async function call(body?: object) {
          busy(true);
          try {
            const result = await desk(selected, body);
            if (result.actor !== data.actor || result.review !== data.review)
              throw Error("Ownership changed. Reload Questions.");
            return update(result);
          } finally {
            if (!cancelled) busy(false);
          }
        }
        mountOwner(root.current, update(data), {
          href: null, featureHref: null, leave: null,
          refresh: () => call(),
          save: (command: unknown, expected: number) =>
            call({
              workspace: selected,
              actor: data.actor,
              review: data.review,
              expected,
              command,
              confirm: true,
            }),
        });
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Couldn’t open this workspace. Check your ownership and reload.",
          );
      })
      .finally(() => {
        if (!cancelled) busy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);
  const share = "/questions?room=" + key;
  return (
    <section className="questions q-iris">
      <h1>Questions</h1>
      <p>
        Choose a workspace you own. Only you can manage your room. Questions
        stay private until you approve them and publish a reply.
      </p>
      {error && <p role="alert">{error}</p>}
      {pending && <p role="status">Checking the room…</p>}
      {state && (
        <label>
          Owner workspace
          <select
            disabled={pending}
            value={selected}
            onChange={(event) => {
              if (!dirty || confirm("Discard unsaved edits and switch rooms?"))
                select(event.target.value);
            }}
          >
            <option value="">Choose a workspace</option>
            {state.workspaces.map((w) => (
              <option value={w.id} key={w.id}>
                {w.name} · {w.id}
              </option>
            ))}
          </select>
        </label>
      )}
      {state && !state.workspaces.length && (
        <p>No eligible owner workspace. Open your creator workspace first.</p>
      )}
      {key && (
        <div className="q-panel">
          <strong>Public room links</strong>
          <p>
            Anyone with a link can read published answers. A saved copy can
            outlast a withdrawal.
          </p>
          <a href={share} target="_blank" rel="noreferrer">
            Open public room
          </a>{" "}
          ·{" "}
          <a
            href={"/demo/connected-apps?room=" + key + "#room-features"}
            target="_blank"
            rel="noreferrer"
          >
            See featured answers
          </a>
          {location.hostname === "composer.loftwah.com" && (
            <>
              {" "}
              ·{" "}
              <a
                href={
                  "https://app-composer-questions.loftwah.workers.dev/?room=" +
                  key
                }
                target="_blank"
                rel="noreferrer"
              >
                Open standalone room
              </a>
            </>
          )}
          <label>
            Share this room
            <input
              readOnly
              value={new URL(share, location.origin).href}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
      )}
      <div
        ref={root}
        onInputCapture={() => setDirty(true)}
        onChangeCapture={() => setDirty(true)}
      />
    </section>
  );
}
