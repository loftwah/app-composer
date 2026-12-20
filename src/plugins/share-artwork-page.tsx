import "../styles/loading.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { useNavigationGuard } from "./stacks/use-navigation-guard";
import type { ArtworkCuration } from "../lib/share-gallery";
import "./share-artwork-page.css";

interface ArtworkRow extends Partial<ArtworkCuration> {
  assetId: string;
  title: string;
  project: string;
  image?: string;
  width?: number;
  height?: number;
  alt?: string;
  sourceTags: string[];
}
type Results = { items: ArtworkRow[]; total: number; after: string | null };
const base = "/_emdash/api/plugins/composer-stacks/";
const initial = { browse: "gallery", q: "", orientation: "", after: "" };

export function ShareArtworkPage() {
  const [query, setQuery] = useState("");
  const [orientation, setOrientation] = useState("");
  const [filter, setFilter] = useState(initial);
  const [results, setResults] = useState<Results>();
  const [selected, setSelected] = useState<ArtworkRow>();
  const [text, setText] = useState("");
  const [featured, setFeatured] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const activeIndex =
    results?.items.findIndex((row) => row.assetId === selected?.assetId) ?? -1;
  const previous = results?.items[activeIndex - 1];
  const next = activeIndex >= 0 ? results?.items[activeIndex + 1] : undefined;
  const editor = useRef<HTMLHeadingElement>(null);
  const tags = [
    ...new Set(
      text
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const invalid = tags.filter((tag) => !/^[a-z0-9][a-z0-9 -]{0,47}$/.test(tag));
  const dirty = Boolean(
    selected &&
    (featured !== Boolean(selected.featured) ||
      JSON.stringify(tags) !== JSON.stringify(selected.tags ?? [])),
  );
  useNavigationGuard({
    changed: dirty,
    pending: busy,
    onPending: () => setStatus("Wait for the save to finish."),
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    setStatus("Loading artwork…");
    void (async () => {
      try {
        const response = await apiFetch(
          base + "shareArtworkRead?" + new URLSearchParams(filter),
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const page = await parseApiResponse<Results>(
          response,
          "Artwork could not be loaded.",
        );
        if (controller.signal.aborted) return;
        if (!Array.isArray(page?.items) || !Number.isInteger(page.total))
          throw new Error("The gallery response was incomplete. Try again.");
        setResults((old) => {
          if (!filter.after || !old) return page;
          const ids = new Set(old.items.map((item) => item.assetId));
          return {
            ...page,
            items: [
              ...old.items,
              ...page.items.filter((item) => !ids.has(item.assetId)),
            ],
          };
        });
        setStatus(
          page.total
            ? ""
            : filter.browse === "curated"
              ? "No saved picks yet. Browse the gallery to choose one."
              : "No matches. Try a shorter search or another shape.",
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setFailed(true);
          setStatus(
            error instanceof Error
              ? error.message
              : "Artwork could not be loaded.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [filter]);

  function choose(row: ArtworkRow) {
    if (
      busy ||
      (dirty && !window.confirm("Discard your changes to this artwork?"))
    )
      return;
    setSelected(row);
    setText(row.tags?.join(", ") ?? "");
    setFeatured(Boolean(row.featured));
    setStatus("");
    requestAnimationFrame(() => {
      editor.current?.parentElement?.scrollTo(0, 0);
      editor.current?.focus();
    });
  }

  function browse(next: typeof initial) {
    if (
      busy ||
      (dirty && !window.confirm("Discard your changes and change the results?"))
    )
      return;
    setSelected(undefined);
    setResults(undefined);
    setQuery(next.q);
    setOrientation(next.orientation);
    setFilter(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !dirty || busy || invalid.length || tags.length > 12)
      return;
    setBusy(true);
    setStatus("Saving…");
    try {
      const response = await apiFetch(base + "shareArtworkWrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId: selected.assetId,
          featured,
          tags,
          previous:
            selected.featured === undefined
              ? null
              : { featured: selected.featured, tags: selected.tags },
        }),
      });
      const { item } = await parseApiResponse<{ item: ArtworkCuration }>(
        response,
        "Artwork could not be saved.",
      );
      const cleared = !item.featured && !item.tags.length;
      const updated = {
        ...selected,
        ...item,
        featured: cleared ? undefined : item.featured,
      };
      setResults((old) => {
        if (!old) return old;
        const remove = cleared && filter.browse === "curated";
        return {
          ...old,
          total: old.total - Number(remove),
          items: old.items.flatMap((row) =>
            row.assetId !== item.assetId ? [row] : remove ? [] : [updated],
          ),
        };
      });
      setSelected(updated);
      setText(item.tags.join(", "));
      setFeatured(item.featured);
      setStatus(cleared ? "Removed from saved picks." : "Saved to Share.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not save. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="composer-share-artwork">
      <header>
        <h1>Share artwork</h1>
        <a href="/share" target="_blank" rel="noreferrer">
          Open gallery ↗
        </a>
      </header>
      <form
        className="curation-search"
        onSubmit={(event) => {
          event.preventDefault();
          browse({ ...initial, q: query.trim(), orientation });
        }}
      >
        <input
          aria-label="Search public artwork"
          placeholder="Title, project or tag"
          type="search"
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Shape"
          value={orientation}
          onChange={(event) => setOrientation(event.target.value)}
        >
          <option value="">All shapes</option>
          <option value="portrait">Portrait</option>
          <option value="square">Square</option>
          <option value="landscape">Landscape</option>
        </select>
        <button disabled={busy} className="curation-primary">
          Search
        </button>
        <button
          disabled={busy}
          type="button"
          onClick={() => browse({ ...initial })}
        >
          Reset
        </button>
        <button
          disabled={busy}
          type="button"
          aria-pressed={filter.browse === "curated"}
          onClick={() => browse({ ...initial, browse: "curated" })}
        >
          Saved picks
        </button>
      </form>
      <div className="curation-summary">
        {results && (
          <strong>
            {results.items.length} of {results.total.toLocaleString("en-AU")}{" "}
            {filter.browse === "curated" ? "saved picks" : "pieces"}
          </strong>
        )}
        {!selected && <span role="status">{status}</span>}
        {failed && (
          <button type="button" onClick={() => setFilter({ ...filter })}>
            Retry
          </button>
        )}
      </div>
      <div className="curation-results">
        <div>
          {loading && !results && <div aria-hidden="true" data-skeleton="cards" />}
          <ul aria-label="Artwork results" aria-busy={loading}>
            {results?.items.map((row) => (
              <li key={row.assetId}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={selected?.assetId === row.assetId}
                  onClick={() => choose(row)}
                >
                  {row.image && (
                    <img
                      loading="lazy"
                      src={row.image}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <strong>{row.title}</strong>
                  <small>
                    {row.project || "Unavailable"}
                    {row.featured && " · Featured"}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {results?.after && (
            <button
              disabled={busy || loading}
              onClick={() => setFilter({ ...filter, after: results.after! })}
            >
              Load more artwork
            </button>
          )}
        </div>
        {selected ? (
          <form onSubmit={save} className="curation-editor">
            {activeIndex >= 0 && (
              <div className="curation-step">
                <button
                  type="button"
                  aria-label="Previous piece"
                  disabled={!previous || busy}
                  onClick={() => previous && choose(previous)}
                >
                  ←
                </button>
                <span>
                  {activeIndex + 1} of {results?.items.length} loaded
                </span>
                <button
                  type="button"
                  aria-label="Next piece"
                  disabled={!next || busy}
                  onClick={() => next && choose(next)}
                >
                  →
                </button>
              </div>
            )}
            <h2 ref={editor} tabIndex={-1}>
              {selected.title}
            </h2>
            {selected.image && (
              <img
                src={selected.image}
                alt={selected.alt ?? ""}
                referrerPolicy="no-referrer"
              />
            )}
            <div>
              {selected.width && selected.height && (
                <span>
                  {selected.width} × {selected.height} px ·{" "}
                </span>
              )}
              <a
                href={"/share/artwork/" + selected.assetId}
                target="_blank"
                rel="noreferrer"
              >
                Open artwork ↗
              </a>
            </div>
            {selected.sourceTags.length > 0 && (
              <small>Catalogue tags · {selected.sourceTags.join(", ")}</small>
            )}
            <label>
              <input
                type="checkbox"
                disabled={busy}
                checked={featured}
                onChange={(event) => setFeatured(event.target.checked)}
              />{" "}
              Feature in the project mix
            </label>
            <label htmlFor="curation-tags">Extra tags · {tags.length}/12</label>
            <input
              id="curation-tags"
              disabled={busy}
              value={text}
              placeholder="Separate tags with commas"
              onChange={(event) => setText(event.target.value)}
              maxLength={599}
            />
            <div className="curation-tags">
              {tags.map((tag) => (
                <button
                  disabled={busy}
                  type="button"
                  key={tag}
                  aria-label={"Remove " + tag}
                  onClick={() =>
                    setText(tags.filter((value) => value !== tag).join(", "))
                  }
                >
                  {tag} ×
                </button>
              ))}
            </div>
            {invalid.length > 0 && (
              <p role="alert">
                Check {invalid.join(", ")}. Start with a letter or number and
                use up to 48 letters, digits, spaces or hyphens.
              </p>
            )}
            {tags.length > 12 && (
              <p role="alert">Remove {tags.length - 12} tags before saving.</p>
            )}
            <div className="curation-actions">
              <button
                className="curation-primary"
                disabled={
                  busy || !dirty || !!invalid.length || tags.length > 12
                }
              >
                Save changes
              </button>
              <button
                type="button"
                disabled={busy || !dirty}
                onClick={() => {
                  setText(selected.tags?.join(", ") ?? "");
                  setFeatured(Boolean(selected.featured));
                  setStatus("");
                }}
              >
                Revert
              </button>
            </div>
            <span role="status">
              {status || (dirty ? "Unsaved changes" : "")}
            </span>
          </form>
        ) : (
          <p className="curation-empty">
            Choose a piece to preview it, feature it or add search tags.
          </p>
        )}
      </div>
    </section>
  );
}
