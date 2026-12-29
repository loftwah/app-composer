import { grid, home, validLayout } from "./project.js";

// Physical key codes keep rows stable across keyboard layouts. Each source
// owns its repeat timer so a key-up cannot release a different finger.
export function bindPads({
  root,
  capture,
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
    hit(i, v, false, 0, String(key).startsWith("m"));
    held.set(key, null);
    if (!repeat()) return;
    let next = audio.ctx.currentTime + 240 / read().bpm / read().repeat;
    const pulse = () => {
      if (!held.has(key) || !repeat()) return;
      const now = audio.ctx.currentTime;
      if (now >= next - 0.024) {
        if (now - next < 0.05)
          hit(
            i,
            v,
            false,
            Math.max(0, next - now),
            String(key).startsWith("m"),
          );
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
      if (root.open && capture(e)) return;
      if (e.code === "Escape" && root.open && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (!e.repeat) hide();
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
      const key = physicalKey(e.code);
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

export const layouts = {
  Grid: grid,
  Split: "ZXCVM,./ASDFJKL;",
  Home: home,
  Centre: "CVBNDFGHERTY3456",
  Right: "M,./JKL;UIOP7890",
  Wide: "ASDFHJKLQWERTYUI",
};

const symbols = { Semicolon: ";", Comma: ",", Period: ".", Slash: "/" };
const physicalKey = (code) => symbols[code] ?? code.replace(/^(Digit|Key)/, "");
const hint = {
  Grid: "Left hand · 1234 / QWER / ASDF / ZXCV",
  Split: "Two hands · ASDF JKL; above ZXCV M,./",
  Home: "Two hands · QWER UIOP above ASDF JKL;",
  Centre: "Middle of the keyboard · 3456 / ERTY / DFGH / CVBN",
  Right: "Right hand · 7890 / UIOP / JKL; / M,./",
  Wide: "Eight across · QWERTYUI above ASDFHJKL",
};
export function mountKeys({ el, read, apply }) {
  const picker = el("keys"),
    matrix = el("key-grid"),
    undo = el("key-undo"),
    help = el("key-help"),
    slot = el("key-slot"),
    save = el("key-save"),
    map = el("map");
  const choices = new Map(Object.entries(layouts));
  const padNo = (i) => String(i + 1).padStart(2, "0");
  let active, last, previous, current;
  const describe = () => {
    help.textContent =
      (hint[picker.value] ?? "Custom layout") +
      " · Pick a pad and press a key to assign it.";
  };
  function cancel() {
    if (active) {
      active.removeAttribute("aria-pressed");
      active = null;
      describe();
    }
  }
  function draw() {
    const keys = read().keys;
    picker.value =
      Array.from(choices).find(([, v]) => keys === v)?.[0] ?? "Custom";
    map.value = keys;
    undo.disabled = !previous;
    for (const button of matrix.children) {
      const i = +button.dataset.assign;
      button.lastElementChild.textContent = keys[i];
      button.setAttribute(
        "aria-label",
        "Pad " +
          padNo(i) +
          " · " +
          read().pads[i].name +
          " · " +
          keys[i] +
          ". Assign key",
      );
    }
    describe();
  }
  function publish(keys) {
    try {
      localStorage.setItem("spin-deck-pad-map", keys);
    } catch {}
    window.dispatchEvent(new CustomEvent("sp16-keys", { detail: keys }));
  }
  function sync() {
    const keys = read().keys;
    if (keys !== last) {
      cancel();
      if (last !== undefined || keys !== grid) publish(keys);
      last = keys;
      if (matrix.childElementCount) draw();
    }
    if (current !== read().pads && !matrix.closest("[hidden]")) {
      current = read().pads;
      draw();
    }
  }
  function change(keys) {
    if (!validLayout(keys)) {
      help.textContent =
        "Use 16 different keys. Letters, numbers and ; , . / work.";
      return;
    }
    cancel();
    if (keys !== read().keys) {
      previous = read().keys;
      apply(keys);
    } else {
      draw();
      publish(keys);
    }
  }
  function refresh() {
    picker.replaceChildren(
      ...[...choices.keys(), "Custom"].map((k) => new Option(k, k)),
    );
    save.textContent = choices.has(slot.value)
      ? "Replace " + slot.value
      : "Save layout";
    draw();
  }
  function open() {
    publish(read().keys);
    if (!matrix.childElementCount) {
      for (let n = 0; n < 16; n++) {
        const i = n ^ 12;
        const b = document.createElement("button");
        b.dataset.assign = i;
        b.innerHTML = "<span>" + padNo(i) + "</span><kbd></kbd>";
        b.onclick = () => {
          if (active === b) return cancel();
          cancel();
          b.focus({ preventScroll: true });
          active = b;
          b.setAttribute("aria-pressed", "true");
          help.textContent =
            "Pad " +
            padNo(i) +
            " · " +
            read().pads[i].name +
            ". Press a key. Used keys swap. Esc cancels.";
        };
        b.onblur = cancel;
        matrix.append(b);
      }
    }
    for (const option of slot.options) {
      try {
        const value = localStorage.getItem("sp16-layout-" + option.value);
        if (validLayout(value)) choices.set(option.value, value);
      } catch {}
    }
    refresh();
  }
  function capture(e) {
    if (
      !active ||
      e.isComposing ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.code === "Tab"
    )
      return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return true;
    if (e.code === "Escape") {
      cancel();
      return true;
    }
    const key = physicalKey(e.code);
    if (!/^[A-Z0-9;,./]$/.test(key)) {
      help.textContent =
        "Choose a letter, number or one of ; , . / · Esc cancels.";
      return true;
    }
    const i = +active.dataset.assign,
      keys = [...read().keys],
      j = keys.indexOf(key);
    if (j >= 0) keys[j] = keys[i];
    keys[i] = key;
    change(keys.join(""));
    help.textContent =
      "Pad " +
      padNo(i) +
      " · " +
      key +
      (j >= 0 && j !== i ? " swapped with pad " + padNo(j) : "") +
      ". Play to try it.";
    return true;
  }
  picker.onchange = () => {
    if (picker.value === "Custom") {
      picker.value =
        Array.from(choices).find(([, v]) => read().keys === v)?.[0] ?? "Custom";
      matrix.querySelector('[data-assign="0"]').focus();
      help.textContent =
        "Choose a pad to change, then press a key. Used keys swap.";
      return;
    }
    change(choices.get(picker.value));
  };
  slot.onchange = refresh;
  save.onclick = () => {
    try {
      localStorage.setItem("sp16-layout-" + slot.value, read().keys);
      choices.set(slot.value, read().keys);
      refresh();
      picker.value = slot.value;
      help.textContent = slot.value + " saved on this device.";
    } catch {
      help.textContent =
        "Storage unavailable. Export your project to keep these keys.";
    }
  };
  undo.onclick = () => change(previous);
  el("key-apply").onclick = () => change(map.value.toUpperCase());
  return { open, cancel, capture, sync };
}
