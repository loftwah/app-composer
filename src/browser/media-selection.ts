import {
  picksPath,
  draftLimit,
  listLimit,
  pack,
  selection,
  tagPattern,
  type Choice,
} from "../lib/media-selection.ts";
const panel = document.querySelector<HTMLDetailsElement>("[data-selection]")!;
const field = <T extends HTMLElement>(name: string) =>
  panel.querySelector<T>("[data-" + name + "]")!;
const count = field("count"),
  status = field("list-status"),
  list = field("picks"),
  file = field<HTMLInputElement>("list-file");
const undo = field<HTMLButtonElement>("undo-list"),
  save = field<HTMLButtonElement>("export-list");
const form = field<HTMLFormElement>("label-list"),
  input = form.querySelector("input")!,
  preview = field("tag-preview"),
  apply = field("apply-tag");
const buttons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-pick]"),
);
const key = "maestro.media-selection/1";
let items: Choice[] = [],
  previous: Choice[] | undefined,
  token = 0,
  pending = "";
let lasting = true;
try {
  const raw = sessionStorage.getItem(key);
  if (raw) items = selection(raw);
} catch {
  lasting = false;
}
const warn = () =>
  lasting
    ? ""
    : " Storage unavailable. Download the list before leaving this page.";
function cancel() {
  pending = "";
  apply.hidden = true;
  preview.textContent = "";
}
type Entry = {
  id: string;
  title: string;
  project: string;
  kind: string;
  href: string;
};
const copyPicks = field<HTMLButtonElement>("copy-picks");
const viewPicks = field<HTMLAnchorElement>("view-picks");
const shareUrl = field<HTMLInputElement>("picks-url");
copyPicks.onclick = async () => {
  const url = viewPicks.href;
  try {
    await navigator.clipboard.writeText(url);
    status.textContent = "Share link copied.";
  } catch {
    shareUrl.value = url;
    shareUrl.hidden = false;
    shareUrl.select();
    status.textContent = "Copy the selected link.";
  }
};
let publicIndex: Promise<Entry[]> | undefined;
function refresh(note: string) {
  const request = ++token;
  cancel();
  count.textContent = String(items.length);
  status.textContent = note + warn();
  copyPicks.disabled = viewPicks.hidden = shareUrl.hidden = true;
  viewPicks.removeAttribute("href");
  shareUrl.value = "";
  save.disabled = !items.length;
  undo.disabled = !previous;
  form.hidden = !items.length;
  for (const button of buttons) {
    const selected = items.some((x) => x.id === button.dataset.pick);
    const text = selected ? "Remove from selection" : "Add to selection";
    button.hidden = false;
    button.setAttribute("aria-pressed", String(selected));
    button.textContent = text;
    button.setAttribute("aria-label", text + " · " + button.dataset.name);
  }
  list.replaceChildren();
  if (!panel.open || !items.length) return;
  function render(records: Entry[], failed = false) {
    if (request !== token) return;
    const catalog = new Map(records.map((r) => [r.id, r]));
    if (items.every(item => catalog.has(item.id))) {
      viewPicks.href = picksPath(items);
      copyPicks.disabled = viewPicks.hidden = false;
    }
    for (const [i, item] of items.entries()) {
      const record = catalog.get(item.id);
      const li = document.createElement("li"),
        span = document.createElement("span"),
        remove = document.createElement("button");
      if (record) {
        const link = document.createElement("a");
        const url = new URL(record.href, location.origin);
        if (url.protocol === "https:" || url.origin === location.origin)
          link.href = url.href;
        link.textContent = record.title;
        span.append(link, " · " + record.project + " · " + record.kind);
      } else
        span.textContent = failed
          ? "Could not check this item. Close and reopen the selection to retry."
          : "Unavailable or changed since selection";
      for (const t of item.tags) span.append(" · #" + t);
      remove.textContent = "Remove";
      remove.className = "secondary";
      remove.setAttribute(
        "aria-label",
        "Remove " + (record?.title || "item " + (i + 1)),
      );
      remove.onclick = () => {
        commit(
          items.filter((x) => x.id !== item.id),
          "Item removed.",
        );
        undo.focus();
      };
      li.append(span, remove);
      const draft = document.createElement("textarea");
      draft.rows = 2;
      draft.maxLength = draftLimit;
      draft.value = item.draft || "";
      const label = document.createElement("label");
      label.textContent = "Private caption draft · up to " + draftLimit + " characters";
      label.append(draft);
      draft.oninput = () => {
        // Keep the editor mounted during input. Replace the item so that an
        // earlier undo snapshot cannot change underneath us.
        if (request !== token) return;
        const next = { ...items[i]!, draft: draft.value };
        items = items.map((choice, index) => index === i ? next : choice);
        previous = undefined;
        undo.disabled = true;
        persist();
        status.textContent = lasting
          ? "Draft saved in this tab."
          : "Storage unavailable. Download the list before leaving this page.";
      };
      li.append(label);
      list.append(li);
    }
  }
  publicIndex ??= fetch("/share/library?selection=public", {
    credentials: "omit",
    cache: "no-store",
  }).then(async (response) => {
    if (!response.ok) throw Error();
    return (await response.json()) as Entry[];
  });
  void publicIndex
    .then((records) => render(records))
    .catch(() => { publicIndex = undefined; render([], true); });
}
function persist() {
  try {
    sessionStorage.setItem(key, pack(items));
    lasting = true;
  } catch {
    lasting = false;
  }
}
function commit(next: Choice[], note: string, remember = true) {
  if (remember) previous = items;
  items = next;
  persist();
  if (!lasting && !panel.open) {
    panel.open = true;
    panel.querySelector("summary")!.focus();
  }
  refresh(note);
}
for (const button of buttons)
  button.onclick = () => {
    const id = button.dataset.pick!;
    if (items.some((x) => x.id === id))
      commit(
        items.filter((x) => x.id !== id),
        "Item removed.",
      );
    else if (items.length < 24)
      commit([...items, { id, tags: [] }], "Item added.");
    else {
      panel.open = true;
      refresh("Remove an item first. The list holds 24.");
      panel.querySelector("summary")!.focus();
    }
  };
undo.onclick = () => {
  if (previous) {
    const prior = previous;
    previous = undefined;
    commit(prior, "Last change undone.", false);
    panel.querySelector("summary")!.focus();
  }
};
panel.ontoggle = () => {
  if (!panel.open) publicIndex = undefined;
  refresh(status.textContent?.replace(warn(), "") || "");
};
save.onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([pack(items)], { type: "application/json" }),
  );
  a.download = "maestro-selection.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  status.textContent = "List download requested." + warn();
};
field("load-list").onclick = () => file.click();
file.onchange = async () => {
  const source = file.files?.[0],
    start = items;
  file.value = "";
  if (!source) return;
  try {
    if (source.size > listLimit) throw Error();
    const incoming = selection(await source.text());
    if (items !== start) {
      status.textContent = "The list changed. Open the file again.";
      return;
    }
    // A file can be reopened after a withdrawal or a change to the release.
    publicIndex = undefined;
    const merged = [
      ...items,
      ...incoming.filter((i) => !items.some((x) => x.id === i.id)),
    ];
    if (merged.length > 24) {
      status.textContent =
        "The combined list exceeds 24 items. Your list is unchanged.";
      return;
    }
    if (merged.length === items.length) {
      refresh("No new items. Kept your existing tags and drafts.");
      return;
    }
    commit(merged, "List added. Kept existing tags and drafts on matching items.");
  } catch {
    status.textContent =
      "Could not open this file. Choose a Maestro selection. Your list is unchanged.";
  }
};
input.oninput = cancel;
form.onsubmit = (e) => {
  e.preventDefault();
  cancel();
  const tag = input.value.trim();
  if (!tagPattern.test(tag)) {
    preview.textContent =
      "Start with a letter or number. Use letters, numbers, spaces, hyphens or underscores.";
    return;
  }
  const missing = items.filter((i) => !i.tags.includes(tag));
  if (!missing.length) {
    preview.textContent = "Every item has this tag.";
    return;
  }
  if (missing.some((i) => i.tags.length >= 12)) {
    preview.textContent = "An item already has 12 tags. No tags changed.";
    return;
  }
  pending = tag;
  preview.textContent =
    "Add #" +
    tag +
    " to " +
    missing.length +
    " of " +
    items.length +
    " items in this list only.";
  apply.hidden = false;
};
apply.onclick = () => {
  const tag = pending;
  if (!tag || tag !== input.value.trim()) return;
  commit(
    items.map((i) =>
      i.tags.includes(tag) ? i : { ...i, tags: [...i.tags, tag] },
    ),
    "Added #" + tag + " to this list only.",
  );
  input.value = "";
  undo.focus();
};
panel.hidden = false;
refresh("");

// Back from a related image can restore an older page from memory. Never
// let that older copy overwrite more recent edits made in this tab.
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  publicIndex = undefined;
  if (lasting) {
    try {
      const raw = sessionStorage.getItem(key);
      items = raw ? selection(raw) : [];
      previous = undefined;
    } catch {
      lasting = false;
    }
  }
  refresh("");
});
