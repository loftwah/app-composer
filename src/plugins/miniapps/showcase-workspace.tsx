import { postcardGuide } from "../../lib/linkarooie-illustration";
import { useState } from "react";
import reference from "../../../config/creator-hub-reference.json";
import type { Dispatch, SetStateAction, SubmitEvent } from "react";
import { appSettings } from "../../lib/app-settings.mjs";
import { Achievements, type AchievementDraft } from "../achievements-admin";
import { Tags, type TagDraft } from "../tags-admin";
import { LinkEditor, LinkStyle } from "./link-editor";
import type {
  AppAction,
  Snapshot,
  Item,
  LinkDraft,
  StyleDraft,
  NewLink,
} from "./types";
interface Props {
  busy: boolean;
  newLink: NewLink;
  changeNewLink: (value: NewLink) => void;
  addLink: (event: SubmitEvent<HTMLFormElement>) => Promise<void>;
  snapshot: Snapshot;
  achievementDraft: AchievementDraft | undefined;
  setAchievementDraft: Dispatch<SetStateAction<AchievementDraft | undefined>>;
  tagDraft: TagDraft | undefined;
  setTagDraft: Dispatch<SetStateAction<TagDraft | undefined>>;
  linkDrafts: Record<string, LinkDraft>;
  linkEdit: (id: string, value?: LinkDraft) => void;
  styleDrafts: Record<string, StyleDraft>;
  styleEdit: (id: string, value?: StyleDraft) => void;
  act: AppAction;
  errors: Partial<Record<"guestbook" | "showcase", string>>;
  approved: Item[];
}
export function ShowcaseWorkspace({
  busy,
  addLink,
  newLink,
  changeNewLink,
  snapshot,
  achievementDraft,
  setAchievementDraft,
  tagDraft,
  setTagDraft,
  linkDrafts,
  linkEdit,
  styleDrafts,
  styleEdit,
  act,
  errors,
  approved,
}: Props) {
  return (
    <>
      <details className="ca-disclosure">
        <summary>Add a link</summary>
        <form onSubmit={addLink} className="ca-form">
          <label>
            Title
            <input
              name="title"
              maxLength={100}
              required
              value={newLink.title}
              onChange={(event) =>
                changeNewLink({ ...newLink, title: event.target.value })
              }
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              maxLength={240}
              value={newLink.description}
              onChange={(event) =>
                changeNewLink({ ...newLink, description: event.target.value })
              }
            />
          </label>
          <label>
            HTTPS destination
            <input
              name="url"
              type="url"
              pattern="https://.*"
              required
              value={newLink.url}
              onChange={(event) =>
                changeNewLink({ ...newLink, url: event.target.value })
              }
            />
          </label>
          <button disabled={busy} type="submit">
            Save draft link
          </button>
        </form>
      </details>
      {appSettings.showcase.achievementCollection?.version === 1 && (
        <Achievements
          collection={snapshot.achievementCollection ?? null}
          draft={achievementDraft}
          change={setAchievementDraft}
          busy={busy}
          save={(fields, failed) =>
            act("showcase", "achievement", fields, "Achievement saved.", failed)
          }
        />
      )}
      {appSettings.showcase.tagCollection?.version === 1 && (
        <Tags
          collection={snapshot.tagCollection ?? null}
          draft={tagDraft}
          change={setTagDraft}
          busy={busy}
          save={(fields, failed) =>
            act("showcase", "tag", fields, "Tag saved.", failed)
          }
        />
      )}
      <h2>Your collection</h2>
      <p className="ca-muted">
        Up to {appSettings.showcase.cardCollection?.limit ?? 8} cards
        {appSettings.showcase.cardCollection
          ? ", with eight featured picks and grouped discovery"
          : ""}
        . Photo visibility remains controlled by Guestbook.
      </p>
      {snapshot.items.length === 0 ? (
        <p>No cards yet. Add a link or feature an approved contribution.</p>
      ) : (
        snapshot.items.map((item, index) => (
          <article className="ca-card-row" key={item.id}>
            <div>
              <span className="ca-state">{item.status}</span>
              <h3>
                {item.title ??
                  (item.sourceState === "unavailable"
                    ? "Source contribution unavailable"
                    : "Connected contribution")}
              </h3>
              <p className="ca-muted">
                {item.provider ? "Connected Guestbook photo" : item.url}
              </p>
              {!item.provider && (
                <LinkEditor
                  item={item}
                  edit={linkDrafts[item.id]}
                  onEdit={(draft) => linkEdit(item.id, draft)}
                  busy={busy}
                  save={(fields, failed) =>
                    act("showcase", "edit-link", fields, "Link saved.", failed)
                  }
                />
              )}
              <LinkStyle
                item={item}
                edit={styleDrafts[item.id]}
                onEdit={(draft) =>
                  styleEdit(
                    item.id,
                    draft ? { ...draft, title: item.title } : undefined,
                  )
                }
                busy={busy}
                save={(fields, failed) =>
                  act(
                    "showcase",
                    "presentation",
                    fields,
                    "Link style saved. Content and visibility are unchanged.",
                    failed,
                  )
                }
              />
            </div>
            <div className="ca-actions">
              {item.status !== "published" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void act(
                      "showcase",
                      "card",
                      { id: item.id, status: "published" },
                      "Card published. Open Linkarooie to see the current collection.",
                    )
                  }
                >
                  Publish card
                </button>
              )}
              {item.status === "published" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void act(
                      "showcase",
                      "card",
                      { id: item.id, status: "hidden" },
                      "Card hidden from the public collection.",
                    )
                  }
                >
                  Hide card
                </button>
              )}
              {index > 0 && (
                <button
                  disabled={busy}
                  aria-label={
                    "Move " +
                    (item.title ?? "unavailable source contribution") +
                    " up"
                  }
                  onClick={() => {
                    const expectedOrder = snapshot.items.map((card) => card.id);
                    const order = [...expectedOrder];
                    [order[index - 1], order[index]] = [
                      order[index],
                      order[index - 1],
                    ];
                    void act(
                      "showcase",
                      "reorder",
                      { ids: order, expectedOrder },
                      "Card order saved.",
                    );
                  }}
                >
                  Move up
                </button>
              )}
            </div>
          </article>
        ))
      )}
      {Object.entries(linkDrafts)
        .filter(([id]) => !snapshot.items.some((item) => item.id === id))
        .map(([id, draft]) => (
          <LinkEditor
            key={id}
            item={{ id, ...draft.from }}
            edit={draft}
            onEdit={(value) => linkEdit(id, value)}
            removed
            busy={busy}
            save={async () => false}
          />
        ))}
      {Object.entries(styleDrafts)
        .filter(([id]) => !snapshot.items.some((item) => item.id === id))
        .map(([id, draft]) => (
          <section className="ca-disclosure" key={id}>
            <h3>
              Retained style edit
              {draft.title ? " · " + draft.title : ""}
            </h3>
            <p>
              This card was removed. The unsaved style was {draft.value.icon}
              {draft.value.pinned
                ? ", pinned before other cards"
                : ", without pinning"}
              .
            </p>
            <button type="button" disabled={busy} onClick={() => styleEdit(id)}>
              Discard style edit
            </button>
          </section>
        ))}
      <ApprovedPhotos
        key={snapshot.site}
        site={snapshot.site}
        busy={busy}
        approved={approved}
        error={errors.guestbook}
        act={act}
      />
    </>
  );
}

export function ApprovedPhotos({
  site,
  busy,
  approved,
  error,
  act,
}: Pick<Props, "busy" | "approved" | "act"> & {
  site: Snapshot["site"];
  error?: string;
}) {
  const [choice, choose] = useState("");
  const [image, setImage] = useState<"loading" | "ready" | "failed">("loading");
  const photos = approved.filter(
    (item) =>
      item.status === "approved" &&
      typeof item.id === "string" &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(item.id),
  );
  const current = photos.find((item) => item.id === choice);
  const base =
    site === "creator-hub" ? reference.apps.guestbook.origin : "/guestbook";
  return (
    <details className="ca-disclosure">
      <summary>Feature an approved photo ({photos.length})</summary>
      {!error && !current && !postcardGuide.hidden && (
        <figure
          style={{
            margin: "16px 0",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "16px",
          }}
        >
          <img
            src={postcardGuide.path}
            width={640}
            height={360}
            loading="lazy"
            style={{
              width: "min(100%, 18rem)",
              height: "auto",
              borderRadius: "8px",
            }}
            alt="Linkarooie’s lime curator pins a blue-framed postcard to the workshop wall."
          />
          <figcaption style={{ flex: "1 1 15rem", overflowWrap: "anywhere" }}>
            <p>
              Featured photos stay linked to Guestbook. If a photo is hidden
              there, it disappears from your public collection.
            </p>
            <a
              href={postcardGuide.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              Woodhouse illustration · {postcardGuide.title}
            </a>
          </figcaption>
        </figure>
      )}
      {error ? (
        <p>{error}</p>
      ) : !photos.length ? (
        <p>
          No approved photos yet. Choose Here / there above to review
          contributions, or add a link to this collection.
        </p>
      ) : (
        <div className="ca-form">
          <label>
            Source contribution
            <select
              disabled={busy}
              value={current?.id ?? ""}
              onChange={(e) => {
                choose(e.currentTarget.value);
                setImage("loading");
              }}
            >
              <option value="">Choose a moment</option>
              {photos.map((item, i) => (
                <option value={item.id} key={item.id}>
                  {i + 1}. {item.caption || "Untitled photo"}
                </option>
              ))}
            </select>
          </label>
          {current && (
            <div aria-live="polite" style={{ overflowWrap: "anywhere" }}>
              {image === "failed" ? (
                <p>
                  Photo unavailable. Check the original and refresh the
                  collection.
                </p>
              ) : (
                <img
                  key={current.id}
                  className="ca-photo"
                  width={400}
                  height={300}
                  src={base + "/media/" + current.id}
                  referrerPolicy="no-referrer"
                  alt={current.caption || "Selected Guestbook photo"}
                  onLoad={() => setImage("ready")}
                  onError={() => setImage("failed")}
                />
              )}
              <p>
                {current.caption}{" "}
                {current.author && <span> · {current.author}</span>}
              </p>
              <p>
                <a
                  href={base + "/item/" + current.id}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open the original in Guestbook
                </a>
              </p>
              <button
                type="button"
                disabled={busy || image !== "ready"}
                onClick={() =>
                  void act(
                    "showcase",
                    "feature",
                    { item: current.id },
                    "Approved photo featured.",
                  )
                }
              >
                Feature photo
              </button>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
