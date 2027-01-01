import { markPendingImages } from "./loading-images.ts";
import type { ShareFeedback } from "../lib/share-feedback.ts";
import { buildArtworkPackage, readArtworkPackageBytes, type ArtworkPackageInput } from "../lib/share-artwork-package.ts";

import { mountArtworkImageActions } from "./share-artwork-image.ts";
import { mountShareFocus } from "./share-focus.ts";

import { mountShareQuickLike, renderQuickLike } from "./share-quick-like.ts";

const feedbackApi = "/api/share-feedback";

type PackageData = Omit<ArtworkPackageInput, "bytes"> & { download: string };

export function mountArtworkActions(piece: HTMLElement, signal?: AbortSignal) {
  mountArtworkImageActions(piece, signal);
  mountShareQuickLike(piece, signal);
  mountShareFocus(piece, signal);
  if (location.hash === "#artwork-feedback") {
    const feedback = piece.querySelector<HTMLDetailsElement>("details[data-artwork-review]");
    if (feedback) feedback.open = true;
  }
  const copyStatus = piece.querySelector<HTMLElement>("[data-gallery-copy-status]");
  const linkFallback = piece.querySelector<HTMLInputElement>(
    "[data-gallery-copy-fallback]",
  );
  const postField = piece.querySelector<HTMLTextAreaElement>(
    "[data-gallery-post-field]",
  );
  const postStatus = piece.querySelector<HTMLElement>("[data-gallery-post-status]");
  const altField = piece.querySelector<HTMLInputElement>(
    "[data-gallery-alt-field]",
  );
  const altStatus = piece.querySelector<HTMLElement>("[data-gallery-alt-status]");
  const blueskyStatus = piece.querySelector<HTMLElement>("[data-gallery-bluesky-status]");
  let latestCopy = 0;

  async function copyText(
    value: string,
    field: HTMLInputElement | HTMLTextAreaElement,
    copiedMessage: string,
    manualMessage: string,
    status = copyStatus,
  ) {
    const attempt = ++latestCopy;
    if (linkFallback) linkFallback.hidden = true;
    if (postField) postField.hidden = true;
    if (altField) altField.hidden = true;
    if (copyStatus) copyStatus.textContent = "";
    if (postStatus) postStatus.textContent = "";
    if (altStatus) altStatus.textContent = "";
    if (blueskyStatus) blueskyStatus.textContent = "";
    try {
      await navigator.clipboard.writeText(value);
      if (status && attempt === latestCopy) status.textContent = copiedMessage;
    } catch {
      if (attempt !== latestCopy) return;
      field.value = value;
      field.hidden = false;
      field.focus();
      field.select();
      if (status) status.textContent = manualMessage;
    }
  }

  const copy = piece.querySelector<HTMLButtonElement>("[data-gallery-copy]");
  if (copy && linkFallback) {
    copy.hidden = false;
    copy.addEventListener("click", () => {
      const link = new URL(copy.dataset.galleryCopy!, location.origin).href;
      void copyText(link, linkFallback, "Link copied.", "Copy the selected link.");
    });
  }

  const caption = piece.querySelector<HTMLTextAreaElement>('[data-caption]');
  const copyCaption = piece.querySelector<HTMLButtonElement>('[data-copy-caption]');
  const captionFallback = piece.querySelector<HTMLTextAreaElement>('[data-caption-fallback]');
  const captionStatus = piece.querySelector<HTMLElement>('[data-caption-status]');
  if (caption && copyCaption && captionFallback && captionStatus) {
    copyCaption.hidden = false;
    caption.addEventListener('input', () => {
      captionFallback.hidden = true;
      captionStatus.textContent = '';
      copyCaption.disabled = !caption.value.trim();
    });
    copyCaption.addEventListener('click', () => {
      const text = [caption.value.trim(), copyCaption.dataset.credit, copyCaption.dataset.canonical]
        .filter(Boolean).join('\n\n');
      captionFallback.hidden = true;
      void copyText(text, captionFallback, 'Caption copied with credit and link.', 'Copy the selected caption.', captionStatus);
    });
  }

  const copyPost = piece.querySelector<HTMLButtonElement>(
    "[data-gallery-copy-post]",
  );
  if (copyPost && postField) {
    copyPost.hidden = false;
    copyPost.addEventListener("click", () =>
      void copyText(
        postField.value,
        postField,
        "Post brief copied.",
        "Copy the selected post brief.",
        postStatus,
      ));
  }

  const copyBluesky = piece.querySelector<HTMLButtonElement>("[data-gallery-copy-bluesky]");
  const blueskyField = piece.querySelector<HTMLTextAreaElement>("[data-gallery-bluesky-field]");
  if (copyBluesky && blueskyField) {
    copyBluesky.hidden = false;
    copyBluesky.addEventListener("click", () =>
      void copyText(
        blueskyField.value,
        blueskyField,
        "Bluesky draft copied.",
        "Copy the selected Bluesky draft.",
        blueskyStatus,
      ));
  }

  const copyAlt = piece.querySelector<HTMLButtonElement>(
    "[data-gallery-copy-alt]",
  );
  if (copyAlt && altField) {
    copyAlt.hidden = false;
    copyAlt.addEventListener("click", () =>
      void copyText(
        altField.value,
        altField,
        "Image alt text copied.",
        "Copy the selected image alt text.",
        altStatus,
      ));
  }

  const packageButton = piece.querySelector<HTMLButtonElement>("[data-gallery-package]");
  const packageStatus = piece.querySelector<HTMLElement>("[data-gallery-package-status]");
  if (packageButton && packageStatus) {
    let packageInfo: PackageData | null = null;
    try {
      packageInfo = JSON.parse(packageButton.dataset.galleryPackage ?? "") as PackageData;
    } catch {
      // Leave the enhanced control hidden if its public metadata is damaged.
    }
    if (packageInfo) {
      const info = packageInfo;
      let objectUrl: string | null = null;
      packageButton.hidden = false;
      packageButton.addEventListener("click", async () => {
        if (packageButton.getAttribute("aria-busy") === "true") return;
        packageButton.setAttribute("aria-busy", "true");
        packageStatus.textContent = "Preparing package…";
        try {
          const response = await fetch(info.download, {
            cache: "no-store",
            credentials: "omit",
            redirect: "error",
            signal: AbortSignal.timeout(30_000),
          });
          if (!response.ok)
            throw Error(
              response.status === 409
                ? "The artwork changed. Reopen this page and try again."
                : response.status === 404
                  ? "This artwork is no longer public."
                  : "The artwork could not be downloaded. Use the direct download instead.",
            );
          const built = await buildArtworkPackage({ ...info, bytes: await readArtworkPackageBytes(response) });
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          objectUrl = URL.createObjectURL(
            new Blob([new Uint8Array(built.archive)], { type: "application/zip" }),
          );
          const link = document.createElement("a");
          link.href = objectUrl;
          link.download = built.name;
          document.body.append(link);
          link.click();
          link.remove();
          packageStatus.textContent = `Package ready — ${built.name}. Image SHA-256 ${built.provenance.artworkSha256.slice(0, 12)}…`;
        } catch (error) {
          packageStatus.textContent =
            error instanceof Error
              ? error.message
              : "Couldn’t prepare the package. Try again.";
        } finally {
          packageButton.removeAttribute("aria-busy");
        }
      });
    }
  }

  const copyId = piece.querySelector<HTMLButtonElement>("[data-copy-studio-id]");
  const assetId = piece.querySelector<HTMLInputElement>("[data-studio-asset-id]");
  if (copyId && assetId) {
    const status = piece.querySelector<HTMLElement>("[data-studio-id-status]")!;
    copyId.hidden = false;
    copyId.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(assetId.value);
        status.textContent = "Asset ID copied.";
      } catch {
        assetId.focus();
        assetId.select();
        status.textContent = "Copy the selected asset ID.";
      }
    });
  }

  const share = piece.querySelector<HTMLButtonElement>("[data-gallery-native]");
  if (share && navigator.share) {
    share.hidden = false;
    share.addEventListener("click", async () => {
      try {
        await navigator.share({
          title: piece.querySelector("h1")?.textContent ?? "Share artwork",
          url: new URL(share.dataset.galleryNative!, location.origin).href,
        });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError"))
          piece.querySelector<HTMLElement>(
            "[data-gallery-copy-status]",
          )!.textContent = "Use Copy link to share this artwork.";
      }
    });
  }

  const review = piece.querySelector<HTMLDetailsElement>(
    "[data-artwork-review]",
  );
  if (!review) return;
  const form = review.querySelector<HTMLFormElement>("form")!;
  const note = form.querySelector<HTMLTextAreaElement>("textarea")!;
  const vote = form.querySelector<HTMLFieldSetElement>("fieldset")!;
  const quality = form.querySelector<HTMLFieldSetElement>(".gallery-quality")!;
  const status = form.querySelector<HTMLElement>("[data-review-status]")!;
  const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const remove = form.querySelector<HTMLButtonElement>("[data-review-remove]")!;
  const retry = form.querySelector<HTMLButtonElement>("[data-review-retry]")!;
  const identity = {
    assetId: form.dataset.assetId!,
    revision: form.dataset.revision!,
  };
  let loaded = false;
  let busy = false;
  let existing: ShareFeedback | null = null;

  function show(item: ShareFeedback | null) {
    existing = item;
    for (const radio of vote.querySelectorAll<HTMLInputElement>("input"))
      radio.checked = radio.value === item?.vote;
    for (const radio of quality.querySelectorAll<HTMLInputElement>("input"))
      radio.checked = radio.value === String(item?.quality ?? "");
    note.value = item?.note ?? "";
    remove.hidden = !item;
  }

  async function request(action?: "save" | "remove") {
    if (busy) return;
    const input = new FormData(form);
    busy = retry.disabled = remove.disabled = true;
    vote.disabled = quality.disabled = note.disabled = save.disabled = true;
    status.textContent = action
      ? action === "save"
        ? "Saving…"
        : "Removing…"
      : "Loading your feedback…";
    try {
      const response = await fetch(
        action
          ? feedbackApi
          : `${feedbackApi}?${new URLSearchParams(identity)}`,
        {
          ...(action && {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              action === "save"
                ? {
                    ...identity,
                    action,
                    vote: input.get("vote"),
                    reasons: [],
                    note: input.get("note"),
                    quality: input.get("quality") ? Number(input.get("quality")) : null,
                  }
                : { ...identity, action },
            ),
          }),
          cache: "no-store",
        },
      );
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Feedback is unavailable.");
      loaded = true;
      retry.hidden = true;
      show(result.item);
      renderQuickLike(identity.assetId, identity.revision, Boolean(result.liked ?? result.item?.liked));
      status.textContent =
        action === "save"
          ? "Private feedback saved."
          : action === "remove"
            ? "Feedback removed."
            : existing
              ? "You have saved feedback on this version."
              : "";
      if (action === "remove") save.focus();
    } catch (error) {
      status.textContent =
        error instanceof Error
          ? error.message
          : "Feedback is unavailable. Try again.";
      retry.hidden = loaded;
    } finally {
      busy = retry.disabled = remove.disabled = false;
      vote.disabled = quality.disabled = note.disabled = save.disabled = !loaded;
    }
  }

  review.addEventListener("toggle", () => {
    if (review.open && !loaded) void request();
  });
  retry.addEventListener("click", () => void request());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void request("save");
  });
  remove.addEventListener("click", () => void request("remove"));
  if (review.open) void request();
}

function modified(event: MouseEvent) {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

function mountMasonry(grid: HTMLElement) {
  const watched = new WeakSet<Element>();
  let frame = 0;
  function layout() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const style = getComputedStyle(grid);
      const columns = Number(style.getPropertyValue("--gallery-columns"));
      const columnGap = parseFloat(style.columnGap);
      const rowGap = parseFloat(style.rowGap);
      const tiles = [...grid.querySelectorAll<HTMLElement>(".gallery-tile")];
      const width = (grid.clientWidth - columnGap * (columns - 1)) / columns;
      if (width <= 0) return;
      const heights = Array<number>(columns).fill(0);
      grid.dataset.masonry = "";
      const wideLead = !grid.hasAttribute("data-sheet-view") && columns >= 2 && tiles[0]?.hasAttribute("data-lead");
      for (const [index, tile] of tiles.entries()) {
        const tileWidth = wideLead && index === 0 ? width * 2 + columnGap : width;
        tile.style.width = `${tileWidth}px`;
      }
      const tileHeights = tiles.map(
        (tile) => tile.getBoundingClientRect().height,
      );
      for (const [index, tile] of tiles.entries()) {
        const column = heights.indexOf(Math.min(...heights));
        tile.style.insetInlineStart = `${column * (width + columnGap)}px`;
        tile.style.top = `${heights[column]}px`;
        heights[column] += tileHeights[index] + rowGap;
        if (wideLead && index === 0) heights[1] = heights[0];
        if (!watched.has(tile)) {
          watched.add(tile);
          sizes.observe(tile);
        }
      }
      grid.style.height = `${Math.max(...heights) - rowGap}px`;
    });
  }
  const sizes = new ResizeObserver(layout);
  sizes.observe(grid);
  layout();
  return layout;
}

export function mountShareGallery(wall: HTMLElement) {
  const grid = wall.querySelector<HTMLElement>("[data-artwork-grid]");
  if (!grid) return;
  mountShareQuickLike(grid);
  const dialog = wall.querySelector<HTMLDialogElement>(
    "[data-gallery-dialog]",
  )!;
  const content = dialog.querySelector<HTMLElement>("[data-gallery-content]")!;
  const close = dialog.querySelector<HTMLButtonElement>(
    "[data-gallery-close]",
  )!;
  const previous = dialog.querySelector<HTMLButtonElement>(
    "[data-gallery-prev]",
  )!;
  const next = dialog.querySelector<HTMLButtonElement>("[data-gallery-next]")!;
  const more = wall.querySelector<HTMLAnchorElement>("[data-artwork-next]");
  const status = wall.querySelector<HTMLElement>("[data-artwork-status]");
  const pages = more?.closest("nav");
  const resize = mountMasonry(grid);
  const sheet = wall.querySelector<HTMLButtonElement>("[data-density]");
  if (sheet) {
    sheet.hidden = false;
    sheet.addEventListener("click", () => {
      const enabled = grid.toggleAttribute("data-sheet-view");
      sheet.setAttribute("aria-pressed", String(enabled));
      sheet.textContent = enabled ? "✓ Compact view" : "Compact view";
      resize();
    });
  }
  if (wall.hasAttribute("data-share-drafts")) {
    void import("./share-writing-drafts.ts").then(({ mountShareWritingDrafts }) => {
      if (grid.isConnected) mountShareWritingDrafts(grid, resize);
    }).catch(() => { /* Private drafts are optional on the public wall. */ });
  }
  const seen = new Set(
    [...grid.querySelectorAll<HTMLElement>("[data-artwork-id]")].map(
      (tile) => tile.dataset.artworkId,
    ),
  );
  const loaded = new Set([location.href.split("#")[0]]);
  let opener: HTMLAnchorElement | null = null;
  let current: HTMLAnchorElement | null = null;
  let previewRequest: AbortController | null = null;
  let loading: Promise<boolean> | null = null;
  let moveFocus = false;

  const artworkLinks = () => [
    ...grid.querySelectorAll<HTMLAnchorElement>("[data-artwork-open]"),
  ];
  function arrows() {
    const links = artworkLinks();
    const index = current ? links.indexOf(current) : -1;
    previous.disabled = index < 1;
    next.disabled =
      index < 0 ||
      (index >= links.length - 1 && (!more || Boolean(more.hidden)));
  }

  async function loadBatch() {
    if (!more || more.hidden || !status) return false;
    observer?.unobserve(more);
    status.dataset.skeleton = "cards";
    status.textContent = "Loading artwork…";
    try {
      const url = more.href;
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(9_000),
      });
      if (!response.ok) throw Error("Artwork unavailable");
      const page = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      const cards = [
        ...page.querySelectorAll<HTMLElement>(
          "[data-artwork-grid] [data-artwork-id]",
        ),
      ].filter((card) => {
        const id = card.dataset.artworkId;
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      if (!cards.length) throw Error("No new artwork");
      grid!.append(...cards);
      for (const card of cards) markPendingImages(card);
      resize();
      if (moveFocus && document.activeElement === more)
        cards[0].querySelector<HTMLAnchorElement>("a")?.focus();
      loaded.add(url);
      const href = page
        .querySelector("[data-artwork-next]")
        ?.getAttribute("href");
      const following = href ? new URL(href, url) : null;
      if (
        following?.origin === location.origin &&
        following.pathname === "/share" &&
        !loaded.has(following.href)
      ) {
        more.href = following.href;
        observer?.observe(more);
      } else {
        more.hidden = true;
        pages?.removeAttribute("data-artwork-auto");
      }
      status.textContent = more.hidden
        ? "You’ve reached the end."
        : `${cards.length} more pieces loaded.`;
      arrows();
      return true;
    } catch {
      status.textContent =
        "Couldn’t load more here. Open the next page to try again.";
      more.dataset.navigate = "";
      pages?.removeAttribute("data-artwork-auto");
      return false;
    } finally {
      delete status.dataset.skeleton;
    }
  }

  function load(explicit = false) {
    moveFocus ||= explicit;
    loading ??= loadBatch().finally(() => {
      loading = null;
      moveFocus = false;
    });
    return loading;
  }

  const observer = typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) void load();
        },
        { rootMargin: "0px 0px 420px" },
      )
    : null;
  if (more) {
    if (observer) {
      pages?.setAttribute("data-artwork-auto", "");
      observer.observe(more);
    }
    more.addEventListener("click", (event) => {
      if (modified(event) || more.hasAttribute("data-navigate")) return;
      event.preventDefault();
      void load(true);
    });
  }

  async function show(
    link: HTMLAnchorElement,
    historyMode: "push" | "replace" | "restore",
    feedbackOpener?: HTMLAnchorElement,
  ) {
    previewRequest?.abort();
    const request = new AbortController();
    previewRequest = request;
    if (historyMode === "push") {
      opener = feedbackOpener ?? link;
      const url = new URL(link.href);
      history.pushState({ shareArtwork: true }, "", url.pathname + url.search + (feedbackOpener ? "#artwork-feedback" : ""));
    } else if (historyMode === "replace") {
      const url = new URL(link.href);
      history.replaceState({ shareArtwork: true }, "", url.pathname + url.search);
    } else if (!opener) {
      opener = link;
    }
    current = link;
    dialog.setAttribute(
      "aria-label",
      link.getAttribute("aria-label")?.replace(/^View /, "") ??
        "Artwork preview",
    );
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    arrows();
    if (
      (document.activeElement === next && next.disabled) ||
      (document.activeElement === previous && previous.disabled)
    )
      close.focus();
    const message = document.createElement("p");
    message.setAttribute("role", "status");
    message.textContent = "Loading artwork…";
    message.dataset.skeleton = "detail";
    // Reuse the tile while the revision-checked detail page is in flight.
    const thumbnail = link.querySelector<HTMLImageElement>(".gallery-thumbnail img");
    if (thumbnail) {
      const preview = thumbnail.cloneNode() as HTMLImageElement;
      preview.removeAttribute("data-image-pending");
      preview.loading = "eager";
      const stage = document.createElement("div");
      stage.className = "gallery-stage";
      stage.append(preview);
      const pending = document.createElement("div");
      pending.className = "gallery-piece gallery-pending";
      message.className = "gallery-details";
      message.textContent = dialog.getAttribute("aria-label") + " · Loading artwork…";
      pending.append(stage, message);
      content.replaceChildren(pending);
    } else {
      content.replaceChildren(message);
    }
    try {
      const response = await fetch(link.href, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]),
      });
      if (!response.ok) throw Error("Artwork unavailable");
      const page = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      const piece = page.querySelector<HTMLElement>("[data-gallery-piece]");
      if (request.signal.aborted) return;
      if (!piece) throw Error("Artwork preview missing");
      // Use document-relative public links even while the gallery history
      // entry has the artwork's permanent URL.
      // The full artwork page owns hydration of the private feedback panel.
      piece.querySelector("[data-full-page-owner-feedback]")?.remove();
      content.replaceChildren(piece);
      markPendingImages(piece);
      mountArtworkActions(piece, request.signal);
      if (feedbackOpener || location.hash === "#artwork-feedback")
        piece.querySelector<HTMLElement>("#artwork-feedback :is(summary, a)")?.focus();
    } catch {
      if (request.signal.aborted) return;
      delete message.dataset.skeleton;
      message.textContent = "Couldn’t load the preview. ";
      const fallback = document.createElement("a");
      fallback.href = feedbackOpener?.href ?? link.href;
      fallback.textContent = "Open artwork page";
      message.append(fallback);
    }
  }

  async function move(step: number) {
    if (!current) return;
    let links = artworkLinks();
    const index = links.indexOf(current) + step;
    if (index === links.length && more && !more.hidden) {
      // The grid can finish loading after the reader has left and reopened this tile.
      const request = previewRequest;
      const loadedPage = await load();
      if (request?.signal.aborted || !dialog.open) return;
      if (!loadedPage) {
        if (content.querySelector("[data-gallery-page-retry]")) return;
        const retry = document.createElement("a");
        retry.dataset.galleryPageRetry = "";
        retry.href = more.href;
        retry.textContent = "Continue to the next page";
        const message = document.createElement("p");
        message.setAttribute("role", "status");
        message.append("Couldn’t load the next artwork. ", retry);
        content.append(message);
        return;
      }
      links = artworkLinks();
    }
    if (dialog.open && links[index])
      await show(links[index], "replace");
  }

  grid.addEventListener("click", (event) => {
    const opener = (event.target as Element).closest<HTMLAnchorElement>(
      "[data-artwork-open], [data-artwork-feedback]",
    );
    if (!opener || modified(event)) return;
    const isFeedback = opener.hasAttribute("data-artwork-feedback");
    const link = isFeedback
      ? opener.closest("article")?.querySelector<HTMLAnchorElement>("[data-artwork-open]")
      : opener;
    if (!link) return;
    event.preventDefault();
    void show(link, "push", isFeedback ? opener : undefined);
  });

  const dismiss = () => {
    if (history.state?.shareArtwork) history.back();
    else dialog.close();
  };
  close.addEventListener("click", dismiss);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dismiss();
  });
  dialog.addEventListener("close", () => {
    previewRequest?.abort();
    current = null;
    opener?.focus({ preventScroll: true });
  });
  previous.addEventListener("click", () => void move(-1));
  next.addEventListener("click", () => void move(1));
  dialog.addEventListener("keydown", (event) => {
    if (
      (event.target as Element).closest(
        "input,textarea,select,[contenteditable]",
      )
    )
      return;
    if (event.key === "ArrowLeft" && !previous.disabled) {
      event.preventDefault();
      void move(-1);
    }
    if (event.key === "ArrowRight" && !next.disabled) {
      event.preventDefault();
      void move(1);
    }
  });
  window.addEventListener("popstate", (event) => {
    const link =
      event.state?.shareArtwork &&
      artworkLinks().find(
        (tile) => new URL(tile.href).pathname === location.pathname,
      );
    if (link) void show(link, "restore");
    else if (dialog.open) dialog.close();
  });
}
