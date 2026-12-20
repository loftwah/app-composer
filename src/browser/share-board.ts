import { mountReviews } from "./shortlist-library";
import {
  boardLimit as limit,
  boardPath,
  boardDraw,
} from "../lib/artwork-board";
type Piece = {
  id: string;
  title: string;
  image: string;
  alt: string;
  caption: string;
};
const key = "share:shortlist:v1";

function restore(): Piece[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "[]");
    return saved
      .slice(0, limit)
      .filter(
        (piece: Piece) =>
          /^[a-z0-9][a-z0-9-]{0,127}$/.test(piece.id) &&
          [
            location.origin,
            "https://composer.loftwah.com",
            "https://woodhouse.loftwah.com",
          ].includes(new URL(piece.image).origin),
      );
  } catch {
    return [];
  }
}

export function mountBoard(wall: HTMLElement) {
  const shared = wall.closest<HTMLElement>("[data-shared-board]")?.dataset
    .sharedBoard;
  let viewingShared = Boolean(shared);
  let pieces: Piece[] = shared ? JSON.parse(shared) : restore();
  const open = wall.querySelector<HTMLButtonElement>(".open-board")!;
  const board = wall.querySelector<HTMLDialogElement>(".art-board")!;
  const grid = board.querySelector<HTMLElement>(".board-grid")!;
  const status = board.querySelector<HTMLElement>('footer [role="status"]')!;
  const fallback =
    board.querySelector<HTMLTextAreaElement>("textarea[readonly]")!;
  const updateReview = mountReviews(wall, board);
  const wipe = board.querySelector<HTMLElement>(".board-wipe")!;
  const undo = board.querySelector<HTMLButtonElement>("[data-board-undo]")!;
  const historyStack: { items: Piece[]; index: number }[] = [];
  let revision = 0;
  function remember(index: number) {
    historyStack.push({ items: pieces.slice(), index });
    if (historyStack.length > 20) historyStack.shift();
  }
  undo.onclick = () => {
    const last = historyStack.pop();
    if (!last) return;
    pieces = last.items;
    save();
    show("Change undone.");
    grid.children[last.index].querySelector("a")!.focus();
  };
  const stage = wipe.querySelector<HTMLElement>(".wipe-stage")!;
  const compare = board.querySelector<HTMLButtonElement>("[data-wipe]")!;
  const range = wipe.querySelector("input")!;
  const [left, right] = wipe.querySelectorAll("select");
  const pair = () => [left.selectedIndex, right.selectedIndex];
  function position() {
    stage.style.setProperty("--split", range.value + "%");
    range.setAttribute(
      "aria-valuetext",
      range.value + "% " + pieces[left.selectedIndex].title,
    );
  }
  range.oninput = position;
  function move(event: PointerEvent) {
    const bounds = stage.getBoundingClientRect();
    range.value = String((100 * (event.clientX - bounds.left)) / bounds.width);
    position();
  }
  stage.onpointerdown = (event) => {
    stage.setPointerCapture(event.pointerId);
    move(event);
  };
  stage.onpointermove = (event) => {
    if (stage.hasPointerCapture(event.pointerId)) move(event);
  };
  function setComparison(active: boolean) {
    compare.hidden = pieces.length < 2;
    compare.setAttribute("aria-pressed", String(active));
    compare.textContent = active ? "Side by side" : "Compare";
    grid.hidden = active;
    wipe.hidden = !active;
    stage.replaceChildren();
    if (!active) return;
    for (const [index, select] of [left, right].entries()) {
      select.replaceChildren(
        ...pieces.map((piece, i) => new Option(piece.title, String(i))),
      );
      select.selectedIndex = index;
      select.onchange = () => {
        const other = select === left ? right : left;
        if (other.value === select.value)
          other.selectedIndex = Number(select.dataset.last);
        drawPair();
      };
    }
    drawPair();
    range.focus();
  }
  function drawPair() {
    left.dataset.last = left.value;
    right.dataset.last = right.value;
    const images = grid.querySelectorAll("img");
    wipe
      .querySelectorAll("span")
      .forEach((label, i) => (label.textContent = pieces[pair()[i]].title));
    stage.replaceChildren(...pair().map((index) => images[index].cloneNode()));
    range.value = "50";
    position();
  }
  compare.onclick = () => setComparison(Boolean(wipe.hidden));
  const path = (item: Piece) => "/share/artwork/" + item.id;
  const pinId = (button: Element) =>
    button.closest<HTMLElement>("[data-artwork-id]")!.dataset.artworkId!;
  function sync() {
    open.hidden = !pieces.length;
    open.textContent = "Shortlist · " + pieces.length + " / " + limit;
    wall.querySelectorAll<HTMLButtonElement>("[data-pin]").forEach((button) => {
      const chosen = pieces.some((piece) => piece.id === pinId(button));
      button.hidden = false;
      button.setAttribute("aria-pressed", String(chosen));
      button.title = chosen ? "Remove from shortlist" : "Add to shortlist";
    });
  }
  function save() {
    try {
      sessionStorage.setItem(key, JSON.stringify(pieces));
    } catch {
      return sync();
    }
    sync();
  }
  function show(message = "") {
    revision++;
    updateReview(pieces);
    undo.hidden = viewingShared || !historyStack.length;
    for (const control of board.querySelectorAll<HTMLElement>(
      "[data-copy-shortlist], [data-copy-board]",
    ))
      control.hidden = !pieces.length;
    setComparison(false);
    board.querySelector("h2")!.textContent = viewingShared
      ? "Shared shortlist"
      : "Shortlist";
    const spin = board.querySelector<HTMLAnchorElement>("[data-spin-board]")!;
    const face = board.querySelector<HTMLAnchorElement>("[data-face-off]")!;
    face.hidden = pieces.length < 2;
    face.href =
      "/share/face-off?" +
      new URLSearchParams({ board: pieces.map((p) => p.id).join(",") });
    spin.hidden = pieces.length < 2;
    const reels = board.querySelector<HTMLAnchorElement>("[data-slots-board]")!;
    reels.hidden = pieces.length < 2;
    if (pieces.length >= 2) {
      spin.href = boardDraw(pieces);
      reels.href = boardDraw(pieces, true);
    }
    status.textContent = message;
    fallback.hidden = true;
    grid.replaceChildren(
      ...pieces.map((piece, index) => {
        const card = document.createElement("div");
        const link = document.createElement("a");
        link.href = path(piece);
        const image = new Image();
        image.alt = piece.alt;
        image.referrerPolicy = "no-referrer";
        image.src = piece.image;
        const caption = document.createElement("small");
        caption.textContent = piece.caption;
        link.append(image, index + 1 + ". " + piece.title, caption);
        card.append(link);
        if (viewingShared) return card;
        const actions = document.createElement("span");
        actions.className = "board-edit";
        if (pieces.length > 1) {
          const rank = document.createElement("select");
          rank.setAttribute("aria-label", "Position of " + piece.title);
          rank.title = "Move artwork";
          pieces.forEach((_, i) =>
            rank.add(new Option("#" + (i + 1), String(i), false, i === index)),
          );
          rank.onchange = () => {
            const target = rank.selectedIndex;
            if (target === index) return;
            remember(index);
            pieces.splice(index, 1);
            pieces.splice(target, 0, piece);
            save();
            show("Moved to position " + (target + 1) + ".");
            grid.children[target].querySelector("select")!.focus();
          };
          actions.append(rank);
        }
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + piece.title);
        remove.onclick = () => {
          remember(index);
          pieces.splice(index, 1);
          save();
          show(pieces.length ? "Artwork removed." : "Your shortlist is empty.");
          if (!pieces.length) undo.focus();
          else
            grid.children[Math.min(index, pieces.length - 1)]
              .querySelector("button")!
              .focus();
        };
        actions.append(remove);
        card.append(actions);
        return card;
      }),
    );
    if (!board.open) board.showModal();
  }
  board.addEventListener("close", () => {
    revision++;
    if (!pieces.length)
      wall.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
  });
  open.onclick = () => show();
  async function copy(text: string, success: string) {
    const attempt = ++revision;
    try {
      await navigator.clipboard.writeText(text);
      if (attempt !== revision) return;
      status.textContent = success;
      fallback.hidden = true;
    } catch {
      if (attempt !== revision) return;
      fallback.value = text;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      status.textContent = "Select and copy the text below.";
    }
  }
  board.querySelector<HTMLButtonElement>("[data-copy-shortlist]")!.onclick =
    () =>
      copy(
        new URL(boardPath(pieces.map((item) => item.id)), location.origin).href,
        "Shortlist link copied",
      );
  board.querySelector<HTMLButtonElement>("[data-copy-board]")!.onclick = () =>
    copy(
      pieces
        .map(
          (piece) => piece.title + "\n" + new URL(path(piece), location.origin),
        )
        .join("\n\n"),
      "Links copied",
    );
  if (viewingShared) {
    board.addEventListener(
      "close",
      () => {
        viewingShared = false;
        pieces = restore();
        sync();
        const url = new URL(location.href);
        url.searchParams.delete("board");
        history.replaceState(history.state, "", url);
      },
      { once: true },
    );
    show("Your own shortlist stays in this tab.");
  }
  wall.addEventListener("click", (event) => {
    const pin = (event.target as Element).closest("[data-pin]");
    if (!pin) return;
    const id = pinId(pin);
    const tile = pin.closest("article")!;
    const image = tile.querySelector<HTMLImageElement>(
      ".gallery-thumbnail img",
    )!;
    const index = pieces.findIndex((piece) => piece.id === id);
    if (index < 0 && pieces.length === limit)
      return show("Remove a piece to make room.");
    historyStack.length = 0;
    if (index >= 0) pieces.splice(index, 1);
    else
      pieces.push({
        id,
        image: image.src,
        alt: image.alt,
        title: tile.querySelector("h2")!.textContent!,
        caption: tile.querySelector("p")!.textContent!,
      });
    save();
  });
  sync();
  const gallery = wall.querySelector("[data-artwork-grid]");
  if (gallery) new MutationObserver(sync).observe(gallery, { childList: true });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !viewingShared) {
      historyStack.length = 0;
      pieces = restore();
      sync();
      if (board.open) pieces.length ? show() : board.close();
    }
  });
}
