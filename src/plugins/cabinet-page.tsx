import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { useNavigationGuard } from "./stacks/use-navigation-guard";
import type { Placement, CabinetRecord, Work } from "../lib/display-cabinet";
import "./cabinet.css";
type Snapshot = {
  actor: string;
  name: string;
  path: string;
  revision: number;
  rows: CabinetRecord[];
  works: Work[];
  delayed: boolean;
};
const labels = {
  draft: "Draft saved. Review it before publishing.",
  publish: "Published. Open the room to check it.",
  hide: "Hidden. The source is unchanged.",
  discard: "Draft discarded.",
};
function initial(s: Snapshot, id: string): Placement | null {
  const row = s.rows.find((r) => r.source === id);
  const work = s.works.find((w) => w.source === id);
  if (!work) return null;
  return (
    [row?.draft, row?.live].find((p) => p?.version === work.version) ?? {
      source: id,
      version: work.version,
      caption: "",
      featured: false,
      position: Math.min(99, s.rows.length + 1),
      action: work.kind === "film" ? "film" : "art",
    }
  );
}
export function CabinetPage() {
  const [state, show] = useState<Snapshot>(),
    [busy, setBusy] = useState(false),
    [status, say] = useState("");
  const [selected, select] = useState(""),
    [edit, set] = useState<Placement | null>(null);
  const [blocked, block] = useState(false);
  const dirty =
    !!state &&
    JSON.stringify(edit) !== JSON.stringify(initial(state, selected));
  useNavigationGuard({
    pending: busy,
    changed: dirty,
    onPending: () => say("Wait for this save to finish."),
  });
  const row = state?.rows.find((r) => r.source === selected);
  const work = state?.works.find((w) => w.source === selected);
  const allow = () =>
    !dirty || confirm("Discard unsaved changes to this caption and placement?");
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function run(operation?: keyof typeof labels) {
    if (busy || (!operation && !allow())) return;
    if (
      operation === "publish" &&
      !confirm("Publish this saved placement in the public room?")
    )
      return;
    if (
      operation === "hide" &&
      !confirm("Hide this placement? The original stays public.")
    )
      return;
    if (operation === "discard" && !confirm("Discard the saved draft?")) return;
    const request = ++generation.current;
    setBusy(true);
    try {
      const res = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/cabinet" +
          (operation ? "Write" : "Read"),
        operation
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                operation,
                actor: state?.actor,
                revision: state?.revision,
                source: selected,
                placement:
                  operation === "draft" || operation === "publish"
                    ? edit
                    : undefined,
              }),
            }
          : { cache: "no-store" },
      );
      const next = await parseApiResponse<Snapshot>(
        res,
        "Check your access and retry.",
      );
      if (request !== generation.current) return;
      const id =
        selected ||
        new URLSearchParams(location.search).get("source") ||
        next.rows[0]?.source ||
        next.works[0]?.source ||
        "";
      show(next);
      select(id);
      set(initial(next, id));
      block(false);
      say(operation ? labels[operation] : "");
    } catch {
      if (request !== generation.current) return;
      block(true);
      say(
        "Cannot confirm the saved collection. Copy any unsaved caption, then reload and check your administrator access.",
      );
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const choices = state
    ? [
        ...new Set([
          ...state.rows.map((r) => r.source),
          ...state.works.map((w) => w.source),
        ]),
      ]
    : [];
  return (
    <main className="cabinet-edit">
      <h1>{state?.name ?? "Display cabinet"}</h1>
      <p role="status">{busy ? "Checking the collection…" : status}</p>
      <button disabled={busy} onClick={() => void run()}>
        Reload collection
      </button>
      {blocked && edit && (
        <label>
          Unsaved caption
          <textarea value={edit.caption} readOnly />
        </label>
      )}
      {state && !blocked && (
        <>
          <a href={state.path} target="_blank" rel="noreferrer">
            Open public room
          </a>
          <p>
            Choose public work. Save a draft to review it privately. Featured
            work comes first, then lower position numbers. Ties follow the
            source ID.
          </p>
          {state.delayed && (
            <p>
              Studio is unavailable. Its films stay out of the room until the
              next successful check.
            </p>
          )}
          <fieldset disabled={busy}>
            <label>
              Exhibit or available source
              <select
                value={selected}
                onChange={(e) => {
                  if (!allow()) return;
                  const id = e.target.value;
                  select(id);
                  set(initial(state, id));
                  say("");
                }}
              >
                {!choices.includes(selected) && (
                  <option value={selected}>Unavailable</option>
                )}
                {choices.map((id) => {
                  const r = state.rows.find((r) => r.source === id);
                  const w = state.works.find((w) => w.source === id);
                  return (
                    <option key={id} value={id}>
                      {r?.live ? "#" + r.live.position + " · " : ""}
                      {w?.title ?? id}
                      {r?.draft ? " · Draft" : !r ? " · New" : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            {(!work ||
              [row?.draft, row?.live].some(
                (p) => p && p.version !== work?.version,
              )) && (
              <p role="alert">
                A saved source is unavailable or has changed. Stale placements
                stay out of the room. Check the source before creating a new
                draft.
              </p>
            )}
            {work && edit && (
              <>
                <div className="cabinet-preview">
                  {work.kind === "art" ? (
                    <img src={work.image} alt={work.alt} />
                  ) : (
                    <a href={work.href} target="_blank" rel="noreferrer">
                      Preview the published film in Media Studio
                    </a>
                  )}
                  <div>
                    <h2>{work.title}</h2>
                    <p>{edit.caption}</p>
                    <a
                      href={
                        edit.action === "project" ? work.project! : work.href
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      {edit.action === "film"
                        ? "Watch film"
                        : edit.action === "art"
                          ? "View artwork"
                          : "Open project"}
                    </a>
                  </div>
                </div>
                <label>
                  Why it belongs here
                  <textarea
                    value={edit.caption}
                    maxLength={260}
                    rows={3}
                    onChange={(e) => set({ ...edit, caption: e.target.value })}
                  />
                </label>
                <label>
                  Position (1–99)
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={edit.position || ""}
                    onChange={(e) =>
                      set({ ...edit, position: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={edit.featured}
                    onChange={(e) =>
                      set({ ...edit, featured: e.target.checked })
                    }
                  />{" "}
                  Featured
                </label>
                {work.project && (
                  <label>
                    Destination
                    <select
                      value={edit.action}
                      onChange={(e) =>
                        set({
                          ...edit,
                          action: e.target.value as Placement["action"],
                        })
                      }
                    >
                      <option value="art">View artwork</option>
                      <option value="project">Open project</option>
                    </select>
                  </label>
                )}
                <button
                  disabled={
                    edit.caption.trim().length < 8 ||
                    !Number.isInteger(edit.position) ||
                    edit.position < 1 ||
                    edit.position > 99
                  }
                  onClick={() => void run("draft")}
                >
                  Save private draft
                </button>
                {row?.draft && row.draft.version === work.version && (
                  <button disabled={dirty} onClick={() => void run("publish")}>
                    Publish saved placement
                  </button>
                )}
              </>
            )}
            {row?.live && (
              <button disabled={dirty} onClick={() => void run("hide")}>
                Hide from room
              </button>
            )}
            {row?.draft && (
              <button disabled={dirty} onClick={() => void run("discard")}>
                Discard draft
              </button>
            )}
          </fieldset>
        </>
      )}
    </main>
  );
}
