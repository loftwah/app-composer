import { packArtwork } from '../lib/spin-dining.mjs';
import { validateSpinConfig, spinChoiceLimit } from "../lib/spin-protocol.mjs";
import { spinTemplate } from "../lib/spin-display.mjs";
import { findWheels, matchingQuestion } from "../lib/spin-presets.mjs";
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
          ? spinChoiceLimit + " choices. Remove one to add another."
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
      location.assign(spinTemplate(wheel,root.dataset.display==="slots"));
    } else {
      trigger.dispatchEvent(new CustomEvent("wheelmix", { detail: wheel }));
    }
  };
  function render() {
    const matches = findWheels(search.value, category.value);
    dialog.querySelector("output").textContent = matches.length
      ? matches.length + (matches.length === 1 ? " pack" : " packs")
      : "No packs found. Try a different choice or clear the filters.";
    dialog.querySelector('[data-surprise]').disabled=!matches.length || !panel.hidden;
    results.replaceChildren(
      ...matches.map((wheel) => {
        if (!panel.hidden) return groupFor(wheel);
        const button = document.createElement("button");
        button.type = "button";
        const heading = document.createElement("strong");
        button.dataset.id=wheel.id;
        heading.textContent = wheel.label;
        const entries = document.createElement("span");
        const question=matchingQuestion(wheel,search.value);
        entries.textContent=question===wheel.question
          ? wheel.entries.slice(0,6).join(' · ')+(wheel.entries.length>6?' …':'')
          : question;
        const count = document.createElement("small");
        count.textContent = wheel.entries.length + " choices";
        const cover=new Image(420,221);
        cover.loading='lazy';
        cover.alt='';
        cover.src=packArtwork(wheel.id,true);
        button.append(cover, heading, count, entries);
        button.onclick = () => {
          dialog.close();
          picker.value = wheel.id;
          picker.dispatchEvent(new CustomEvent("change", { bubbles: true,detail:{question} }));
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
  root.querySelector('[data-all-packs]').onclick=()=>trigger.click();
  root.querySelector('[data-travel]').onclick=()=>{
    category.value='Travel';
    search.value='';
    panel.hidden=true;
    mode.setAttribute('aria-pressed','false');
    trigger.click();
  };
  root.querySelector('[data-jump-packs]').onclick=()=>{
    category.value=search.value='';
    panel.hidden=true;
    mode.setAttribute('aria-pressed','false');
    trigger.click();
  };
  dialog.querySelector('[data-surprise]').onclick=()=>{
    const matches=[...results.querySelectorAll('button:not([data-choice])')];
    const pool=matches.length>1?matches.filter(button=>button.dataset.id!==new URL(location.href).searchParams.get('preset')):matches;
    pool[Math.floor(Math.random()*pool.length)]?.click();
  };
  trigger.onclick = () => {
    render();
    dialog.showModal();
    if(matchMedia("(pointer:fine)").matches)search.focus();else dialog.querySelector("form button").focus();
  };
  picker.parentElement.hidden = true;
  trigger.hidden = false;
}
