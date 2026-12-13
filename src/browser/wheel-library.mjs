import { validateSpinConfig, spinChoiceLimit } from "../lib/spin-protocol.mjs";
import { spinOrigin } from "../lib/spin-site.mjs";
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
  const panel = dialog.querySelector("[data-mix-panel]");
  const mode = dialog.querySelector("[data-mix]");
  const question = panel.querySelector("input");
  const picks = panel.querySelector("[data-mix-picks]");
  const use = panel.querySelector("[data-mix-use]");
  const reset = panel.querySelector("[data-mix-reset]");
  const selection = new Map();
  const key = (value) => value.normalize("NFC").toLowerCase();
  const config = () =>
    validateSpinConfig({
      question: question.value.trim() || question.placeholder,
      entries: [...selection.values()],
      bestOf: Number(root.querySelector('[name="bestOf"]').value),
    });
  function updatePicks() {
    const count = selection.size;
    use.textContent =
      count < 2 ? "Pick at least two" : "Use " + count + " choices";
    use.disabled = !config();
    reset.disabled = !count && !question.value;
    picks.replaceChildren(
      ...Array.from(selection, ([id, label], i) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.textContent = label + " ×";
        chip.setAttribute("aria-label", "Remove " + label);
        chip.onclick = () => {
          selection.delete(id);
          updatePicks();
          (picks.children[Math.min(i, selection.size - 1)] ?? question).focus();
        };
        return chip;
      }),
    );
    results.querySelectorAll("[data-choice]").forEach((button) => {
      const chosen = selection.has(key(button.dataset.choice));
      button.setAttribute("aria-pressed", String(chosen));
      button.textContent = (chosen ? "✓ " : "") + button.dataset.choice;
      button.disabled = !chosen && count >= spinChoiceLimit;
    });
    if (!panel.hidden && results.childElementCount)
      dialog.querySelector("output").textContent =
        count === spinChoiceLimit
          ? "32 choices. Remove one to add another."
          : count + " of " + spinChoiceLimit + " selected";
  }
  function groupFor(wheel) {
    const group = document.createElement("div");
    group.className = "mix-group";
    const heading = document.createElement("strong");
    heading.textContent = wheel.label;
    group.append(heading);
    for (const label of wheel.entries) {
      const option = document.createElement("button");
      option.type = "button";
      option.dataset.choice = label;
      option.onclick = () => {
        const id = key(label);
        if (selection.has(id)) selection.delete(id);
        else if (selection.size < spinChoiceLimit) selection.set(id, label);
        updatePicks();
        picks.scrollLeft = picks.scrollWidth;
      };
      group.append(option);
    }
    return group;
  }
  mode.onclick = () => {
    panel.hidden = !panel.hidden;
    mode.setAttribute("aria-pressed", String(!panel.hidden));
    render();
  };
  reset.onclick = () => {
    selection.clear();
    question.value = "";
    render();
  };
  question.oninput = updatePicks;
  use.onclick = () => {
    const wheel = config();
    if (!wheel) return;
    dialog.close();
    if (root.querySelector("[data-setup]").hidden) {
      location.assign(
        spinOrigin +
          "/#" +
          new URLSearchParams({ wheel: JSON.stringify(wheel) }),
      );
    } else {
      trigger.dispatchEvent(new CustomEvent("wheelmix", { detail: wheel }));
    }
  };
  function render() {
    const matches = findWheels(search.value, category.value);
    dialog.querySelector("output").textContent = matches.length
      ? matches.length + (matches.length === 1 ? " wheel" : " wheels")
      : "No wheels found. Try a different choice or clear the filters.";
    results.replaceChildren(
      ...matches.map((wheel) => {
        if (!panel.hidden) return groupFor(wheel);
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
    if (!panel.hidden) updatePicks();
    results.scrollTop = 0;
  }
  search.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") results.querySelector("button")?.focus();
    if (
      event.key === "Enter" &&
      panel.hidden &&
      results.childElementCount === 1
    )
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
