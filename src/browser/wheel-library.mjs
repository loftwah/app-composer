import { findWheels } from "../lib/spin-presets.mjs";
import { spinSectorColours, turn } from "./spin-wheel.mjs";

function preview(count) {
  const disc = document.createElement("canvas");
  disc.width = disc.height = 96;
  disc.setAttribute("aria-hidden", "true");
  const ctx = disc.getContext("2d");
  const angle = turn / count;
  ctx.translate(48, 48);
  ctx.rotate(-turn / 4 - angle / 2);
  ctx.strokeStyle = "#190f34";
  ctx.lineWidth = 2;
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 45, i * angle, (i + 1) * angle);
    ctx.closePath();
    ctx.fillStyle = spinSectorColours[i % spinSectorColours.length];
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, turn);
  ctx.fillStyle = "white";
  ctx.fill();
  ctx.stroke();
  return disc;
}

export function mountLibrary(root) {
  const dialog = root.querySelector("[data-library]");
  const picker = root.querySelector("[data-preset-picker]");
  const trigger = root.querySelector("[data-browse-wheels]");
  const search = dialog.querySelector("input");
  const category = dialog.querySelector("select");
  const results = dialog.querySelector("section");
  function render() {
    const matches = findWheels(search.value, category.value);
    dialog.querySelector("output").textContent = matches.length
      ? matches.length + (matches.length === 1 ? " wheel" : " wheels")
      : "No wheels found. Try a different choice or clear the filters.";
    results.replaceChildren(
      ...matches.map((wheel) => {
        const button = document.createElement("button");
        button.type = "button";
        const heading = document.createElement("strong");
        heading.textContent = wheel.label;
        const entries = document.createElement("span");
        entries.textContent = wheel.entries.join(" · ");
        const count = document.createElement("small");
        count.textContent = wheel.entries.length + " choices";
        button.append(preview(wheel.entries.length), heading, count, entries);
        button.onclick = () => {
          dialog.close();
          picker.value = wheel.id;
          picker.dispatchEvent(new Event("change", { bubbles: true }));
        };
        return button;
      }),
    );
    results.scrollTop = 0;
  }
  search.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") results.firstElementChild?.focus();
    if (event.key === "Enter" && results.childElementCount === 1)
      results.firstElementChild.click();
  };
  search.oninput = category.onchange = render;
  dialog.querySelector("[data-library-clear]").onclick = () => {
    category.value = search.value = "";
    render();
    search.focus();
  };
  trigger.onclick = () => {
    render();
    dialog.showModal();
    search.focus();
  };
  picker.parentElement.hidden = true;
  trigger.hidden = false;
}
