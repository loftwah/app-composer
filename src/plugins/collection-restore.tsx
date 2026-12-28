import { useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { collectionInventory } from "../lib/linkarooie-export";
const reviewSchema = z.object({
  version: z.literal(1),
  member: z.boolean(),
  mode: z.enum(["merge", "replace"]),
  ready: z.boolean(),
  token: z.string().regex(/^[a-f0-9]{64}$/),
  cards: z.number().int().min(0).max(64),
  publicCards: z.number().int().min(0).max(64),
  tags: z.number().int().min(0).max(12),
  milestones: z.number().int().min(0).max(8),
  held: z.array(z.string()).max(64),
  retained: z.array(z.string()).max(84),
  changes: z
    .array(
      z.object({
        kind: z.string(),
        label: z.string(),
        change: z.enum(["add", "change", "remove"]),
        before: z.string(),
        after: z.string(),
      }),
    )
    .max(200),
});
const count = (n: number, label: string) =>
  n + " " + label + (n === 1 ? "" : "s");
type Review = z.infer<typeof reviewSchema>;
export function CollectionRestore({
  member,
  busy,
  dirty,
  request,
}: {
  member: boolean;
  busy: boolean;
  dirty: boolean;
  request: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [review, setReview] = useState<Review>();
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [omit, setOmit] = useState(false);
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const session = useRef({ busy, dirty, request });
  const reviewedFile = useRef<unknown>(undefined);
  useLayoutEffect(() => {
    session.current = { busy, dirty, request };
  });
  useLayoutEffect(
    () => () => {
      generation.current++;
      reviewedFile.current = undefined;
    },
    [],
  );
  const reset = () => {
    generation.current++;
    reviewedFile.current = undefined;
    setNotice("");
    setReview(undefined);
  };
  const clear = () => {
    reset();
    if (input.current) input.current.value = "";
  };
  const run = async (save: boolean) => {
    const picked = input.current?.files?.[0];
    if (!picked || picked.size > 1000000) {
      setNotice("Choose a JSON collection within the size limit.");
      return;
    }
    if (
      save &&
      (!review?.ready ||
        dirty ||
        !confirm(
          member
            ? "Apply these changes to your private draft? Your public profile stays as it is."
            : "Apply these changes to the live profile now? Published items become public immediately.",
        ))
    )
      return;
    const approved = reviewedFile.current;
    reset();
    const ticket = generation.current;
    setReading(true);
    try {
      const file: unknown = save ? approved : JSON.parse(await picked.text());
      if (ticket !== generation.current) return;
      if (session.current.busy || session.current.dirty)
        throw Error("Finish other edits, then review this file again.");
      if (!collectionInventory(file))
        throw Error(
          "Choose a version 1 collection export. Basic settings use the separate settings form.",
        );
      const data = await session.current.request({
        action: save ? "apply" : "review",
        mode,
        file,
        omitUnavailable: omit,
        ...(save ? { expected: review!.token } : {}),
      });
      if (ticket !== generation.current) return;
      if (save) {
        if (
          !data ||
          typeof data !== "object" ||
          !("restored" in data) ||
          data.restored !== true
        )
          throw Error(
            "Save not confirmed. Reload the saved collection before another review.",
          );
        clear();
        setNotice(
          member
            ? "Restored in your private draft. Compare the preview before publishing."
            : "Saved to your live collection. Check the public page.",
        );
        return;
      }
      const parsed = reviewSchema.safeParse(data);
      if (
        !parsed.success ||
        parsed.data.member !== member ||
        parsed.data.mode !== mode
      )
        throw Error(
          "The review was incomplete. Check the selected profile and try again.",
        );
      reviewedFile.current = file;
      setReview(parsed.data);
    } catch (e) {
      if (ticket === generation.current)
        setNotice(
          e instanceof SyntaxError
            ? "Choose a valid JSON export."
            : e instanceof Error
              ? e.message
              : "Check the saved collection and review again.",
        );
    } finally {
      setReading(false);
    }
  };
  return (
    <details
      className="ca-resource-note"
      style={{ overflowWrap: "anywhere" }}
      onToggle={(e) => {
        if (!e.currentTarget.open) clear();
      }}
    >
      <summary>Restore a collection</summary>
      <p>
        Save a private backup first. Review sends this file to{" "}
        {member ? "your selected profile" : "the operator’s Linkarooie app"} to
        compare saved items and recheck connected Guestbook sources. Nothing
        changes until you apply.
      </p>
      <fieldset
        disabled={busy || reading}
        style={{
          display: "grid",
          minWidth: 0,
          border: 0,
          padding: 0,
          margin: "1rem 0",
          gap: "1rem",
          gridTemplateColumns: "minmax(0,1fr)",
        }}
      >
        <label style={{ display: "grid", gap: "0.5rem" }}>
          Collection JSON · up to 1 MB
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            style={{
              minWidth: 0,
              maxWidth: "100%",
              minHeight: 44,
              padding: 8,
              border: "1px solid currentColor",
              borderRadius: 6,
            }}
            onChange={reset}
          />
        </label>
        <label style={{ display: "grid", gap: "0.5rem" }}>
          Import method
          <select
            style={{
              minWidth: 0,
              maxWidth: "100%",
              minHeight: 44,
              padding: 8,
              border: "1px solid currentColor",
              borderRadius: 6,
            }}
            value={mode}
            onChange={(e) => {
              reset();
              setMode(
                e.currentTarget.value === "replace" ? "replace" : "merge",
              );
            }}
          >
            <option value="merge">Merge new items</option>
            <option value="replace">Replace collection</option>
          </select>
        </label>
        <p>
          {mode === "merge"
            ? "Keep your settings, order and matching IDs. Append new items in file order."
            : "Use the file’s profile and item order. Remove items missing from the file. Image addresses can change."}{" "}
          Media files, invitation settings, sign-in and access rights stay
          separate.
        </p>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.7rem",
            minHeight: 44,
          }}
        >
          <input
            style={{ width: 20, height: 20, flexShrink: 0 }}
            type="checkbox"
            checked={omit}
            onChange={(e) => {
              reset();
              setOmit(e.currentTarget.checked);
            }}
          />{" "}
          Omit unavailable Guestbook references from the file
        </label>
        <div className="ca-actions">
          <button type="button" onClick={() => void run(false)}>
            Review changes
          </button>
          <button type="button" onClick={clear}>
            Clear file
          </button>
        </div>
        <p role="status">
          {reading
            ? "Checking the collection…"
            : notice ||
              (review &&
                `${count(review.changes.length, "change")} · ${count(review.cards, "link")} (${review.publicCards} marked public) · ${count(review.tags, "tag")} · ${count(review.milestones, "milestone")}`)}
        </p>
        {review && (
          <>
            {review.retained.length > 0 && (
              <details>
                <summary>{review.retained.length} matching IDs kept</summary>
                {review.retained.join(", ")}
              </details>
            )}
            {review.held.length > 0 && (
              <p>
                {review.held.length} Guestbook references unavailable or
                unconnected.{" "}
                {omit
                  ? "These items will be omitted."
                  : "Connect the correct source or choose to omit unavailable items and review again."}
              </p>
            )}
            {review.changes.map((change, i) => (
              <details key={i}>
                <summary>
                  {change.change === "add"
                    ? "Add"
                    : change.change === "change"
                      ? "Change"
                      : "Remove"}{" "}
                  {change.kind.toLowerCase()} · {change.label}
                </summary>
                <p>Saved · {change.before || "None"}</p>
                <p>Proposed · {change.after || "None"}</p>
              </details>
            ))}
            {dirty && !busy && (
              <p>Save or discard other edits before applying.</p>
            )}
            {review.ready && (
              <button
                type="button"
                disabled={dirty}
                onClick={() => void run(true)}
              >
                {member ? "Apply to private draft" : "Apply to live profile"}
              </button>
            )}
          </>
        )}
      </fieldset>
    </details>
  );
}
