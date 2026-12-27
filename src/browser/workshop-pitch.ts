import { ideas, plan } from "../lib/workshop-projects";
import { presets, specVersion, validText, validateSpec } from "../lib/spec.mjs";
import { selectedSources } from "../lib/app-settings.mjs";
import { projectDirectionVersion } from "../lib/project-direction.mjs";
export function mountPitch(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(s: string) =>
    root.querySelector<T>(s)!;
  const form = get<HTMLFormElement>("form"),
    examples = get<HTMLSelectElement>("details select");
  const field = (key: string) =>
    form.elements.namedItem(key) as HTMLInputElement;
  const brief = get("#brief"),
    status = get("[role=status]"),
    copy = get<HTMLTextAreaElement>("#brief textarea");
  let version = 0;
  function clear() {
    version++;
    brief.hidden = true;
    status.textContent = "";
    copy.hidden = true;
    copy.value = "";
  }
  function useExample() {
    clear();
    const [title, people, offer, test, preset] = ideas[examples.selectedIndex];
    for (const [key, value] of Object.entries({
      title,
      people,
      offer,
      test,
      preset,
      plan: "",
    }))
      field(key).value = value;
  }
  useExample();
  if (location.hash === "#plan") {
    try {
      const { id, mode, units } = JSON.parse(
        sessionStorage.getItem("pitch-plan-v1") || "null",
      );
      if (id !== examples.value) throw Error();
      field("plan").value = plan(mode, units);
    } catch {
      status.textContent =
        "The plan was unavailable. You can still add your own budget.";
    }
  }
  // Keep each history entry separate so a fresh challenge starts blank.
  const draftId = history.state?.pitchId || crypto.randomUUID();
  history.replaceState({ ...history.state, pitchId: draftId }, "");
  const key = "startup-draft-v1:" + draftId;
  const names = ["title", "people", "offer", "test", "plan", "preset"];
  let restorePreview = false;
  function storeDraft(preview: boolean) {
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          preview,
          example: examples.value,
          fields: Object.fromEntries(new FormData(form)),
        }),
      );
    } catch {
      status.textContent =
        "Tab storage is unavailable. Download your brief before leaving.";
    }
  }
  function remember() {
    clear();
    storeDraft(false);
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "null");
    if (
      saved &&
      ideas[saved.example as number] &&
      names.every(
        (n) =>
          typeof saved.fields[n] === "string" &&
          (n === "preset"
            ? ["guestbook", "composition", "showcase"].includes(saved.fields[n])
            : saved.fields[n].length <= field(n).maxLength),
      )
    ) {
      restorePreview = saved.preview === true;
      examples.value = saved.example;
      for (const name of names) field(name).value = saved.fields[name];
      status.textContent = "Draft restored from this tab.";
    }
  } catch {
    status.textContent =
      "This tab couldn’t restore a draft. Download your brief before leaving.";
  }
  get("#replace").onclick = () => {
    useExample();
    remember();
    get<HTMLDetailsElement>("details").open = false;
    field("title").focus();
  };
  form.oninput = remember;
  form.onchange = remember;
  const download = (name: string, text: string, type: string) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    clear();
    try {
      const read = (key: string) => {
        const el = field(key),
          value = validText(el.value, el.maxLength, key).replace(/\s+/g, " ");
        if (!value && el.required) {
          el.focus();
          throw Error("Fill in the highlighted field before continuing.");
        }
        return value;
      };
      const title = read("title"),
        people = read("people"),
        offer = read("offer"),
        test = read("test"),
        budget = read("plan");
      const preset = field("preset").value as keyof typeof presets;
      const starter =
        get<HTMLSelectElement>("form select").selectedOptions[0].text;
      const candidate = validateSpec({
        version: specVersion,
        preset,
        sources: selectedSources(presets[preset].apps),
        config: {
          title,
          intro: people + ". " + offer,
          theme: "daylight",
          layout: "editorial",
        },
        privacy: "review-first",
        deployment: { mode: "preview" },
        projectDirection: {
          version: projectDirectionVersion,
          voice:
            "Write for " + people + ". Use the words they use for the task.",
          references: [
            {
              source: "Five-Minute Startup",
              status: "selected",
              decision: "First test · " + test,
            },
            ...(budget
              ? [
                  {
                    source: "Project assumptions",
                    status: "exploratory",
                    decision: budget,
                  },
                ]
              : []),
          ],
        },
      });
      const text = [
        "# " + title,
        "## Who it helps",
        people,
        "## First offer",
        offer,
        "## First test",
        test,
        ...(budget ? ["## Assumptions", budget] : []),
        "## Starter",
        starter,
        "Prepare a local preview. Ask before publishing or spending anything.",
      ].join("\n\n");
      const json = JSON.stringify(candidate, null, 2);
      get("pre").textContent = text;
      get("#save").onclick = () =>
        download("project-brief.md", text, "text/markdown");
      get("#spec").onclick = () =>
        download("app-composer-spec.json", json, "application/json");
      get("#load").onclick = () => {
        try {
          sessionStorage.setItem("startup-spec-v1", json);
          location.assign("/init?start=five-minute-startup");
        } catch {
          status.textContent =
            "This browser blocked storage. Download the spec and import it in Init.";
        }
      };
      get("#copy").onclick = async () => {
        const attempt = version;
        try {
          await navigator.clipboard.writeText(text);
          if (version === attempt) status.textContent = "Brief copied.";
        } catch {
          if (version === attempt) {
            copy.value = text;
            copy.hidden = false;
            copy.focus();
            copy.select();
            status.textContent = "Copy the selected brief.";
          }
        }
      };
      storeDraft(true);
      brief.hidden = false;
      get("#brief h2").focus();
    } catch (error) {
      status.textContent =
        error instanceof Error ? error.message : "Check the project details.";
    }
  };
  if (restorePreview) form.requestSubmit();
}
