const likeSelector = "button[data-share-quick-like]";
const lessSelector = "button[data-share-less]";

export function renderQuickLike(id: string, revision: string, liked: boolean) {
  for (const button of document.querySelectorAll<HTMLButtonElement>(likeSelector)) {
    if (button.dataset.likeId !== id || button.dataset.likeRevision !== revision) continue;
    button.setAttribute("aria-pressed", String(liked));
    const label = button.querySelector("[data-like-label]");
    if (label) label.textContent = liked ? "Liked" : "Like";
    const similar = button.closest("[data-artwork-id]")?.querySelector<HTMLAnchorElement>("[data-like-similar]");
    if (similar) similar.hidden = !liked;
  }
}

export function renderLess(id: string, revision: string, less: boolean) {
  for (const button of document.querySelectorAll<HTMLButtonElement>(lessSelector)) {
    if (button.dataset.lessId !== id || button.dataset.lessRevision !== revision) continue;
    button.setAttribute("aria-pressed", String(less));
    const label = button.querySelector("[data-less-label]");
    if (label) label.textContent = less ? "Not for me" : "Not for me";
  }
}

export function mountShareQuickLike(root: HTMLElement, signal?: AbortSignal) {
  root.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const like = target?.closest<HTMLButtonElement>(likeSelector);
    if (like) void toggleLike(like);
    const less = target?.closest<HTMLButtonElement>(lessSelector);
    if (less) void toggleLess(less);
  }, { signal });
}

const pending = new Set<string>();

async function toggleLike(button: HTMLButtonElement) {
  const { likeId: assetId, likeRevision: revision, likeSignIn: signIn } = button.dataset;
  if (!assetId || !revision) return;
  const key = `like:${assetId}:${revision}`;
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
    if (!response.ok || data?.liked !== liked) throw Error(data?.error ?? "Could not save your like. Try again.");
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

async function toggleLess(button: HTMLButtonElement) {
  const { lessId: assetId, lessRevision: revision, lessSignIn: signIn } = button.dataset;
  if (!assetId || !revision) return;
  const key = `less:${assetId}:${revision}`;
  if (pending.has(key)) return;
  const status = button.parentElement?.querySelector("[data-less-status]");
  if (!status) return;
  const active = button.getAttribute("aria-pressed") !== "true";
  pending.add(key);
  button.setAttribute("aria-disabled", "true");
  status.textContent = "Saving…";
  const signal = AbortSignal.timeout(8_000);
  try {
    const response = await fetch("/api/share-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "discovery-signal", assetId, revision, signal: "less", active }),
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
    if (!response.ok || data?.signal !== (active ? "less" : null))
      throw Error(data?.error ?? "Could not save your reaction. Try again.");
    renderLess(assetId, revision, active);
    status.textContent = active ? "We’ll show less like this." : "Preference restored.";
  } catch (error) {
    status.textContent = signal.aborted || error instanceof TypeError
      ? "Couldn’t confirm the change. Try again."
      : error instanceof Error ? error.message : "Could not save your reaction.";
  } finally {
    pending.delete(key);
    button.removeAttribute("aria-disabled");
  }
}
