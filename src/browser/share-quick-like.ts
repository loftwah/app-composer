const selector = "button[data-share-quick-like]";

export function renderQuickLike(id: string, revision: string, liked: boolean) {
  for (const button of document.querySelectorAll<HTMLButtonElement>(selector)) {
    if (button.dataset.likeId !== id || button.dataset.likeRevision !== revision) continue;
    button.setAttribute("aria-pressed", String(liked));
    const label = button.querySelector("[data-like-label]");
    if (label) label.textContent = liked ? "Liked" : "Like";
    const similar = button.closest("[data-artwork-id]")?.querySelector<HTMLAnchorElement>("[data-like-similar]");
    if (similar) similar.hidden = !liked;
  }
}

export function mountShareQuickLike(root: HTMLElement, signal?: AbortSignal) {
  root.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(selector) : null;
    if (button) void toggle(button);
  }, { signal });
}

const pending = new Set<string>();
async function toggle(button: HTMLButtonElement) {
  const { likeId: assetId, likeRevision: revision, likeSignIn: signIn } = button.dataset;
  if (!assetId || !revision) return;
  const key = assetId + ":" + revision;
  if (pending.has(key)) return;
  const status = button.parentElement?.querySelector("[data-like-status]");
  if (!status) return;
  const liked = button.getAttribute("aria-pressed") !== "true";
  pending.add(key);
  button.setAttribute("aria-disabled", "true");
  status.textContent = "Saving…";
  const signal = AbortSignal.timeout(8_000);
  try {
    const response = await fetch("/api/share-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "quick-like", assetId, revision, liked }),
      cache: "no-store",
      signal,
    });
    if (response.status === 401 && signIn) {
      const link = document.createElement("a");
      link.href = signIn;
      link.textContent = "Sign in to continue";
      status.replaceChildren(link);
      return;
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.liked !== liked) {
      throw Error(data?.error ?? "Could not save your like. Try again.");
    }
    renderQuickLike(assetId, revision, liked);
    status.textContent = liked ? "Saved to Liked artwork." : "Removed from Liked artwork.";
  } catch (error) {
    status.textContent = signal.aborted || error instanceof TypeError
      ? "Couldn’t confirm the change. Try again."
      : error instanceof Error ? error.message : "Could not save your like.";
  } finally {
    pending.delete(key);
    button.removeAttribute("aria-disabled");
  }
}
