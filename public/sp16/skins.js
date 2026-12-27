// Stable slugs keep links independent of the order of the picker.
export const skins = [
  ["broadcast", "Broadcast", "#323437", "#8dfaf2"],
  ["silver", "Silver", "#555a62", "#ffc658"],
  ["industrial", "Industrial", "#50555b", "#fb947e"],
  ["protektahz", "Protektahz", "#142939", "#ffbc58"],
  ["beatsmiff", "Loftwah The Beatsmiff", "#311b17", "#ff9051"],
  ["jr-69", "JR. 69 Records", "#33161c", "#ff8682"],
  ["optimystic", "OptiMystic", "#23173e", "#74f5ff"],
  ["shake-down", "Shake Down Records", "#24231b", "#ffdf37"],
  ["green", "Green Room", "#0b2c23", "#adff5e"],
  ["denver", "Denver Nuggets", "#0c1f42", "#ffcc45"],
  ["portal", "Rick and Morty", "#1b1647", "#aaff45"],
  ["shiit", "SHIIT", "#211114", "#7cffb2"],
].map(([slug, name, base, accent], i) => ({
  slug,
  name,
  base,
  accent,
  index: i < 3 ? -1 : i - 3,
}));

export function mountSkins(root, el, store, msg) {
  const picker = el("finish"),
    gallery = el("wraps");
  let active = skins[0];
  const title = root.querySelector(".sp-head small");
  const original = title.textContent;
  picker.replaceChildren(...skins.map((s) => new Option(s.name, s.name)));
  function paint(s) {
    active = s;
    picker.value = s.name;
    root.dataset.finish = s.name;
    root.toggleAttribute("data-wrap", s.index >= 0);
    root.style.setProperty("--wrap", "url(/sp16/skin-" + s.index + ".webp)");
    root.style.setProperty("--vinyl", s.base);
    root.style.setProperty("--edge", s.accent);
    title.textContent = s.slug === "shiit" ? "SHIIT · fungi.computer" : s.index >= 0 ? s.name : original;
    for (const [i, b] of [...gallery.children].entries())
      b.setAttribute("aria-pressed", String(s === skins[i]));
    window.dispatchEvent(new CustomEvent("sp16-skin", { detail: s.index }));
  }
  function choose(s) {
    paint(s);
    const url = new URL(location.href);
    if (url.searchParams.has("skin")) {
      url.searchParams.set("skin", s.slug);
      window.history.replaceState(window.history.state, "", url);
    }
    store("finish", s.name).catch(msg);
    try {
      localStorage.setItem("spin-deck-skin", String(s.index));
    } catch {}
  }
  picker.onchange = () => choose(skins[picker.selectedIndex]);
  function open() {
    if (gallery.childElementCount) return;
    for (const skin of skins) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = skin.name;
      b.style.setProperty("--swatch", skin.accent);
      const artwork =
        skin.index >= 0 ? "skin-" + skin.index + ".webp" : "finishes.webp";
      b.style.backgroundImage =
        "linear-gradient(0deg,#080c14 0%,#080c1499 35%,transparent 72%),url(/sp16/" +
        artwork +
        ")";
      if (skin.index < 0) {
        // The factory triptych runs Silver, Broadcast, Industrial.
        const x = { silver: 0, broadcast: 50, industrial: 100 }[skin.slug];
        b.style.backgroundSize = "100% 100%, 300% auto";
        b.style.backgroundPosition = "center, " + x + "% 30%";
      }
      b.setAttribute("aria-pressed", String(skin === active));
      b.onclick = () => choose(skin);
      gallery.append(b);
    }
  }
  return {
    open,
    current: () => active,
    restore(name, slug) {
      paint(
        skins.find((s) => s.slug === slug) ??
          skins.find((s) => s.name === name) ??
          skins[0],
      );
    },
  };
}
