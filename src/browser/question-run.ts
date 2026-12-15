import {
  readQuestionRun,
  runFileLimit,
  twentyOneAnswered,
  type QuestionRun,
} from "../lib/twenty-one-questions.ts";

/** The file picker stages a private run. Only a second, explicit action can
 * replace the current run and prompt editor. Any newer edit cancels the read. */
export function questionFiles(
  root: HTMLElement,
  snapshot: () => QuestionRun,
  restore: (run: QuestionRun) => void,
) {
  const save = root.querySelector<HTMLButtonElement>("[data-tq-save-run]")!;
  const input = root.querySelector<HTMLInputElement>("[data-tq-open-run]")!;
  const status = root.querySelector<HTMLElement>("[data-tq-run-status]")!;
  const actions = root.querySelector<HTMLElement>("[data-tq-replace]")!;
  let staged: QuestionRun | null = null;
  let revision = 0;
  function retire() {
    revision++;
    staged = null;
    actions.hidden = true;
    status.textContent = "";
  }
  save.onclick = () => {
    retire();
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(snapshot())], { type: "application/json" }),
    );
    try {
      link.href = url;
      link.download = "21-questions-private.json";
      link.click();
      status.textContent = "Open this file here to resume on another device.";
    } catch {
      status.textContent = "Download failed. Keep this tab open and try again.";
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    retire();
    const id = revision;
    status.textContent = "Checking your draft…";
    try {
      const run =
        file.size <= runFileLimit ? readQuestionRun(await file.text()) : null;
      if (id !== revision) return;
      if (!run) {
        status.textContent =
          "Choose a private 21 Questions draft under 24 KB. Prompt files open in the question editor. Your answers are unchanged.";
        return;
      }
      staged = run;
      status.textContent = `Resume at question ${run.current + 1} with ${twentyOneAnswered(run.answers)} answered? This replaces your answers and any edits to the questions.`;
      actions.hidden = false;
    } catch {
      if (id === revision)
        status.textContent =
          "Couldn’t open this file. Your answers are unchanged.";
    }
  };
  root.querySelector<HTMLButtonElement>("[data-tq-cancel]")!.onclick = () => {
    retire();
    input.focus();
  };
  root.querySelector<HTMLButtonElement>("[data-tq-restore]")!.onclick = () => {
    const run = staged;
    retire();
    if (run) restore(run);
  };
  return {
    retire,
    activate() {
      input.disabled = save.disabled = false;
    },
  };
}
