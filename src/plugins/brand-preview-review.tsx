import { useState, useEffect, useRef } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  brandPreviewScreens,
  brandPreviewPath,
  brandPreviewSizes,
  type BrandPreviewScreen,
  type BrandSnapshot,
} from "../lib/admin-brand-contract";
import {
  regions,
  references,
  reviewHistory,
  reviewSave,
  reviewNote,
  prepareBrief,
  type ReviewData,
  type ReviewRecord,
  type ReviewNote,
} from "../lib/brand-preview-review";
import {
  readExactBrandPreview,
  savedRequestKey,
} from "./brand-preview-agent-handoff";
import { pickInPreview } from "./brand-preview-picker";

async function request(data?: unknown) {
  const response = await apiFetch(
    "/_emdash/api/plugins/composer-stacks/brand" +
      (data ? "Write" : "Read?action=preview-history"),
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const value = await parseApiResponse<unknown>(
    response,
    "Review unavailable. Check saved requests before retrying.",
  );
  const result = reviewHistory.safeParse(value);
  if (!result.success)
    throw Error(
      value && typeof value === "object" && "message" in value
        ? String(value.message)
        : "Could not confirm your notes. Reopen saved requests.",
    );
  return result.data;
}
const blank = (screen: BrandPreviewScreen): ReviewNote => ({
  screen,
  viewport: "Desktop",
  region: "Centre",
  theme: "unspecified",
  note: "",
  reference: "none",
});
function Target({
  note,
  version,
  returned,
}: {
  note: ReviewNote;
  version: number;
  returned?: number | null;
}) {
  const size = brandPreviewSizes[note.viewport];
  const link = (v: number, label: string) => (
    <a
      target="_blank"
      rel="noreferrer"
      href={brandPreviewPath(note.screen, v)}
      onClick={(e) => {
        const child = window.open(
          e.currentTarget.href,
          "_blank",
          `popup=yes,width=${size.width},height=${size.height}`,
        );
        if (child) {
          child.opener = null;
          e.preventDefault();
        }
      }}
    >
      {label} v{v}
    </a>
  );
  return (
    <div className="bs-review-target">
      <strong>
        {brandPreviewScreens[note.screen]} · {note.viewport} · {note.region}
      </strong>
      <div>
        {size.width} × {size.height} ·{" "}
        {note.theme === "unspecified" ? "Theme unspecified" : note.theme}
        {note.point
          ? ` · ${note.point.element} · scroll ${note.point.scrollX}, ${note.point.scrollY} · box ${[note.point.left, note.point.top, note.point.right, note.point.bottom].map((n) => n / 100 + "%").join(", ")}`
          : " · Manual region"}
      </div>
      <p>{note.note}</p>
      {note.reference !== "none" && (
        <a
          href={references[note.reference].path}
          target="_blank"
          rel="noreferrer"
        >
          {references[note.reference].name}
        </a>
      )}
      <div>
        {link(version, "Original")} {returned && link(returned, "Returned")}
      </div>
    </div>
  );
}
export function PreviewReview({
  snapshot,
  screen,
  build,
  disabled,
  markDirty,
  lock,
}: {
  snapshot: BrandSnapshot;
  screen: BrandPreviewScreen;
  build: string;
  disabled: boolean;
  markDirty: (value: boolean) => void;
  lock: (value: boolean) => void;
}) {
  const [opened, open] = useState(false),
    [loading, setLoading] = useState(false),
    [message, say] = useState(""),
    [manual, setManual] = useState("");
  const [actor, setActor] = useState(""),
    [records, setRecords] = useState<ReviewRecord[]>([]);
  const [draft, edit] = useState<ReviewNote>(() => blank(screen)),
    [notes, setNotes] = useState<ReviewNote[]>([]),
    [index, changeIndex] = useState(-1);
  const [agent, nameAgent] = useState(""),
    [previous, follow] = useState<string>(),
    [judgement, judge] = useState<ReviewData["judgement"]>("Request changes");
  const [picking, pick] = useState(false),
    end = useRef<(() => void) | undefined>(undefined),
    text = useRef<HTMLTextAreaElement>(null),
    start = useRef<HTMLButtonElement>(null),
    busy = useRef(false),
    retry = useRef<{ key: string; id: string } | undefined>(undefined);
  const epoch = useRef(0);
  const dirty = !!(
    draft.note ||
    draft.point ||
    draft.reference !== "none" ||
    notes.length ||
    index >= 0 ||
    previous ||
    agent
  );
  useEffect(() => {
    markDirty(dirty);
  }, [dirty, markDirty]);
  useEffect(() => {
    lock(picking || loading);
  }, [picking, loading, lock]);
  useEffect(
    () => () => {
      end.current?.();
      epoch.current++;
    },
    [
      build,
      snapshot.revision,
      snapshot.target.account,
      snapshot.target.environment,
    ],
  );
  useEffect(() => {
    if (!dirty) edit(blank(screen));
  }, [screen]);
  function reset() {
    edit(blank(screen));
    setNotes([]);
    changeIndex(-1);
    nameAgent("");
    follow(undefined);
    judge("Request changes");
    retry.current = undefined;
    start.current?.focus();
  }
  async function run(job: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setManual("");
    say("");
    try {
      await job();
    } catch (e) {
      setRecords([]);
      setManual("");
      say(
        e instanceof Error
          ? e.message
          : "Could not confirm the result. Reload saved requests before retrying.",
      );
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }
  function receive(value: Awaited<ReturnType<typeof request>>) {
    if (actor && actor !== value.actor) {
      setRecords([]);
      throw Error("The reviewer changed. Reload Brand Studio.");
    }
    setRecords(value.reviews);
    setActor(value.actor);
  }
  useEffect(() => {
    const here = ++epoch.current;
    setRecords([]);
    if (opened)
      void run(async () => {
        const next = await request();
        if (epoch.current === here) receive(next);
      });
    setManual("");
  }, [opened, snapshot.revision, build]);
  function refresh() {
    const when = epoch.current;
    void run(async () => {
      const updated = await request();
      if (epoch.current === when) receive(updated);
    });
  }
  function change(patch: Partial<ReviewNote>) {
    edit({ ...draft, ...patch });
    say("");
  }
  function focus() {
    requestAnimationFrame(() => text.current?.focus());
  }
  function add() {
    const result = reviewNote.safeParse(draft);
    if (!result.success) {
      say(
        "Write a note without links, email addresses, credentials or private details.",
      );
      focus();
      return;
    }
    setNotes(
      index < 0
        ? [...notes, result.data]
        : notes.map((n, i) => (i === index ? result.data : n)),
    );
    changeIndex(-1);
    edit({ ...blank(draft.screen), viewport: draft.viewport });
    say("Added to this request. Save when all notes are ready.");
    start.current?.focus();
  }
  function save() {
    void run(async () => {
      const value = {
        revision: snapshot.revision,
        build,
        target: snapshot.target,
        origin: location.origin,
        agent,
        notes,
        judgement,
        previous,
      };
      const key = JSON.stringify(value);
      if (retry.current?.key !== key)
        retry.current = { key, id: crypto.randomUUID() };
      const id = retry.current.id;
      const checked = reviewSave.safeParse({
        action: "preview-review",
        actor,
        review: { ...value, id },
      });
      if (!checked.success)
        throw Error(
          "Name the agent and add a note without links, credentials or private details.",
        );
      if (new TextEncoder().encode(JSON.stringify(checked.data)).length > 8000)
        throw Error(
          "This request exceeds 8 KB. Shorten the notes or split them into two requests.",
        );
      const when = epoch.current;
      const response = await request(checked.data);
      if (when !== epoch.current) return;
      receive(response);
      if (!response.reviews.some((r) => r.id === id))
        throw Error("Save uncertain. Check your history before retrying.");
      reset();
      say(
        "Saved privately. Open the request below to copy it. Nothing was sent.",
      );
    });
  }
  function copy(record: ReviewRecord) {
    void run(async () => {
      const when = epoch.current;
      const updated = await request();
      if (when !== epoch.current) return;
      receive(updated);
      const exact = updated.reviews.find((r) => r.id === record.id);
      if (
        !exact ||
        exact.returned ||
        exact.revision !== snapshot.revision ||
        exact.build !== build
      )
        throw Error("This request has changed. Check its history.");
      await readExactBrandPreview(snapshot, exact.notes[0].screen, build);
      if (when !== epoch.current) return;
      const brief = prepareBrief(exact);
      try {
        localStorage.setItem(savedRequestKey, JSON.stringify(brief.base));
      } catch {
        throw Error(
          "Browser storage is unavailable. Enable it to match the returned file.",
        );
      }
      try {
        await navigator.clipboard.writeText(brief.text);
        say(
          "Copied. Paste into your chosen agent. No delivery or response has been confirmed.",
        );
      } catch {
        if (when !== epoch.current) return;
        setManual(brief.text);
        say(
          "Clipboard unavailable. Select the request below and copy it manually.",
        );
      }
    });
  }
  return (
    <details
      className="bs-handoff bs-batch"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          end.current?.();
          pick(false);
          setRecords([]);
          setManual("");
          epoch.current++;
        }
        open(e.currentTarget.open);
      }}
    >
      <summary>Point to a change{dirty ? " · Unsaved notes" : ""}</summary>
      <p>
        Version {snapshot.revision} · {snapshot.target.app} ·{" "}
        {snapshot.target.environment}. Pick a visible element in a new preview
        window or choose a region of the screen. Choose a region for frames,
        canvas, shadow content or a window that opens at a different size.
      </p>
      <p className="bs-hint">
        Picking records the element type, position, scroll and theme. No page
        text, screenshot or private upload. Keep personal details and secrets
        out of your words.
      </p>
      {disabled && !loading && (
        <p>Finish editing the appearance before reviewing a saved version.</p>
      )}
      {picking && (
        <button
          type="button"
          onClick={() => {
            end.current?.();
            pick(false);
            start.current?.focus();
            say("Selection cancelled.");
          }}
        >
          Stop picking
        </button>
      )}
      <fieldset disabled={loading || disabled || picking}>
        <div className="bs-batch-fields">
          <label>
            Note screen
            <select
              value={draft.screen}
              onChange={(e) =>
                change({
                  screen: e.target.value as BrandPreviewScreen,
                  point: undefined,
                  region: "Centre",
                })
              }
            >
              {Object.entries(brandPreviewScreens).map(([key, v]) => (
                <option value={key} key={key}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Note viewport
            <select
              value={draft.viewport}
              onChange={(e) =>
                change({
                  viewport: e.target.value as ReviewNote["viewport"],
                  point: undefined,
                  region: "Centre",
                })
              }
            >
              {Object.entries(brandPreviewSizes).map(([key, v]) => (
                <option key={key} value={key}>
                  {key} · {v.width} × {v.height}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          ref={start}
          onClick={() => {
            pick(true);
            say(
              "Wait for the selection banner. Choose one element or press Escape.",
            );
            end.current = pickInPreview(
              draft,
              snapshot.revision,
              build,
              (note, msg) => {
                pick(false);
                say(msg);
                if (note) {
                  edit(note);
                  focus();
                } else requestAnimationFrame(() => start.current?.focus());
              },
            );
          }}
        >
          Pick in saved preview
        </button>
        <div role="group" aria-label="Screen region" className="bs-batch-grid">
          {regions.map((region) => (
            <button
              key={region}
              type="button"
              aria-pressed={region === draft.region}
              onClick={() => {
                change({ region, point: undefined });
                focus();
              }}
            >
              {region}
            </button>
          ))}
        </div>
        <div>
          {draft.point ? "Picked " + draft.point.element : "Manual region"} ·{" "}
          {draft.region}
        </div>
        <div className="bs-batch-fields">
          <label>
            Preview theme
            <select
              value={draft.theme}
              onChange={(e) =>
                change({
                  theme: e.target.value as ReviewNote["theme"],
                  point: undefined,
                })
              }
            >
              <option value="unspecified">Unspecified</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label>
            Public reference
            <select
              value={draft.reference}
              onChange={(e) =>
                change({ reference: e.target.value as ReviewNote["reference"] })
              }
            >
              <option value="none">None</option>
              <option value="mark">Composer icon</option>
              <option value="favicon">Composer favicon</option>
            </select>
          </label>
        </div>
        {draft.reference !== "none" && (
          <img
            width={48}
            height={48}
            src={references[draft.reference].path}
            alt={references[draft.reference].name}
          />
        )}
        <label>
          Change note
          <textarea
            ref={text}
            rows={3}
            maxLength={600}
            value={draft.note}
            onChange={(e) => change({ note: e.target.value })}
          />
        </label>
        <button
          type="button"
          onClick={add}
          disabled={notes.length === 8 && index < 0}
        >
          {index < 0 ? "Add note" : "Update note"}
        </button>
        {(index >= 0 || draft.note || draft.point) && (
          <button
            type="button"
            onClick={() => {
              changeIndex(-1);
              edit(blank(screen));
              start.current?.focus();
            }}
          >
            Cancel note
          </button>
        )}
        {notes.map((n, i) => (
          <div className="bs-note" key={i}>
            <Target note={n} version={snapshot.revision} />
            <button
              type="button"
              disabled={!!draft.note || index >= 0}
              onClick={() => {
                edit(n);
                changeIndex(i);
                focus();
              }}
            >
              Edit note {i + 1}
            </button>
            <button
              type="button"
              disabled={index >= 0}
              onClick={() => setNotes(notes.filter((_, j) => i !== j))}
            >
              Remove note {i + 1}
            </button>
          </div>
        ))}
        {previous && (
          <p>
            Following request {previous}. Select the targets again on this
            version.
          </p>
        )}
        <label>
          Chosen agent
          <input
            maxLength={48}
            placeholder="Name the agent you’ll use"
            value={agent}
            onChange={(e) => nameAgent(e.target.value)}
          />
        </label>
        <label>
          Your judgement
          <select
            value={judgement}
            onChange={(e) => judge(e.target.value as typeof judgement)}
          >
            {["Request changes", "Reject suggestion", "Keep this result"].map(
              (j) => (
                <option key={j}>{j}</option>
              ),
            )}
          </select>
        </label>
        <button
          type="button"
          disabled={
            !actor ||
            !agent.trim() ||
            !notes.length ||
            !!draft.note ||
            !!draft.point ||
            index >= 0
          }
          onClick={save}
        >
          Save private request ({notes.length}/8)
        </button>
        {dirty && (
          <button
            type="button"
            onClick={() => {
              if (
                confirm(
                  "Discard the unsaved notes? Saved history stays intact.",
                )
              ) {
                reset();
                say("Request cancelled.");
              }
            }}
          >
            Discard request
          </button>
        )}
      </fieldset>
      <p role="status">{message}</p>
      <h3>My saved requests</h3>
      <p className="bs-hint">
        Latest 25 in this account. Copying shares no access. Paste into the
        named agent yourself and bring the proposal back under “Paste an agent
        return”. Review a draft before publishing.
      </p>
      <button type="button" disabled={loading || picking} onClick={refresh}>
        Refresh saved requests
      </button>
      {manual && (
        <label>
          Manual request
          <textarea readOnly value={manual} rows={8} />
        </label>
      )}
      {records.map((r) => {
        const stale = r.build !== build || r.revision !== snapshot.revision;
        return (
          <details key={r.id} className="bs-note">
            <summary>
              {r.agent} · v{r.revision} · {r.notes.length}{" "}
              {r.notes.length === 1 ? "note" : "notes"} ·{" "}
              {r.returned
                ? "Returned draft v" + r.returned
                : stale
                  ? "Earlier preview"
                  : "Saved privately"}
            </summary>
            <p>
              {r.judgement} · {r.created} UTC · reviewer {actor}
            </p>
            <p>
              Task {r.id} · {r.target.account} · {r.target.environment} · build{" "}
              {r.build}
            </p>
            {r.previous && <p>Follow-up to {r.previous}</p>}
            {stale && (
              <p>
                Earlier preview. Current page content can differ. Select the
                targets again for any new request.
              </p>
            )}
            {r.notes.map((note, i) => (
              <Target
                key={i}
                note={note}
                version={r.revision}
                returned={r.returned}
              />
            ))}
            {!stale && !r.returned && r.judgement === "Request changes" && (
              <button
                type="button"
                disabled={loading || disabled || picking}
                onClick={() => copy(r)}
              >
                Copy batch for {r.agent}
              </button>
            )}
            <button
              type="button"
              disabled={loading || disabled || dirty || picking}
              onClick={() => {
                follow(r.id);
                nameAgent(r.agent);
                start.current?.focus();
              }}
            >
              Start follow-up
            </button>
          </details>
        );
      })}
    </details>
  );
}
