import { zip } from "../../lib/launch-kit/archive.mjs";
import { shareXIntentUrl } from "../lib/share-x-handoff";

const field = <T extends HTMLElement>(key: string) =>
  document.querySelector<T>("[data-post-" + key + "]")!;
const editor = field("editor");
const title = document.getElementById("post-title")!;
const caption = field<HTMLTextAreaElement>("text");
const alt = field<HTMLTextAreaElement>("alt");
const image = field<HTMLImageElement>("image");
const play = field<HTMLAnchorElement>("play");
const status = field("status");
const save = field<HTMLButtonElement>("save");
const buttons = [
  ...document.querySelectorAll<HTMLButtonElement>("[data-prepare]"),
];
const drafts = new Map<string, string[]>();
let current: HTMLButtonElement;
const fullText = () =>
  [caption.value.trim(), play.href].filter(Boolean).join("\n");
function update() {
  drafts.set(current.dataset.prepare!, [caption.value, alt.value]);
  field<HTMLAnchorElement>("x").href = shareXIntentUrl(fullText());
}
function choose(button: HTMLButtonElement, focus: boolean) {
  current = button;
  const key = button.dataset.prepare!;
  const card = button.closest("article")!;
  const thumbnail = card.querySelector("img")!;
  image.src = card.querySelector<HTMLAnchorElement>("a[download]")!.href;
  image.alt = thumbnail.alt;
  play.href = card.querySelector("a")!.href;
  title.textContent =
    "Prepare a post · " +
    card.querySelector("strong")!.textContent!.replace(" ↗", "");
  [caption.value, alt.value] = drafts.get(key) ?? [
    button.dataset.caption!,
    thumbnail.alt,
  ];
  field<HTMLAnchorElement>("feedback").href =
    "/share/spin?feedback=1&" +
    (key === "slots" ? "display=slots" : "preset=" + encodeURIComponent(key)) +
    "#spin-feedback";
  status.textContent = "";
  editor.hidden = false;
  update();
  if (focus) {
    history.replaceState(
      null,
      "",
      "?poster=" + encodeURIComponent(key) + "#local-wheels",
    );
    title.focus();
    editor.scrollIntoView({ block: "start" });
  }
}
caption.oninput = alt.oninput = update;
for (const button of buttons) button.onclick = () => choose(button, true);
const key = new URL(location.href).searchParams.get("poster");
const selected = buttons.find((b) => b.dataset.prepare === key);
if (selected) choose(selected, false);
save.onclick = async () => {
  const button = current;
  const text = fullText(),
    description = alt.value.trim();
  if (!description) {
    alt.focus();
    status.textContent = "Add an image description first.";
    return;
  }
  const source = {
    url: play.href,
    poster: image.src,
    version: button.dataset.version,
    sha256: button.dataset.sha,
  };
  save.disabled = true;
  status.textContent = "Checking the poster…";
  try {
    const response = await fetch(source.poster, { redirect: "error" });
    if (!response.ok) throw Error();
    const data = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    if (
      Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("") !==
      source.sha256
    )
      throw Error();
    if (current !== button) return;
    if (text !== fullText() || description !== alt.value.trim()) {
      status.textContent = "Your text changed. Save again.";
      return;
    }
    const encode = (s: string) => new TextEncoder().encode(s);
    const bytes = zip(
      new Map([
        ["poster.jpg", new Uint8Array(data)],
        ["caption.txt", encode(text)],
        ["alt.txt", encode(description)],
        ["source.json", encode(JSON.stringify(source, null, 2))],
      ]),
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([bytes], { type: "application/zip" }),
    );
    a.download = "spin-" + button.dataset.prepare + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    status.textContent = "ZIP ready. Nothing has been posted.";
  } catch {
    if (current === button)
      status.textContent =
        "Couldn’t verify the poster. Your text is still here. Try again.";
  } finally {
    save.disabled = false;
  }
};
