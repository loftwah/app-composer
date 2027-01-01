import {
  defaults,
  check,
  limit,
  marks,
  initial,
  preview,
  reopen,
  source,
} from "../lib/identity-kit.mjs";

/** @typedef {import("../lib/identity-kit.mjs").Sleeve} Sleeve */
/** @param {string} selector @param {ParentNode} [scope] @returns {HTMLElement} */
function get(selector, scope = kit) {
  const node = scope.querySelector(selector);
  if (!(node instanceof HTMLElement))
    throw Error("Missing sleeve control: " + selector);
  return node;
}
const kit = get("[data-sleeve-kit]", document);
const file = get("[data-file]"),
  status = get("[data-status]"),
  undo = get("[data-undo]");
if (!(file instanceof HTMLInputElement)) throw Error("Invalid sleeve controls");
let draft = initial(new URLSearchParams(location.search)),
  version = 0;
/** @type {{draft: Sleeve, clean: string, stored: boolean} | undefined} */
let prior;
const storageKey = "maestro-sleeve-v1";
let clean = JSON.stringify(draft),
  stored = false;
/** @param {BeforeUnloadEvent} e */
const warn = (e) => {
  e.preventDefault();
  e.returnValue = true;
};
function guard() {
  window.removeEventListener("beforeunload", warn);
  if (clean !== JSON.stringify(draft))
    window.addEventListener("beforeunload", warn);
}
function forgetSavedCopy() {
  if (stored) {
    clean = "";
    stored = false;
    guard();
  }
  if (prior?.stored) {
    prior.clean = "";
    prior.stored = false;
  }
}
window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) forgetSavedCopy();
});
/** @param {Sleeve} next */
function replace(next, local = false) {
  if (
    clean !== JSON.stringify(draft) &&
    !confirm("Replace the unsaved sleeve in this tab?")
  )
    return false;
  prior = { draft, clean, stored };
  draft = next;
  clean = JSON.stringify(next);
  stored = local;
  show(true);
  return true;
}
/** @param {string} path */
const read = async (path) => {
  const res = await fetch(path, {
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!res.ok) throw Error("Missing mark");
  return res.arrayBuffer();
};
function show(sync = false) {
  version++;
  guard();
  status.textContent = "";
  get("[data-paper]").dataset.paper = draft.theme;
  const reference = draft.mark === "ink" ? "cue" : "ink";
  kit.querySelectorAll(".sk-side").forEach((side, i) => {
    const id = i ? draft.mark : reference,
      m = marks[id];
    get("[data-mark]", side).textContent = m.name;
    get(".sk-print", side).innerHTML = preview(
      { ...draft, mark: id },
      i ? "trial" : "reference",
    );
    side.querySelectorAll("img").forEach((n) => {
      if (n.getAttribute("src") !== m.path) n.src = m.path;
    });
    side
      .querySelectorAll("[data-name]")
      .forEach((n) => (n.textContent = draft.name));
    get("[data-credit]", side).textContent = draft.credit;
  });
  const mark = marks[draft.mark];
  const critique = mark.era + " · " + mark.critique;
  if (get("[data-critique]").textContent !== critique)
    get("[data-critique]").textContent = critique;
  get("[data-digest]").textContent = mark.hash;
  const original = get("[data-original]");
  if (!(original instanceof HTMLAnchorElement))
    throw Error("Invalid sleeve link");
  original.href = "original" in mark ? mark.original : mark.path;
  undo.hidden = !prior;
  if (sync) {
    for (const [control, key] of fields) {
      if (control instanceof HTMLInputElement && control.type === "radio")
        control.checked = control.value === draft[key];
      else control.value = draft[key];
    }
  }
}
/** @type {Map<HTMLInputElement | HTMLSelectElement, keyof Sleeve>} */
const fields = new Map();
for (const control of get(".sk-editor").querySelectorAll("input, select")) {
  if (!(
    control instanceof HTMLInputElement || control instanceof HTMLSelectElement
  ))
    continue;
  const key = control.dataset.key ?? control.name.slice(3);
  if (!Object.hasOwn(defaults, key)) continue;
  const field = /** @type {keyof Sleeve} */ (key);
  fields.set(control, field);
  control.addEventListener("input", () => {
    try {
      draft = check({ ...draft, [field]: control.value });
      prior = undefined;
      show();
    } catch {
      control.value = draft[field];
      status.textContent = "Use one line of plain text.";
    }
  });
}
show(true);
get("[data-open]").onclick = () => file.click();
file.onchange = async () => {
  const selected = file.files?.[0];
  file.value = "";
  if (!selected) return;
  const current = ++version;
  try {
    if (selected.size > limit) throw Error();
    const next = await reopen(await selected.text(), read);
    if (current !== version) return;
    if (!replace(next)) return;
    status.textContent = "Sleeve reopened. Undo restores your previous design.";
  } catch {
    if (current === version)
      status.textContent =
        "Choose an unchanged SVG from Sleeve studio. Your design is intact.";
  }
};
get("[data-save]").onclick = async () => {
  const current = ++version;
  try {
    const svg = await source(draft, read);
    if (current !== version) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = "maestro-" + draft.mark + "-sleeve.svg";
    // The browser can still cancel a download. Keep the unsaved-work guard.
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    status.textContent =
      "Download requested. Keep the original SVG to reopen it here.";
  } catch {
    if (current === version)
      status.textContent =
        "Couldn’t verify the mark. Keep this tab open and try again.";
  }
};
get("[data-reset]").onclick = () => replace({ ...defaults });
get("[data-preview]").onclick = () => {
  const target = get(".sk-side h2");
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start", behavior: "instant" });
};
for (const action of ["keep", "restore", "erase"]) {
  get("[data-" + action + "]").onclick = () => {
    try {
      const existing = localStorage.getItem(storageKey);
      if (action === "keep") {
        if (existing && !confirm("Replace the saved draft in this browser?"))
          return;
        localStorage.setItem(storageKey, JSON.stringify(draft));
        forgetSavedCopy();
        stored = true;
        clean = JSON.stringify(draft);
        guard();
        status.textContent = "Draft saved in this browser.";
      } else if (!existing) {
        status.textContent = "No saved draft in this browser.";
      } else if (action === "restore") {
        if (replace(check(JSON.parse(existing)), true))
          status.textContent = "Restored your saved draft.";
      } else if (
        confirm(
          "Erase the saved draft? Your open sleeve will stay in this tab.",
        )
      ) {
        localStorage.removeItem(storageKey);
        forgetSavedCopy();
        status.textContent =
          "Draft erased from this browser. Your open sleeve is unchanged.";
      }
    } catch {
      status.textContent =
        "Can’t use the saved draft. Download an SVG to keep this sleeve.";
    }
  };
}
undo.onclick = () => {
  if (prior) {
    ({ draft, clean, stored } = prior);
    prior = undefined;
    show(true);
    get("[data-reset]").focus();
  }
};
get("[data-beat]").onclick = () => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  kit
    .querySelectorAll(".sk-profile img")
    .forEach((n) =>
      n.animate(
        still
          ? [
              { outline: "3px solid currentColor" },
              { outline: "3px solid currentColor" },
            ]
          : [
              { transform: "scale(1)" },
              { transform: "scale(.86)", offset: 0.22 },
              { transform: "scale(1.07)", offset: 0.32 },
              { transform: "scale(1)", offset: 0.52 },
              { transform: "scale(1)" },
            ],
        { duration: 600, iterations: still ? 1 : 3 },
      ),
    );
};
