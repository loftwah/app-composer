import { apiFetch, parseApiResponse } from "emdash/plugin-utils";

type Reaction = "like" | "less" | "skip";

export function mountDiscoveryFeed(root: HTMLElement) {
  for (const pick of root.querySelectorAll<HTMLElement>("[data-discovery-pick]")) {
    const assetId = pick.dataset.assetId;
    const revision = pick.dataset.revision;
    if (!assetId || !revision) continue;
    const status = pick.querySelector<HTMLElement>("[data-discovery-status]");
    const undo = pick.querySelector<HTMLButtonElement>("[data-discovery-undo]");
    const like = pick.querySelector<HTMLButtonElement>("[data-discovery-like]");
    const less = pick.querySelector<HTMLButtonElement>("[data-discovery-less]");
    const skip = pick.querySelector<HTMLButtonElement>("[data-discovery-skip]");
    const signIn = pick.dataset.signIn ?? "/discover";
    let pending = false;
    let sequence = 0;
    let last: Reaction | null = null;

    const message = (text: string) => {
      if (status) status.textContent = text;
    };
    const signInLink = () => {
      if (!status) return;
      const link = document.createElement("a");
      link.href = signIn;
      link.textContent = "Sign in to continue";
      status.replaceChildren(link);
    };
    const showUndo = (reaction: Reaction | null) => {
      last = reaction;
      if (undo) undo.hidden = !reaction;
    };
    const render = (reaction: Reaction, active: boolean) => {
      const button = reaction === "like" ? like : reaction === "less" ? less : skip;
      if (!button) return;
      button.setAttribute("aria-pressed", String(active));
      const label = button.querySelector("span");
      if (label && reaction === "like") label.textContent = active ? "Liked" : "Like";
      if (reaction === "skip") {
        if (active) pick.setAttribute("data-skipped", "");
        else pick.removeAttribute("data-skipped");
      }
    };

    async function feedback(action: string, payload: Record<string, unknown>, reaction: Reaction, active: boolean) {
      if (pending) return;
      pending = true;
      const attempt = ++sequence;
      if (undo) undo.disabled = true;
      message("Saving…");
      try {
        const response = await fetch("/api/share-feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, assetId, revision, ...payload }),
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
        });
        if (response.status === 401) {
          signInLink();
          return;
        }
        const result = await response.json().catch(() => null) as { error?: string; liked?: boolean; signal?: string | null } | null;
        if (!response.ok) throw Error(result?.error ?? "Could not save your reaction. Try again.");
        if (attempt !== sequence) return;
        render(reaction, active);
        showUndo(reaction);
        message(
          reaction === "like"
            ? active ? "Saved to Liked artwork." : "Removed from Liked artwork."
            : reaction === "less"
              ? active ? "We’ll show less like this." : "Preference restored."
              : active ? "Skipped for this round." : "Back in the running.",
        );
      } catch (error) {
        if (attempt !== sequence) return;
        message(error instanceof Error ? error.message : "Could not save your reaction. Try again.");
      } finally {
        pending = false;
        if (undo) undo.disabled = false;
      }
    }

    like?.addEventListener("click", () => {
      const active = like.getAttribute("aria-pressed") !== "true";
      void feedback("quick-like", { liked: active }, "like", active);
    });
    less?.addEventListener("click", () => {
      const active = less.getAttribute("aria-pressed") !== "true";
      void feedback("discovery-signal", { signal: "less", active }, "less", active);
    });
    skip?.addEventListener("click", () => {
      void feedback("discovery-signal", { signal: "skip", active: true }, "skip", true);
    });
    undo?.addEventListener("click", () => {
      if (!last) return;
      const reaction = last;
      if (reaction === "like") void feedback("quick-like", { liked: false }, "like", false);
      else void feedback("discovery-signal", { signal: reaction, active: false }, reaction, false);
    });

    for (const button of pick.querySelectorAll<HTMLButtonElement>("[data-discovery-decision]")) {
      button.addEventListener("click", async () => {
        if (pending) return;
        pending = true;
        button.disabled = true;
        message("Opening Decisions…");
        try {
          const response = await apiFetch("/_emdash/api/plugins/composer-decisions/artwork", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ assetId, revision, intent: button.dataset.discoveryDecision }),
            cache: "no-store",
            signal: AbortSignal.timeout(10_000),
          });
          if (response.status === 401) {
            signInLink();
            return;
          }
          const result = await parseApiResponse<{ url: string }>(response, "The question could not be opened.");
          location.assign(result.url);
        } catch (error) {
          message(error instanceof Error ? error.message : "The question could not be opened. Try again.");
        } finally {
          pending = false;
          button.disabled = false;
        }
      });
    }
  }
}
