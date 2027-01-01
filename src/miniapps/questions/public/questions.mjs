import {
  blank,
  contribute,
  defaults,
  moderate,
  ownerView,
  publicView,
  remix,
  roomPattern,
  settings,
} from "./model.mjs";

const origin = "https://composer.loftwah.com";
const mark = new URL("./mark.svg", import.meta.url).href;
/**
 * @typedef {import("./model.mjs").Config} Config
 * @typedef {ReturnType<typeof ownerView>} Desk
 * @typedef {ReturnType<typeof publicView>} Audience
 * @typedef {Record<string, unknown>} Command
 * @typedef {Node | string | null} Child
 * @typedef {{save: (command: Command, revision: number) => Promise<Desk>, refresh: () => Promise<Desk>, href?: string | null, featureHref?: string | null, local?: boolean, leave?: (() => void) | null}} OwnerOptions
 */

/** @param {unknown} error */
const messageFor = (error) =>
  error instanceof Error ? error.message : "Check the request and try again.";

/**
 * @template {keyof HTMLElementTagNameMap} Tag
 * @param {Tag} name
 * @param {Record<string, string | number | null>} [props]
 * @param {...(Child | Child[])} children
 */
const el = (name, props, ...children) => {
  const element = document.createElement(name);
  for (const [key, value] of Object.entries(props || {})) {
    if (value != null) element.setAttribute(key, String(value));
  }
  element.append(...children.flat().filter((child) => child != null));
  return element;
};
/** @param {...Child} parts */
const text = (...parts) => el("p", {}, ...parts);
/** @param {string} title @param {(event: MouseEvent) => void} fn */
const btn = (title, fn, kind = "quiet") => {
  const button = el("button", { type: "button", class: kind }, title);
  button.addEventListener("click", fn);
  return button;
};
/** @param {string} name @param {string} href */
const link = (name, href) => el("a", { href, rel: "noreferrer" }, name);
/** @param {...Child} children */
const actions = (...children) => el("div", { class: "q-actions" }, ...children);
/** @param {HTMLTextAreaElement} field */
function writingSpace(field) {
  const capacity = el("meter", {
    min: 0,
    max: field.maxLength,
    "aria-label": "Characters used",
  });
  const count = el("small");
  function update() {
    capacity.value = field.value.length;
    count.textContent = field.value.length + " / " + field.maxLength;
  }
  field.addEventListener("input", update);
  update();
  return el("div", { class: "q-capacity" }, capacity, count);
}
const notice = () => el("p", { role: "status", class: "q-status" });
/** @param {string} label @param {string} name @param {string} value @param {number} maxlength */
const input = (label, name, value, maxlength) =>
  el("label", {}, label, el("input", { name, value, maxlength, required: "" }));
/** @param {string} label @param {string} name @param {string | number} current @param {Record<string, string>} options */
const select = (label, name, current, options) =>
  el(
    "label",
    {},
    label,
    el(
      "select",
      { name },
      Object.entries(options).map(([value, title]) =>
        el(
          "option",
          { value, selected: value === String(current) ? "" : null },
          title,
        ),
      ),
    ),
  );
/** @param {string} label @param {string} name */
const tick = (label, name, on = false, required = false) =>
  el(
    "label",
    { class: "q-check" },
    el("input", {
      type: "checkbox",
      name,
      checked: on ? "" : null,
      required: required ? "" : null,
    }),
    label,
  );
/** @param {string} label */
const tag = (label) => el("span", { class: "q-tag" }, label);
/** @param {HTMLElement} root @param {Config} config @param {string} label */
function shell(root, config, label) {
  root.className = "questions q-" + config.theme + " q-" + config.layout;
  root.replaceChildren(
    el(
      "header",
      {},
      el("img", { src: mark, width: 42, height: 42, alt: "" }),
      el("strong", {}, "Questions"),
      tag(label),
    ),
  );
}
/** @param {Config} config */
function hero(config) {
  return el(
    "div",
    { class: "q-hero" },
    el(
      "div",
      {},
      el("span", {}, config.topic),
      el("h1", {}, config.title),
      text(config.intro),
    ),
    el(
      "div",
      { class: "q-art", "aria-hidden": "true" },
      el("b", {}, "?"),
      el("i", {}, "!"),
    ),
  );
}
/** @param {string} label @param {string} value */
function copy(label, value) {
  return btn(label, async (event) => {
    const button = event.currentTarget;
    if (!(button instanceof HTMLButtonElement)) return;
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = "Copied";
    } catch {
      prompt("Copy this text", value);
    }
  });
}
/** @param {Config} config */
function download(config) {
  const blob = new Blob(
    [JSON.stringify({ schema: "questions.remix/v1", config }, null, 2)],
    { type: "application/json" },
  );
  const a = link("Save", URL.createObjectURL(blob));
  a.download = "questions-remix.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
/** @param {Desk} room @param {(command: Command) => void} save */
function configForm(room, save, local = false) {
  const { config: c } = room;
  const result = notice();
  const form = el(
    "form",
    { class: "q-panel" },
    el("h2", {}, "Room settings"),
    input("Room title", "title", c.title, 64),
    input("Topic", "topic", c.topic, 36),
    input("Prompt", "intro", c.intro, 180),
    input("House rules", "rules", c.rules, 160),
    el(
      "div",
      { class: "q-grid" },
      select("Theme", "theme", c.theme, {
        iris: "Iris",
        tide: "Tide",
        ink: "Night",
      }),
      select("Answer layout", "layout", c.layout, {
        conversation: "Conversation",
        compact: "Compact",
      }),
      select("Question length", "limit", c.limit, {
        80: "80 characters",
        160: "160 characters",
        240: "240 characters",
      }),
      select("Names", "identity", c.identity, {
        anonymous: "Anonymous only",
        optional: "Optional alias",
        alias: "Require a public alias",
      }),
    ),
    text("Text replies only. Video and uploads are off."),
    tick(
      local ? "Show the sample room" : "Make the room public",
      "visible",
      room.visible,
    ),
    tick("Accept new questions", "accepting", room.accepting),
    text(
      "Making the room private hides all replies and clears features. Review each answer before publishing it again.",
    ),
    result,
  );
  const visibility = form.elements.namedItem("visible");
  const intake = form.elements.namedItem("accepting");
  if (
    !(visibility instanceof HTMLInputElement) ||
    !(intake instanceof HTMLInputElement)
  )
    throw Error("Missing room controls");
  const values = () => {
    const v = Object.fromEntries(new FormData(form));
    return settings({
      title: v.title,
      topic: v.topic,
      intro: v.intro,
      rules: v.rules,
      theme: v.theme,
      layout: v.layout,
      limit: Number(v.limit),
      identity: v.identity,
      video: false,
    });
  };
  const picker = el("input", { type: "file", accept: ".json", hidden: "" });
  picker.onchange = async () => {
    const file = picker.files?.[0];
    if (!file) return;
    try {
      if (file.size > 4096) throw Error("Choose a remix under 4 KB.");
      const config = remix(JSON.parse(await file.text()));
      for (const [key, value] of Object.entries(config)) {
        const field = form.elements.namedItem(key);
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLSelectElement
        )
          field.value = String(value);
      }
      result.textContent =
        "Settings loaded for review. Visibility and submissions are unchanged.";
    } catch {
      result.textContent =
        "This file isn’t a supported remix. Your settings are unchanged.";
    }
    picker.value = "";
  };
  form.append(
    picker,
    actions(
      el("button", { type: "submit", class: "primary" }, "Save room"),
      btn("Export remix", () => {
        try {
          download(values());
        } catch (e) {
          result.textContent = messageFor(e);
        }
      }),
      btn("Load remix", () => picker.click()),
    ),
  );
  form.onchange = () => {
    if (!visibility.checked) intake.checked = false;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      const config = values(),
        visible = visibility.checked,
        accepting = intake.checked;
      if (accepting && !visible)
        throw Error("Make the room public before accepting questions.");
      if (
        !local &&
        !confirm(
          visible
            ? accepting
              ? "Make this room public and accept moderated questions?"
              : "Show the room and published answers, with submissions closed?"
            : "Keep this room private and hide any published answers?",
        )
      )
        return;
      save({ action: "settings", config, visible, accepting });
    } catch (error) {
      result.textContent = messageFor(error);
    }
  };
  return form;
}
/** @param {HTMLElement} root @param {Desk} initial @param {OwnerOptions} options */
export function mountOwner(
  root,
  initial,
  { save, refresh, href, featureHref, local = false, leave },
) {
  let busy = false;
  /** @param {Desk} room */
  function draw(room, message = "") {
    shell(root, room.config, local ? "Practice" : "Private desk");
    const dirty = new Set();
    root.dataset.dirty = "";
    /** @param {Event} e */
    const markDirty = (e) => {
      if (!(e.target instanceof HTMLElement)) return;
      dirty.add(e.target.dataset.item || "settings");
      root.dataset.dirty = "yes";
    };
    root.onchange = root.oninput = markDirty;
    const status = notice();
    status.textContent = message;
    /** @param {Command} [command] */
    async function run(command) {
      if (busy) return;
      if (
        command &&
        [...dirty].some(
          (key) =>
            key !==
            (command.action === "settings"
              ? "settings"
              : command.action === "answer"
                ? command.id
                : null),
        ) &&
        !confirm("This will discard your other unsaved edits. Continue?")
      )
        return;
      busy = true;
      status.textContent = "Saving…";
      group.disabled = true;
      try {
        const next = command
          ? await save(command, room.revision)
          : await refresh();
        draw(next, command ? "Saved." : "Queue refreshed.").focus();
      } catch (error) {
        status.textContent =
          messageFor(error) +
          " Your draft is still here. Copy it before refreshing.";
        group.disabled = false;
        status.focus();
      } finally {
        busy = false;
      }
    }
    status.tabIndex = -1;
    const settingsPanel = el(
      "details",
      { open: room.revision === 0 ? "" : null },
      el("summary", {}, "Edit settings and visibility"),
      configForm(room, run, local),
    );
    root.append(
      el("h2", {}, room.config.title),
      text(
        room.visible
          ? room.accepting
            ? "Public · Taking questions"
            : "Public · Submissions paused"
          : "Private · Submissions closed",
      ),
      status,
      actions(
        btn("Refresh queue", () => {
          if (confirm("Reload this room and discard unsaved edits?")) run();
        }),
        leave
          ? btn("View audience", () => {
              if (!dirty.size || confirm("Discard unsaved edits?")) {
                root.oninput = root.onchange = null;
                leave();
              }
            })
          : null,
        room.visible && href ? link("Open public room", href) : null,
        room.visible && href ? copy("Copy room link", href) : null,
        room.visible && featureHref
          ? link("See featured answers", featureHref)
          : null,
      ),
    );
    const group = el(
      "fieldset",
      {},
      settingsPanel,
      el("h3", {}, "Review queue · " + room.items.length),
      text(
        "Private entries expire after 30 days without a change. Reports hide a reply until you review it again. Declining or deleting removes the text.",
      ),
    );
    if (!room.items.length)
      group.append(
        text("No questions yet. Open the room, then share its public link."),
      );
    for (const item of room.items) {
      /** @param {string} title @param {string} name @param {string} [warning] */
      const action = (title, name, warning) =>
        btn(title, () => {
          if (!warning || confirm(warning))
            run({ action: name, id: item.id, revision: item.revision });
        });
      const card = el(
        "article",
        { class: "q-panel" },
        tag(
          item.stage +
            " · v" +
            item.revision +
            (item.featured ? " · featured" : ""),
        ),
        el("h3", {}, item.text),
        text(item.alias || "Anonymous"),
      );
      if (item.reason) card.append(text("Reported for " + item.reason));
      const controls = actions();
      if (["pending", "reported"].includes(item.stage)) {
        if (item.answer) card.append(text(item.answer));
        controls.append(
          action("Approve question", "approve"),
          action(
            "Decline",
            "decline",
            "Remove the question and any answer permanently?",
          ),
        );
      } else {
        const area = el(
          "textarea",
          { "data-item": item.id, rows: 4, maxlength: 800 },
          item.answer,
        );
        card.append(
          el("label", {}, "Answer", area),
          writingSpace(area),
          text(
            "Saving an edit withdraws the old answer and clears its feature.",
          ),
          btn("Save answer", () =>
            run({
              action: "answer",
              id: item.id,
              revision: item.revision,
              answer: area.value,
            }),
          ),
        );
        if (item.stage === "published")
          controls.append(
            action(
              "Withdraw",
              "withdraw",
              "Hide this answer everywhere you control?",
            ),
            item.featured
              ? action("Remove feature", "unfeature")
              : action(
                  "Feature",
                  "feature",
                  "Feature the saved answer on your connected page?",
                ),
          );
        else if (item.answer && room.visible)
          controls.append(
            action(
              "Publish",
              "publish",
              "Publish this saved answer and question to anyone with the link?",
            ),
          );
        area.oninput = () => {
          for (const b of controls.querySelectorAll("button"))
            b.disabled = area.value !== item.answer;
        };
      }
      controls.append(
        action(
          "Delete",
          "delete",
          "Delete the question and answer permanently?",
        ),
      );
      card.append(controls);
      group.append(card);
    }
    root.append(group);
    return status;
  }
  draw(initial);
}
const exampleKey = "a828ad23-e01a-40f7-8609-1a9936a297af";
function example() {
  const room = blank();
  room.visible = true;
  room.accepting = true;
  room.items = [
    [
      "Which part did you build first?",
      "The mute button. I wanted to know how quickly someone could stop the sound before I added a single loop.",
    ],
    [
      "What didn’t make the final version?",
      "A page of keyboard shortcuts. We put the keys beside the controls and got rid of the page.",
    ],
  ].map(([text, answer], index) => ({
    id: crypto.randomUUID(),
    revision: 1,
    text,
    answer,
    alias: "",
    stage: "published",
    featured: !index,
    changed: Date.now(),
  }));
  return room;
}
/** @param {HTMLElement} root */
export async function mountQuestions(root) {
  const params = new URLSearchParams(location.search);
  const localHost =
    location.hostname === "127.0.0.1" && location.pathname === "/";
  const privateToken = localHost
    ? new URLSearchParams(location.hash.slice(1)).get("owner")
    : null;
  if (privateToken) history.replaceState(null, "", location.pathname);
  const demo = !params.has("room") && !localHost;
  let key = params.get("room") ?? "",
    store = example(),
    owner = false,
    token = "",
    busy = false;
  const base =
    localHost ||
    (location.pathname === "/questions" &&
      ["localhost", "127.0.0.1"].includes(location.hostname))
      ? location.origin
      : origin;
  /** @type {Set<string>} */
  const codes = new Set();
  const remember = () => {
    try {
      sessionStorage.setItem("questions:" + key, JSON.stringify([...codes]));
    } catch {}
  };
  function listCodes() {
    return Array.from(codes, (value) =>
      el(
        "section",
        { class: "q-panel" },
        el("strong", {}, "Private removal code"),
        text(
          "Save this code. This tab keeps a copy when storage is available. Anyone with it can remove the question.",
        ),
        el("code", {}, value),
        actions(
          copy("Copy removal code", value),
          btn("Forget code", (e) => {
            if (
              confirm(
                "Forget this code? You will need a copy to remove your question.",
              )
            ) {
              codes.delete(value);
              remember();
              if (e.currentTarget instanceof HTMLElement)
                e.currentTarget.closest("section")?.remove();
            }
          }),
        ),
      ),
    );
  }
  /** @param {string} path @param {Command} [body] */
  const post = async (path, body) => {
    /** @type {Record<string, string>} */
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (path === "/owner" && privateToken)
      headers.Authorization = "Bearer " + privateToken;
    const res = await fetch(base + path, {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json();
    if (!res.ok) throw Error(json.error || "Room unavailable.");
    return json;
  };
  const endpoint = () => "/api/questions/" + key;
  /** @returns {Audience | Promise<Audience>} */
  const read = () => (demo ? publicView(store, key) : post(endpoint()));
  /** @param {Command} data */
  const send = async (data) => {
    if (!demo) return post(endpoint(), data);
    store = (await contribute(store, data)).room;
  };
  const showOwner = async () => {
    owner = true;
    const refresh = async () => (demo ? ownerView(store) : post("/owner"));
    mountOwner(root, await refresh(), {
      refresh,
      local: demo,
      href: demo ? null : base + "/?room=" + key,
      leave: demo
        ? () => {
            owner = false;
            load();
          }
        : null,
      save: async (command, expected) => {
        if (!demo) return post("/owner", { command, expected });
        store = moderate(store, command);
        return ownerView(store);
      },
    });
  };
  const remove = () => {
    const field = el("input", {
      autocomplete: "off",
      maxlength: 64,
      placeholder: "Private removal code",
    });
    const note = notice();
    return el(
      "details",
      {},
      el("summary", {}, "Remove my question"),
      el("label", {}, "Removal code", field),
      btn("Remove permanently", async () => {
        if (
          !confirm(
            "Delete this question and answer? Saved copies elsewhere can remain.",
          )
        )
          return;
        try {
          await send({ action: "remove", token: field.value.trim() });
          codes.delete(field.value.trim());
          remember();
          await load("Question removed.");
        } catch {
          note.textContent =
            "Couldn’t remove the question. Check the code or try again.";
        }
      }),
      note,
    );
  };
  let generation = 0;
  async function load(message = "", code = "") {
    const serial = ++generation;
    shell(root, defaults, demo ? "Practice" : "Public room");
    const note = notice();
    note.textContent = message;
    if (demo)
      root.append(
        actions(
          text("Fictional room · Changes stay in this tab."),
          btn("Try moderation", showOwner),
        ),
      );
    root.append(note);
    if (!demo) {
      if (code) {
        codes.add(code);
        remember();
      }
      root.append(...listCodes());
    }
    try {
      const room = await read();
      if (serial !== generation || owner) return;
      if (room.schema !== "questions/v1" || room.resource !== key)
        throw Error();
      root.className =
        "questions q-" + room.config.theme + " q-" + room.config.layout;
      root.append(hero(room.config));
      const selected = params.has("item") || params.has("revision");
      const compose = room.accepting
        ? ask(room)
        : text("Submissions are closed.");
      const answers = el("h2", { tabindex: -1 });
      if (!selected) {
        if (room.accepting && room.items.length)
          root.append(
            btn("Read answers · " + room.items.length, () => {
              answers.focus({ preventScroll: true });
              answers.scrollIntoView({ block: "start" });
            }),
          );
        root.append(compose);
      }
      const rows = room.items.filter(
        (i) =>
          !selected ||
          (params.get("item") === i.id &&
            params.get("revision") === String(i.revision)),
      );
      answers.textContent = selected
        ? "Shared answer"
        : "Answers · " + rows.length;
      root.append(
        actions(
          answers,
          btn("Refresh", () => load()),
        ),
      );
      if (!rows.length)
        root.append(
          text(
            selected
              ? "This version is no longer public."
              : "Approved answers will appear here.",
          ),
        );
      if (selected) root.append(link("See all answers", "?room=" + key));
      for (const row of rows.sort(
        (a, b) => Number(b.featured) - Number(a.featured),
      )) {
        const card = el(
          "article",
          { class: "q-panel" },
          tag(
            row.featured
              ? "Featured · " + (row.alias || "Anonymous")
              : row.alias || "Anonymous",
          ),
          el("h3", {}, row.title),
          text(row.description),
        );
        if (!demo) {
          const reason = select("Report reason", "reason", "personal details", {
            "personal details": "Personal details",
            harassment: "Harassment",
            spam: "Spam",
            other: "Other",
          });
          card.append(
            actions(
              copy("Copy answer link", row.url),
              el(
                "details",
                {},
                el("summary", {}, "Report"),
                reason,
                btn("Send report", async () => {
                  if (!confirm("Flag this reply for another review?")) return;
                  try {
                    await send({
                      action: "report",
                      id: row.id,
                      revision: row.revision,
                      reason: reason.querySelector("select")?.value,
                    });
                    await load("Reported for review.");
                  } catch {
                    await load(
                      "Couldn’t confirm your report. Check the current answer.",
                    );
                  }
                }),
              ),
            ),
          );
        }
        root.append(card);
      }
      if (selected) root.append(compose);
    } catch {
      if (serial !== generation) return;
      root.append(
        el("h2", {}, "Room unavailable"),
        text(
          "Check your link or try again later. No previous answers are shown.",
        ),
        btn("Try again", () => load()),
      );
    }
    if (!demo) root.append(remove());
    root.append(
      el(
        "footer",
        {},
        link(
          "Source and local setup",
          "https://github.com/loftwah/app-composer-questions",
        ),
        demo
          ? link(
              "Open creator desk",
              origin + "/_emdash/admin/plugins/composer-stacks/questions",
            )
          : null,
      ),
    );
  }
  /** @param {Audience} room */
  function ask(room) {
    const field = el("textarea", {
      name: "text",
      rows: 3,
      minlength: 5,
      maxlength: room.config.limit,
      required: "",
      placeholder: "What would you like to know?",
    });
    const alias =
      room.config.identity !== "anonymous"
        ? el("input", {
            name: "alias",
            maxlength: 32,
            required: room.config.identity === "alias" ? "" : null,
          })
        : null;
    const check = tick(
      (demo
        ? "Show this question in the fictional room"
        : "I agree to public sharing of this question") +
        (alias ? " and my alias" : "") +
        " after review.",
      "consent",
      false,
      true,
    );
    const count = writingSpace(field);
    const button = el(
      "button",
      { type: "submit", class: "primary" },
      demo ? "Try a question" : "Send for review",
    );
    const result = notice();
    const form = el(
      "form",
      { class: "q-panel" },
      el("label", {}, "Your question", field),
      count,
      alias
        ? el(
            "label",
            {},
            room.config.identity === "alias"
              ? "Public alias"
              : "Public alias (optional)",
            alias,
          )
        : null,
      text(room.config.rules),
      text(
        demo
          ? "Practice only. Nothing leaves this page."
          : "The owner reviews your question privately. A published answer may appear on a connected page. Save your removal code. Private entries expire after 30 days without changes.",
      ),
      check,
      result,
      button,
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      button.disabled = true;
      token ||= Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      // The request may commit even if navigation loses its acknowledgement.
      if (!demo) {
        codes.add(token);
        remember();
      }
      try {
        await send({
          action: "ask",
          text: field.value,
          alias: alias?.value || "",
          revision: room.revision,
          consent: true,
          token,
        });
        const code = token;
        token = "";
        await load(
          demo
            ? "Question queued. Try moderation to answer it."
            : "Sent for private review.",
          code,
        );
        noteFocus();
      } catch (e) {
        result.textContent =
          messageFor(e) + " Save your text before refreshing.";
        if (!demo) {
          result.append(
            text("If the request arrived, you can remove it with this code."),
            el("code", {}, token),
            copy("Copy removal code", token),
          );
        }
      } finally {
        button.disabled = false;
        busy = false;
      }
    };
    return form;
  }
  function noteFocus() {
    const note = root.querySelector('[role="status"]');
    if (note instanceof HTMLElement) {
      note.tabIndex = -1;
      note.focus();
    }
  }
  try {
    if (localHost && !key) key = (await post("/local-room")).key;
    if (demo) key = exampleKey;
    if (!roomPattern.test(key) || params.getAll("room").length > 1)
      throw Error();
    if (!demo)
      try {
        for (const saved of JSON.parse(
          sessionStorage.getItem("questions:" + key) || "[]",
        ))
          if (typeof saved === "string" && /^[a-f0-9]{64}$/.test(saved))
            codes.add(saved);
      } catch {}
    if (privateToken) return await showOwner();
    await load();
    if (!demo)
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) load();
      });
  } catch {
    root.replaceChildren(
      text("Invalid room or owner link. Open the original link again."),
    );
  }
}
if (typeof document !== "undefined") {
  const root = document.getElementById("questions");
  if (root) mountQuestions(root);
}
