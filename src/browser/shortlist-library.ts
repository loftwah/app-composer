import { boardPath } from "../lib/artwork-board";
import {
  appendReviews,
  parseShelf,
  readReview,
  type Review,
} from "../lib/shortlist-library";
const key = "maestro:shortlists:v1";
const encode = (boards: Review[]) =>
  JSON.stringify({ version: 1, boards }, null, 2);
function download(items: Review[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([encode(items)], { type: "application/json" }),
  );
  a.download = "maestro-shortlists.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function read() {
  const raw = localStorage.getItem(key);
  return raw === null ? [] : parseShelf(raw);
}
export function mountReviews(wall: HTMLElement, board: HTMLDialogElement) {
  const shelf = wall.querySelector<HTMLDetailsElement>(".saved-boards")!;
  const list = shelf.querySelector<HTMLElement>(".review-list")!;
  const message = shelf.querySelector<HTMLElement>("[role=status]")!;
  const all = shelf.querySelector<HTMLButtonElement>("[data-save-file]")!;
  const upload = shelf.querySelector<HTMLInputElement>("[data-read-file]")!;
  const editor = board.querySelector<HTMLDetailsElement>(".save-board")!;
  const form = editor.querySelector("form")!;
  const choice = editor.querySelector("select")!;
  const note = editor.querySelector("textarea")!;
  const name = editor.querySelector("input")!;
  const status = editor.querySelector<HTMLElement>("[role=status]")!;
  let ids: string[] = [];
  const sheet = board.querySelector<HTMLElement>(".sheet-export")!;
  const trigger = sheet.querySelector("button")!;
  const report = sheet.querySelector<HTMLElement>("[role=status]")!;
  let request: AbortController | undefined;
  function stop() {
    request?.abort();
    request = undefined;
    report.textContent = "";
    trigger.textContent = "Download contact sheet";
  }
  board.addEventListener("close", stop);
  trigger.onclick = async () => {
    if (request) {
      stop();
      return;
    }
    const job = (request = new AbortController());
    const currentIds = [...ids];
    trigger.textContent = "Cancel download";
    const progress = (text: string) => {
      if (request === job) report.textContent = text;
    };
    progress("Checking artwork…");
    try {
      const { contactSheet } = await import("./contact-sheet");
      const file = await contactSheet(
        currentIds,
        AbortSignal.any([job.signal, AbortSignal.timeout(60000)]),
        progress,
      );
      if (request !== job) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "maestro-contact-sheet.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      progress("Download requested.");
    } catch {
      progress(
        "Couldn’t prepare the whole sheet. Retry or open each artwork to download it separately.",
      );
    } finally {
      if (request === job) {
        request = undefined;
        trigger.textContent = "Download contact sheet";
      }
    }
  };
  const current = () =>
    readReview({
      ids,
      name: name.value,
      note: note.value,
      choice: choice.value,
    });
  function refresh() {
    shelf.querySelector<HTMLElement>("[data-shelf-help]")!.hidden = true;
    shelf.querySelector<HTMLElement>("[data-shelf-tools]")!.hidden = false;
    list.replaceChildren();
    all.disabled = true;
    try {
      const items = read();
      shelf.querySelector("summary")!.textContent = items.length
        ? "Saved shortlists · " + items.length
        : "Saved shortlists";
      all.disabled = !items.length;
      if (!items.length)
        list.textContent =
          "Pin artwork, then open Shortlist to save your first list.";
      for (const item of items) {
        const row = document.createElement("article");
        const link = document.createElement("a");
        link.href = boardPath(item.ids);
        link.textContent = item.name + " · " + item.ids.length;
        row.append(link);
        if (item.choice) {
          const pick = document.createElement("a");
          pick.href = "/share/artwork/" + item.choice;
          pick.textContent =
            "My pick · #" + (item.ids.indexOf(item.choice) + 1);
          row.append(pick);
        }
        if (item.note) {
          const text = document.createElement("p");
          text.textContent = item.note;
          row.append(text);
        }
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        const confirm = document.createElement("button");
        confirm.type = "button";
        confirm.hidden = true;
        confirm.textContent = "Confirm removal";
        remove.onclick = () => {
          confirm.hidden = !confirm.hidden;
          remove.textContent = confirm.hidden ? "Remove" : "Cancel";
        };
        confirm.onclick = () => {
          try {
            const kept = read().filter(
              (entry) => JSON.stringify(entry) !== JSON.stringify(item),
            );
            localStorage.setItem(key, encode(kept));
            refresh();
            message.textContent = "List removed from this browser.";
            shelf.querySelector("summary")!.focus();
          } catch {
            message.textContent =
              "Couldn’t remove the list. Check browser storage.";
          }
        };
        row.append(remove, confirm);
        list.append(row);
      }
    } catch {
      message.textContent =
        "Saved lists are unavailable. You can still download a shortlist from its preview.";
    }
  }
  function add(incoming: Review[]) {
    const existing = read(),
      next = appendReviews(existing, incoming);
    const added = next.length - existing.length;
    if (!added) return "Already saved here.";
    localStorage.setItem(key, encode(next));
    message.textContent = "";
    refresh();
    return added === 1
      ? "Saved one shortlist in this browser."
      : "Saved " + added + " shortlists in this browser.";
  }
  all.onclick = () => {
    try {
      download(read());
    } catch {
      message.textContent = "Couldn’t read saved lists.";
    }
  };
  upload.onchange = async () => {
    const file = upload.files?.[0];
    upload.value = "";
    if (!file) return;
    try {
      if (file.size > 256 * 1024) throw Error();
      const incoming = parseShelf(await file.text());
      if (!incoming.length) throw Error();
      message.textContent = add(incoming);
    } catch {
      message.textContent =
        "Couldn’t import. Use a Maestro shortlist file under 256 KB and keep up to 24 lists. Existing lists are unchanged.";
    }
  };
  form.oninput = () => (status.textContent = "");
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      status.textContent = add([current()]);
    } catch {
      status.textContent =
        "Couldn’t save. Check the name, storage and 24-list limit, or download a copy.";
    }
  };
  editor.querySelector<HTMLButtonElement>("[data-download-review]")!.onclick =
    () => {
      if (!form.reportValidity()) return;
      try {
        download([current()]);
        status.textContent = "Download requested with your notes.";
      } catch {
        status.textContent = "Check the name and notes before downloading.";
      }
    };
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === key) {
      message.textContent = "";
      refresh();
    }
  });
  window.addEventListener("pageshow", refresh);
  refresh();
  return (pieces: { id: string; title: string }[]) => {
    stop();
    sheet.hidden = !pieces.length;
    const selected = choice.value;
    ids = pieces.map((p) => p.id);
    editor.hidden = !pieces.length;
    choice.replaceChildren(
      new Option("Undecided", ""),
      ...pieces.map((p, i) => new Option(i + 1 + ". " + p.title, p.id)),
    );
    if (ids.includes(selected)) choice.value = selected;
    status.textContent = "";
  };
}
