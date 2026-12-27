// Physical key codes keep rows stable across keyboard layouts. Each source
// owns its repeat timer so a key-up cannot release a different finger.
export function bindPads({
  root,
  pads,
  read,
  audio,
  hit,
  guard,
  select,
  importFiles,
  repeat,
  latch,
  endPaint,
  execute,
  hide,
  fx,
  changed,
}) {
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const held = new Map();
  function release(key) {
    if (key === undefined) {
      for (const k of held.keys()) release(k);
      return;
    }
    clearTimeout(held.get(key));
    held.delete(key);
  }
  function press(i, key, v) {
    if (held.has(key)) return;
    hit(i, v);
    held.set(key, null);
    if (!repeat()) return;
    let next = audio.ctx.currentTime + 240 / read().bpm / read().repeat;
    const pulse = () => {
      if (!held.has(key) || !repeat()) return;
      const now = audio.ctx.currentTime;
      if (now >= next - 0.024) {
        if (now - next < 0.05) hit(i, v, false, Math.max(0, next - now));
        next = Math.max(next, now - 0.05) + 240 / read().bpm / read().repeat;
      }
      held.set(key, setTimeout(pulse, clamp((next - now) * 1000 - 22, 5, 80)));
    };
    pulse();
  }
  for (const [i, b] of pads.entries()) {
    b.onpointerdown = (e) => {
      if (e.button === 0) {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        press(i, e.pointerId, e.shiftKey ? 0.42 : 1);
      }
    };
    b.onclick = (e) => {
      if (!e.detail) hit(i);
    };
    b.ondragover = (e) => e.preventDefault();
    b.ondrop = guard((e) => {
      e.preventDefault();
      select(i);
      return importFiles(e.dataTransfer.files);
    });
  }
  window.addEventListener("blur", () => {
    release();
    if (!latch()) fx("clean");
  });
  window.addEventListener("keyup", (e) => release(e.code));
  for (const type of ["pointerup", "pointercancel"])
    window.addEventListener(type, (e) => {
      release(e.pointerId);
      endPaint();
    });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape" && e.shiftKey && !e.isComposing) {
        e.preventDefault();
        execute({ action: "panic" });
        return;
      }
      if (e.code === "Escape" && root.open && !e.shiftKey) {
        hide();
        return;
      }
      if (
        !root.open ||
        e.isComposing ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.target.closest(
          "textarea,select,input:not([type=range]),[contenteditable]",
        )
      )
        return;
      const key = e.code.replace(/^(Digit|Key)/, "").replace("Semicolon", ";");
      const i = key.length === 1 ? read().keys.indexOf(key) : -1;
      if (i >= 0) {
        e.preventDefault();
        if (!e.repeat) press(i, e.code, e.shiftKey ? 0.42 : 1);
      } else if (["BracketLeft", "BracketRight"].includes(e.code)) {
        read().bpm = clamp(
          read().bpm +
            (e.code === "BracketLeft" ? -1 : 1) * (e.shiftKey ? 5 : 1),
          40,
          240,
        );
        changed();
      } else if (
        e.code === "Space" &&
        !e.repeat &&
        !e.target.closest("button")
      ) {
        e.preventDefault();
        execute({ action: audio.playing ? "stop" : "play" });
      }
    },
    true,
  );
  return { release, press };
}
