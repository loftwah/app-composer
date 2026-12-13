type Piece = {
  id: string;
  title: string;
  image: string;
  alt: string;
  caption: string;
};
const key = "share:shortlist:v1";
const limit = 4;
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
  let pieces = restore();
  const open = wall.querySelector<HTMLButtonElement>(".open-board")!;
  const board = wall.querySelector<HTMLDialogElement>(".art-board")!;
  const grid = board.querySelector<HTMLElement>(".board-grid")!;
  const status = board.querySelector<HTMLElement>('[role="status"]')!;
  const fallback = board.querySelector("textarea")!;
  const wipe = board.querySelector<HTMLElement>(".board-wipe")!;
  const stage = wipe.querySelector<HTMLElement>(".wipe-stage")!;
  const compare = board.querySelector<HTMLButtonElement>("[data-wipe]")!;
  const range = wipe.querySelector("input")!;
  function position() {
    stage.style.setProperty("--split", range.value + "%");
    range.setAttribute("aria-valuetext", range.value + "% " + pieces[0].title);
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
    compare.hidden = pieces.length !== 2;
    compare.setAttribute("aria-pressed", String(active));
    compare.textContent = active ? "Side by side" : "Compare";
    grid.hidden = active;
    wipe.hidden = !active;
    stage.replaceChildren();
    if (!active) return;
    wipe
      .querySelectorAll("span")
      .forEach((label, i) => (label.textContent = pieces[i].title));
    stage.append(
      ...Array.from(grid.querySelectorAll("img"), (image) => image.cloneNode()),
    );
    range.value = "50";
    position();
    range.focus();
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
    setComparison(false);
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
        link.append(image, piece.title, caption);
        const remove = document.createElement("button");
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + piece.title);
        remove.onclick = () => {
          pieces.splice(index, 1);
          if (!pieces.length) board.close();
          save();
          if (!pieces.length) {
            const pin = wall.querySelector<HTMLButtonElement>(
              "#artwork-" + piece.id + " [data-pin]",
            );
            (
              pin ?? wall.querySelector<HTMLElement>('input[type="search"]')
            )?.focus();
            return;
          }
          show();
          grid
            .querySelectorAll("button")
            [Math.min(index, pieces.length - 1)].focus();
        };
        card.append(link, remove);
        return card;
      }),
    );
    if (!board.open) board.showModal();
  }
  open.onclick = () => show();
  board.querySelector<HTMLButtonElement>("[data-copy-board]")!.onclick =
    async () => {
      const text = pieces
        .map(
          (piece) => piece.title + "\n" + new URL(path(piece), location.origin),
        )
        .join("\n\n");
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = "Links copied";
      } catch {
        fallback.value = text;
        fallback.hidden = false;
        fallback.select();
        status.textContent = "Select and copy the links below.";
      }
    };
  wall.addEventListener("click", (event) => {
    const pin = (event.target as Element).closest("[data-pin]");
    if (!pin) return;
    const id = pinId(pin);
    const tile = pin.closest("article")!;
    const image = tile.querySelector<HTMLImageElement>(
      ".gallery-thumbnail img",
    )!;
    const index = pieces.findIndex((piece) => piece.id === id);
    if (index >= 0) pieces.splice(index, 1);
    else if (pieces.length === limit)
      return show("Remove a piece to make room.");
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
    if (event.persisted) {
      pieces = restore();
      sync();
      if (board.open) pieces.length ? show() : board.close();
    }
  });
}
