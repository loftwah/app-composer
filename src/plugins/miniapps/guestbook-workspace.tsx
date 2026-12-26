import { useState } from "react";
import {
  postcardCapacity,
  type PostcardCapacity,
} from "../../lib/postcard-capacity.ts";
import type { Dispatch, SetStateAction, SubmitEvent } from "react";
import { PhotoPreview } from "./photo-preview";
import type { AppAction, Item, SiteID } from "./types";
function Capacity({ report }: { report: PostcardCapacity }) {
  const { pending, stored, daily, limits, reasons, observedAt } = report;
  const save = () => {
    const safe = postcardCapacity(report, report.site, report.revision);
    if (!safe) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" }),
    );
    link.download = "guestbook-capacity-" + safe.capture + ".json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  return (
    <details className="ca-disclosure">
      <summary>
        {reasons.length ? "Guest postcards blocked" : "Guest postcard limits"} ·{" "}
        {pending} waiting for review
      </summary>
      {reasons.map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
      <ul>
        <li>
          Pending review · {pending} of {limits.pending}
        </li>
        <li>
          Stored contributions · {stored} of {limits.stored}
        </li>
        <li>
          Daily slots used · {daily} of {limits.daily} since midnight UTC
        </li>
      </ul>
      <p className="ca-muted">
        Checked{" "}
        <time dateTime={observedAt}>
          {new Date(observedAt).toLocaleString()}
        </time>
        . Choose Refresh apps to check again. Individual visitor limits and
        photo uploads are untested.
      </p>
      <p>
        The private report includes the counts, guest settings, app revision,
        site, check ID and time. It leaves out names, messages and photos.
      </p>
      <button type="button" onClick={save}>
        Download support report
      </button>
    </details>
  );
}
export function PhotoDraft({
  busy,
  ready,
  dirty,
  setDirty,
  upload,
}: {
  busy: boolean;
  ready: boolean;
  dirty: boolean;
  setDirty: (value: boolean) => void;
  upload: (event: SubmitEvent<HTMLFormElement>) => Promise<void>;
}) {
  if (!ready && !dirty) return null;
  return (
    <details className="ca-disclosure">
      <summary>Add a photo for review</summary>
      <form
        onSubmit={upload}
        onChange={() => setDirty(true)}
        onReset={() => setDirty(false)}
        className="ca-form"
      >
        <label>
          Image
          <input name="image" type="file" accept="image/*" required />
        </label>
        <p className="ca-muted">
          We resize to 1200 pixels and remove metadata. The app independently
          validates a PNG under 1 MB.
        </p>
        <label>
          Image description
          <input name="caption" maxLength={160} required />
        </label>
        <label>
          Name or alias
          <input name="author" maxLength={60} />
        </label>
        <label className="ca-check">
          <input name="consent" type="checkbox" required />I have permission to
          publish this image.
        </label>
        <button disabled={busy || !ready} type="submit">
          Submit for review
        </button>
        {dirty && (
          <button disabled={busy} type="reset">
            Clear photo draft
          </button>
        )}
      </form>
    </details>
  );
}
interface Props {
  capacity?: PostcardCapacity | null;
  busy: boolean;
  showHidden: boolean;
  setShowHidden: Dispatch<SetStateAction<boolean>>;
  setVisible: Dispatch<SetStateAction<number>>;
  contributions: Item[];
  visible: number;
  refresh: number;
  site: SiteID;
  act: AppAction;
}
export function GuestbookWorkspace({
  capacity,
  busy,
  showHidden,
  setShowHidden,
  setVisible,
  contributions: all,
  visible,
  refresh,
  site,
  act,
}: Props) {
  const [pendingOnly, setPendingOnly] = useState(false);
  const pending = all.filter((item) => item.status === "pending");
  const contributions = pendingOnly ? pending : all;
  return (
    <>
      {capacity && capacity.site === site ? (
        <Capacity report={capacity} />
      ) : capacity === null ? (
        <p className="ca-muted">
          Postcard limits unavailable. You can still review contributions.
        </p>
      ) : null}
      <h2>Review contributions</h2>
      <p className="ca-muted">
        Approval puts a postcard on the public wall. Hiding it removes the
        postcard from the wall and Linkarooie. People can keep copies they
        downloaded.
      </p>
      <label className="ca-check ca-filter">
        <input
          type="checkbox"
          checked={pendingOnly}
          onChange={(event) => {
            setPendingOnly(event.target.checked);
            if (event.target.checked) setShowHidden(false);
            setVisible(12);
          }}
        />{" "}
        Pending only ({pending.length})
      </label>
      <label className="ca-check ca-filter">
        <input
          type="checkbox"
          checked={showHidden}
          onChange={(event) => {
            setShowHidden(event.target.checked);
            if (event.target.checked) setPendingOnly(false);
            setVisible(12);
          }}
        />{" "}
        Include hidden and rejected contributions
      </label>
      {contributions.length === 0 ? (
        <p>
          {pendingOnly
            ? "Nothing is waiting for review."
            : showHidden
              ? "No contributions yet. Add a photo to start the collection."
              : "No contributions in this view. Add a photo, or include hidden and rejected contributions."}
        </p>
      ) : (
        <div className="ca-contributions">
          {contributions.slice(0, visible).map((item) => (
            <article key={item.id}>
              <PhotoPreview item={item} refresh={refresh} site={site} />
              <div>
                <span className="ca-state" data-review-state={item.status}>
                  {item.status}
                </span>
                <h3>{item.caption}</h3>
                <p className="ca-muted">{item.author || "No alias supplied"}</p>
                <div className="ca-actions">
                  {item.status !== "approved" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void act(
                          "guestbook",
                          "moderate",
                          {
                            id: item.id,
                            status: "approved",
                            revision: item.revision,
                          },
                          "Photo approved. It can appear publicly and is eligible for Linkarooie.",
                        )
                      }
                    >
                      Approve photo
                    </button>
                  )}
                  {item.status === "approved" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void act(
                          "showcase",
                          "feature",
                          { item: item.id },
                          "Photo marked as featured in Linkarooie. Open the live collection to check it.",
                        )
                      }
                    >
                      Feature in Linkarooie
                    </button>
                  )}
                  {item.status !== "hidden" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void act(
                          "guestbook",
                          "moderate",
                          {
                            id: item.id,
                            status: "hidden",
                            revision: item.revision,
                          },
                          "Photo hidden. Controlled public and featured paths now refuse it.",
                        )
                      }
                    >
                      Hide photo
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
          {contributions.length > visible && (
            <button
              disabled={busy}
              onClick={() => setVisible((count) => count + 12)}
            >
              Show more contributions ({contributions.length - visible}{" "}
              remaining)
            </button>
          )}
        </div>
      )}
    </>
  );
}
