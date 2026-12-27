import { encode, fresh } from "./project.js";
import { kits, presets } from "./library.js";
import { beatCard } from "./card.js";

export function sharePanel({ el, read, skins, msg, download }) {
  const format = el("format"),
    preview = el("cover"),
    info = el("link-info");
  for (const value of ["Square", "Story", "Wide"])
    format.add(new Option(value, value.toLowerCase()));
  const choices = el("scope").querySelectorAll("button");
  let scope = "kit",
    renderedKit,
    card,
    version = 0,
    cached;
  const route = () => {
    const url = new URL(
      location.hostname === "composer.loftwah.com" ||
        location.hostname === "maestro.loftwah.com"
        ? "https://spin.loftwah.com/"
        : location.origin +
            (location.pathname.startsWith("/spin") ? "/spin" : "/"),
    );
    url.searchParams.set("sp16", "1");
    url.searchParams.set("skin", skins.current().slug);
    return url;
  };
  function prepare() {
    const p = read(),
      url = route();
    if (scope !== "beat") {
      const kit = scope === "kit" ? kits[p.kit].name : null;
      if (kit) url.searchParams.set("kit", p.kit);
      const title =
        "SP-16 · " + skins.current().name + (kit ? " · " + kit : "");
      return { url: url.href, title, text: title + "\nPlay it in Spin", kit };
    }
    const signature = url.href + JSON.stringify(p);
    if (cached?.signature === signature) return cached;
    const local = [...p.pads, ...(p.bank || [])].some((d) =>
      d.id.startsWith("user-"),
    );
    const title = "SP-16 · " + presets[p.preset].name;
    const text =
      title +
      " · " +
      p.bpm +
      " BPM · " +
      skins.current().name +
      "\nPlay it in Spin";
    cached = { signature, local, title, text };
    const item = cached;
    if (JSON.stringify(fresh(p.preset)) === JSON.stringify(p)) {
      url.searchParams.set("groove", p.preset);
      item.url = url.href;
    } else {
      item.ready = encode(p)
        .then((code) => {
          url.hash = "beat=" + code;
          item.url = url.href;
        })
        .catch(() => {
          item.error =
            "Beat too large for a link. Export a project from My beats.";
        });
    }
    return item;
  }
  function clear() {
    version++;
    card = null;
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.removeAttribute("src");
    preview.hidden = true;
  }
  function open(next = "kit") {
    scope = next;
    for (const b of choices)
      b.setAttribute("aria-pressed", String(b.dataset.scope === scope));
    return render();
  }
  for (const b of choices) b.onclick = () => open(b.dataset.scope).catch(msg);
  async function render() {
    clear();
    const id = version;
    el("dimensions").textContent = {
      square: "1080 × 1080",
      story: "1080 × 1920",
      wide: "1200 × 630",
    }[format.value];
    const item = prepare();
    renderedKit = read().kit;
    info.textContent =
      scope === "skin"
        ? skins.current().name + " only. Keeps the player’s kit and beat."
        : scope === "kit"
          ? item.kit +
            " factory kit + " +
            skins.current().name +
            ". No beat, mix or pad edits."
          : item.local
            ? "The link includes your skin, kit, mix and sequence. Local sample pads will be silent."
            : "The link opens your skin, kit, mix, patterns and song order.";
    beatCard(
      scope === "beat" ? structuredClone(read()) : null,
      skins.current(),
      format.value,
      item.kit,
    )
      .then((blob) => {
        if (version !== id) return;
        card = blob;
        preview.src = URL.createObjectURL(blob);
        preview.hidden = false;
      })
      .catch(() => {
        if (version === id)
          msg("Couldn’t draw the cover. You can still share the beat.");
      });
    await item.ready;
    if (version !== id) return;
    if (item.error) info.textContent = item.error;
    else if (item.url.length > 2000)
      info.textContent += " Long link. Some apps may trim it.";
  }
  format.onchange = () => render().catch(msg);
  function refresh() {
    if (scope !== "skin" && renderedKit !== read().kit) render().catch(msg);
  }
  async function send(action) {
    const item = prepare();
    const image = action === "poster" || action === "sendCard";
    if (image) {
      if (!card) return msg("Wait for the image preview.");
      const file = new File([card], "SP-16-" + format.value + ".png", {
        type: "image/png",
      });
      if (action === "sendCard" && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: item.title });
          return;
        } catch (e) {
          if (e.name === "AbortError") return;
        }
      }
      download(card, "png", format.value, "SP-16");
      if (action === "sendCard")
        msg("Image sharing unavailable. Saved a PNG instead.");
      return;
    }
    if (!item.url) await item.ready;
    if (item.error) return msg(item.error);
    if (action === "native" && navigator.share) {
      try {
        await navigator.share({
          title: item.title,
          text: item.text,
          url: item.url,
        });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    const text = action === "caption" ? item.text + "\n" + item.url : item.url;
    try {
      await navigator.clipboard.writeText(text);
      msg(
        (action === "caption"
          ? "Caption and link copied"
          : action === "native"
            ? "Sharing unavailable. Link copied"
            : scope === "beat"
              ? "Beat link copied"
              : scope === "kit"
                ? "Kit and skin link copied"
                : "Skin link copied") +
          (item.local ? " · Local pads will be silent" : ""),
      );
    } catch {
      prompt("Copy link", text);
    }
  }
  return { open, send, clear, refresh };
}
