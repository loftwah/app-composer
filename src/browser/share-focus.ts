export function mountShareFocus(piece: HTMLElement, signal?: AbortSignal) {
  const dialog = piece.querySelector<HTMLDialogElement>("[data-gallery-focus]");
  const open = piece.querySelector<HTMLButtonElement>("[data-gallery-focus-open]");
  if (!dialog || !open) return;
  open.hidden = false;
  const close = dialog.querySelector<HTMLButtonElement>("[data-focus-close]");
  const zoom = dialog.querySelector<HTMLButtonElement>("[data-focus-zoom]");
  const stage = dialog.querySelector<HTMLElement>("[data-focus-stage]");
  let opener: HTMLButtonElement | null = null;

  open.addEventListener("click", () => {
    opener = open;
    if (!dialog.open) dialog.showModal();
  }, { signal });
  close?.addEventListener("click", () => dialog.close(), { signal });
  zoom?.addEventListener("click", () => {
    const active = dialog.getAttribute("data-zoomed") !== "true";
    dialog.setAttribute("data-zoomed", String(active));
    zoom.setAttribute("aria-pressed", String(active));
    zoom.textContent = active ? "Fit" : "Zoom";
    if (stage) stage.scrollTop = 0;
  }, { signal });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
  }, { signal });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  }, { signal });
  dialog.addEventListener("close", () => {
    dialog.removeAttribute("data-zoomed");
    if (zoom) {
      zoom.setAttribute("aria-pressed", "false");
      zoom.textContent = "Zoom";
    }
    opener?.focus({ preventScroll: true });
  }, { signal });
}
