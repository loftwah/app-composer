import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  draftFileLimit,
  readNineDraftFile,
  writeNineDraftFile,
} from "../lib/share-experience-draft.ts";
import {
  boardThemes,
  projectBoard,
  type BoardDesk,
  type PublicationBoard,
} from "../lib/top-nine-publication.ts";
import "./top-nine-page.css";

const endpoint = "/_emdash/api/plugins/composer-stacks/topNine";
type Action = "publish" | "unlist" | "delete";
function downloadBoard(board: PublicationBoard) {
  const text = writeNineDraftFile(board);
  if (!text) return;
  const file = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = file;
  link.download = "top-nine-public-edition.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(file), 30000);
}
function Preview({ board }: { board: PublicationBoard }) {
  return (
    <section aria-label="Reader preview" data-theme={board.skin}>
      <p>
        {boardThemes[board.skin]} ·{" "}
        {board.ranked ? "Ranked" : "In no particular order"}
      </p>
      <h3>{board.title}</h3>
      <ul>
        {board.items.map((item, index) => (
          <li key={index}>
            {board.ranked && <small>#{index + 1}</small>}
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
export function TopNinePage() {
  const [desk, setDesk] = useState<BoardDesk>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<PublicationBoard>();
  const [action, setAction] = useState<Action>();
  const [links, setLinks] = useState(false);
  const [confirmed, confirm] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef(0);
  const feedback = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error || message) feedback.current?.focus();
  }, [error, message]);
  const slot = desk?.slot;
  const board = draft && {
    ...draft,
    pages: links ? draft.pages : Array(9).fill(null),
  };
  function clearReview() {
    setDraft(undefined);
    setLinks(false);
    setAction(undefined);
    confirm(false);
    setError("");
    setMessage("");
  }
  async function load(id = "") {
    const current = ++request.current;
    clearReview();
    setBusy(true);
    setDesk(undefined);
    try {
      const response = await apiFetch(
        endpoint + "Read" + (id ? "?workspace=" + encodeURIComponent(id) : ""),
        { cache: "no-store" },
      );
      const result = await parseApiResponse<BoardDesk>(
        response,
        "Could not load your publications.",
      );
      if (
        result.workspace !== (id || null) ||
        !Array.isArray(result.workspaces)
      )
        throw Error();
      if (current === request.current) setDesk(result);
    } catch {
      if (current === request.current)
        setError(
          "Couldn’t read this workspace. Check your owner access and reload.",
        );
    } finally {
      if (current === request.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      request.current++;
    };
  }, []);
  async function choose(file: File) {
    const current = ++request.current;
    clearReview();
    setBusy(true);
    try {
      if (!file.size || file.size > draftFileLimit) throw Error();
      const input = readNineDraftFile(await file.text()).draft;
      if (!input) throw Error();
      const parsed = projectBoard(input);
      if (!parsed.success) throw Error();
      if (current === request.current) {
        setDraft(parsed.data);
        setAction("publish");
      }
    } catch {
      if (current === request.current)
        setError(
          "Choose a Top Nine JSON draft with a title and nine labels. Remove handles, web addresses and markup from the labels first. Your saved publication is unchanged.",
        );
    } finally {
      if (current === request.current) setBusy(false);
    }
  }
  async function apply() {
    if (
      !desk?.workspace ||
      !slot ||
      busy ||
      !action ||
      !confirmed ||
      (action === "publish" && !board)
    )
      return;
    const current = ++request.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await apiFetch(endpoint + "Write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          workspace: desk.workspace,
          review: desk.review,
          actor: desk.actor,
          expected: slot.revision,
          confirm: true,
          ...(action === "publish" ? { board } : {}),
        }),
      });
      const result = await parseApiResponse<BoardDesk>(
        response,
        "Check the workspace before trying again.",
      );
      if (
        result.workspace !== desk.workspace ||
        result.actor !== desk.actor ||
        result.slot?.revision !== slot.revision + 1
      )
        throw Error();
      if (current !== request.current) return;
      setDesk(result);
      clearReview();
      setMessage(
        action === "publish"
          ? "Published. Open the reader to check your board."
          : action === "unlist"
            ? "Unlisted. The public board and preview are unavailable."
            : "Deleted. The saved editions and public preview are unavailable.",
      );
    } catch {
      if (current === request.current) {
        setError(
          "Couldn’t confirm this change. Reload to check the latest revision or repeat the same action safely.",
        );
        confirm(false);
      }
    } finally {
      if (current === request.current) setBusy(false);
    }
  }
  const review = (action: Action, source?: PublicationBoard) => {
    clearReview();
    setAction(action);
    setDraft(source);
  };
  return (
    <section className="nine-publishing">
      <h1>Top Nine</h1>
      <p>
        Each workspace owner can publish one board here. Make your list in{" "}
        <a href="/top-nine" target="_blank" rel="noreferrer">
          Top Nine
        </a>{" "}
        and choose Drafts → Download draft file. The file opens on this device.
      </p>
      <div className="nine-actions">
        <label>
          Owner workspace
          <select
            disabled={busy || !desk}
            value={desk?.workspace ?? ""}
            onChange={(event) => void load(event.target.value)}
          >
            <option value="">Choose a workspace</option>
            {desk?.workspaces.map((w) => (
              <option value={w.id} key={w.id}>
                {w.name} · {w.id}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={busy}
          onClick={() => void load(desk?.workspace ?? "")}
        >
          Reload
        </button>
      </div>
      {desk && !desk.workspaces.length && (
        <p>
          No eligible owner workspace. You can still export images in the
          editor.
        </p>
      )}
      <p ref={feedback} tabIndex={-1} role={error ? "alert" : "status"}>
        {busy ? "Checking your board…" : error || message}
      </p>
      {slot && (
        <>
          {slot.unreadable && (
            <p role="alert">
              A saved edition couldn’t be opened. You can still withdraw or
              delete this board.
            </p>
          )}
          <h2>{slot.board?.title ?? "No current board"}</h2>
          <p>
            Revision {slot.revision} · {slot.state}
            {slot.changed && " · " + new Date(slot.changed).toLocaleString()}
          </p>
          {slot.publicPath && (
            <p>
              <a href={slot.publicPath} target="_blank" rel="noreferrer">
                Open reader
              </a>{" "}
              ·{" "}
              <a
                href={slot.publicPath + ".png"}
                target="_blank"
                rel="noreferrer"
              >
                Preview image
              </a>
              <br />
              <code>{location.origin + slot.publicPath}</code>
            </p>
          )}
          <div className="nine-actions">
            {slot.board && (
              <>
                <button onClick={() => downloadBoard(slot.board!)}>
                  Download current edition
                </button>
                <button
                  disabled={busy}
                  onClick={() => review("publish", slot.board!)}
                >
                  Review current edition
                </button>
              </>
            )}
            {slot.previous && (
              <>
                <button onClick={() => downloadBoard(slot.previous!)}>
                  Download previous edition
                </button>
                <button
                  disabled={busy}
                  onClick={() => review("publish", slot.previous!)}
                >
                  Review previous edition
                </button>
              </>
            )}
            {slot.state === "published" && (
              <button disabled={busy} onClick={() => review("unlist")}>
                Unlist…
              </button>
            )}
            {(slot.state === "published" || slot.state === "unlisted") && (
              <button disabled={busy} onClick={() => review("delete")}>
                Delete…
              </button>
            )}
          </div>
          <label>
            Review a new draft
            <input
              type="file"
              disabled={busy}
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void choose(file);
              }}
            />
          </label>
          {action && (
            <fieldset disabled={busy}>
              <legend>
                {action === "publish"
                  ? "Review the public board"
                  : action === "unlist"
                    ? "Withdraw public access"
                    : "Delete both saved editions"}
              </legend>
              {draft && board && (
                <>
                  <p>
                    Check all nine labels for private details. Photos, covers,
                    bylines, subtitles, dates and profiles stay out of this
                    publication.
                  </p>
                  {draft.pages.some(Boolean) && (
                    <label>
                      <input
                        type="checkbox"
                        checked={links}
                        onChange={(event) => {
                          setLinks(event.target.checked);
                          confirm(false);
                        }}
                      />{" "}
                      Include these public destinations
                    </label>
                  )}
                  {draft.pages.map(
                    (url, i) =>
                      url && (
                        <p key={i}>
                          {draft.items[i]} · {url}
                        </p>
                      ),
                  )}
                  <Preview board={board} />
                  <p>
                    Anyone with the link can read and forward it. Make mine
                    starts an empty board with this style and ranking.
                    Publishing gives you a new address and withdraws any
                    previous address. Only the last two editions are kept.
                  </p>
                </>
              )}
              {action === "unlist" && (
                <p>
                  The board and image stop opening. You can review your saved
                  edition and publish it again at a new address.
                </p>
              )}
              {action === "delete" && (
                <p>
                  Both saved editions and the reader image will be removed.
                  Download a copy first if you need it. This cannot be undone.
                </p>
              )}
              <p>
                Other sites may retain cached images. Copies people already
                downloaded stay with them.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => confirm(event.target.checked)}
                />{" "}
                {action === "publish"
                  ? "I reviewed this board and have permission to publish it."
                  : action === "delete"
                    ? "Remove my saved editions and public access."
                    : "Withdraw this address and its image."}
              </label>
              <div className="nine-actions">
                <button disabled={!confirmed} onClick={() => void apply()}>
                  {action === "publish"
                    ? "Publish board"
                    : action === "delete"
                      ? "Delete editions"
                      : "Unlist board"}
                </button>
                <button onClick={clearReview}>Cancel</button>
              </div>
            </fieldset>
          )}
        </>
      )}
    </section>
  );
}
