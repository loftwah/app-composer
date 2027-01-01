// Questions v1. Shared by the local SQLite host and Composer's owner-scoped adapter.
/**
 * @typedef {typeof defaults} Config
 * @typedef {{id: string, revision: number, text: string, alias: string, stage: "pending" | "approved" | "published" | "reported", answer: string, featured: boolean, changed: number, proof?: string, reason?: string}} Item
 * @typedef {{version: number, revision: number, policy: number, config: Config, visible: boolean, accepting: boolean, items: Item[], day: string, count: number, reports: number}} Room
 */
export const defaults = {
  title: "Behind the work",
  topic: "Making things",
  intro: "Ask about a choice, a mistake or a detail you noticed.",
  rules: "Keep it kind. No links, personal details or confidential material.",
  theme: "iris",
  layout: "conversation",
  limit: 240,
  identity: "anonymous",
  video: false,
};
export const roomPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export class Invalid extends Error {
  /** @param {string} message */
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
/** @param {unknown} ok @returns {asserts ok} */
export function requireThat(
  ok,
  message = "Check the request and try again.",
  status = 400,
) {
  if (!ok) throw new Invalid(message, status);
}
/** @param {unknown} value @param {string} names @returns {asserts value is Record<string, unknown>} */
function shape(value, names) {
  requireThat(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).sort().join("|") === names.split(" ").sort().join("|"),
  );
}
/** @param {unknown} value @param {number} max */
function line(value, max, min = 1) {
  requireThat(
    typeof value === "string" &&
      value.isWellFormed() &&
      value.trim().length >= min &&
      value.length <= max &&
      !/[<>@\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(value) &&
      !/(?:https?:|www\.|data:|javascript:|\d(?:[ .()-]*\d){7})/i.test(value),
    "Use plain text without links, contact details or line breaks. Check the length.",
  );
  return value.trim();
}
/** @param {unknown} value @returns {Config} */
export function settings(value) {
  shape(value, Object.keys(defaults).join(" "));
  const { title, topic, intro, rules, theme, layout, limit, identity, video } =
    value;
  requireThat(
    typeof theme === "string" &&
      typeof layout === "string" &&
      typeof limit === "number" &&
      typeof identity === "string" &&
      ["iris", "tide", "ink"].includes(theme) &&
      ["conversation", "compact"].includes(layout) &&
      [80, 160, 240].includes(limit) &&
      ["anonymous", "optional", "alias"].includes(identity) &&
      video === false,
    "Choose a supported theme, text length and name policy. Video is unavailable.",
  );
  return {
    title: line(title, 64),
    topic: line(topic, 36),
    intro: line(intro, 180),
    rules: line(rules, 160),
    theme,
    layout,
    limit,
    identity,
    video,
  };
}
/** @param {unknown} value */
export function remix(value) {
  shape(value, "schema config");
  requireThat(
    value.schema === "questions.remix/v1",
    "Use a Questions v1 remix.",
  );
  return settings(value.config);
}
/** @returns {Room} */
export function blank() {
  return {
    version: 1,
    revision: 0,
    policy: 0,
    config: { ...defaults },
    visible: false,
    accepting: false,
    items: [],
    day: "",
    count: 0,
    reports: 0,
  };
}
/** @param {string} text */
export async function digest(text) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}
const gone = () => new Invalid("This room or item is unavailable.", 404);
const conflict = () =>
  new Invalid("This version changed. Refresh and review it again.", 409);
const retry = () =>
  new Invalid("This room has reached its limit. Try again later.", 429);
/** @param {Room} room */
export function active(room, now = Date.now()) {
  requireThat(
    room?.version === 1 &&
      Number.isSafeInteger(room.revision) &&
      room.revision >= 0 &&
      Array.isArray(room.items) &&
      room.items.length <= 40,
    "Unsupported room. Keep the original data.",
    503,
  );
  settings(room.config);
  const cutoff = now - 30 * 86400000;
  return {
    ...room,
    items: room.items.filter(
      (i) => i.stage === "published" || i.changed >= cutoff,
    ),
  };
}
/** @param {Room} room */
export function ownerView(room, now = Date.now()) {
  const current = active(room, now);
  return { ...current, items: current.items.map(({ proof, ...item }) => item) };
}
/** @param {Room} room @param {string} key */
export function publicView(
  room,
  key,
  base = "https://composer.loftwah.com/questions",
  now = Date.now(),
) {
  if (!room.visible || !roomPattern.test(key)) throw gone();
  const { config, items, accepting, day, count } = active(room, now);
  const open =
    accepting &&
    items.length < 40 &&
    (day !== new Date(now).toISOString().slice(0, 10) || count < 20);
  return {
    schema: "questions/v1",
    resource: key,
    config,
    accepting: open,
    revision: room.policy,
    items: items
      .filter((i) => i.stage === "published" && i.answer)
      .map((i) => {
        const url = new URL(base);
        url.search = new URLSearchParams({
          room: key,
          item: i.id,
          revision: String(i.revision),
        }).toString();
        return {
          contract: 1,
          provider: "questions",
          resource: key,
          id: i.id,
          revision: i.revision,
          visibility: "public",
          title: i.text,
          description: i.answer,
          alias: i.alias,
          featured: i.featured,
          url: url.href,
          image: new URL("/questions/mark.svg", base).href,
        };
      }),
  };
}
/** @param {Room} original @param {Record<string, unknown>} command */
export function moderate(original, command, now = Date.now()) {
  const room = structuredClone(active(original, now));
  const op = command?.action;
  if (op === "settings") {
    shape(command, "action config visible accepting");
    const { visible, accepting } = command;
    requireThat(
      typeof visible === "boolean" &&
        typeof accepting === "boolean" &&
        (!accepting || visible),
    );
    const config = settings(command.config);
    if (!visible)
      for (const item of room.items) {
        if (item.stage === "published") {
          item.stage = "approved";
          item.revision++;
          item.changed = now;
          item.featured = false;
        }
      }
    room.policy++;
    Object.assign(room, { config, visible, accepting });
  } else {
    shape(
      command,
      op === "answer" ? "action id revision answer" : "action id revision",
    );
    const item = room.items.find((i) => i.id === command.id);
    if (!item || item.revision !== command.revision) throw conflict();
    const stage = item.stage;
    if (op === "delete" || op === "decline") {
      if (op === "decline")
        requireThat(["pending", "reported"].includes(stage));
      room.items = room.items.filter((i) => i !== item);
    } else if (op === "feature" || op === "unfeature") {
      requireThat(stage === "published" && room.visible);
      item.featured = op === "feature";
    } else {
      if (op === "approve") {
        requireThat(["pending", "reported"].includes(stage));
        item.stage = "approved";
      } else if (op === "answer") {
        requireThat(["approved", "published"].includes(stage));
        item.answer = line(command.answer, 800, 2);
        item.stage = "approved";
      } else if (op === "publish") {
        requireThat(
          room.visible && stage === "approved" && item.answer,
          "Make the room public and save an answer first.",
        );
        item.stage = "published";
      } else if (op === "withdraw") {
        requireThat(stage === "published");
        item.stage = "approved";
      } else throw new Invalid("Unknown moderation action.");
      item.featured = false;
      item.revision++;
    }
    item.changed = now;
  }
  room.revision++;
  return room;
}
/** @param {Room} original @param {Record<string, unknown>} command */
export async function contribute(original, command, now = Date.now()) {
  const room = structuredClone(active(original, now));
  const op = command?.action;
  const day = new Date(now).toISOString().slice(0, 10);
  if (room.day !== day) {
    room.day = day;
    room.count = 0;
    room.reports = 0;
  }
  let reply = { ok: true };
  if (op === "ask" || op === "remove") {
    shape(
      command,
      op === "ask"
        ? "action revision text alias consent token"
        : "action token",
    );
    requireThat(
      typeof command.token === "string" && /^[a-f0-9]{64}$/.test(command.token),
    );
    const proof = await digest(command.token);
    const existing = room.items.find((i) => i.proof === proof);
    if (op === "remove") {
      if (!existing) throw gone();
      room.items = room.items.filter((i) => i !== existing);
    } else {
      if (!room.visible || !room.accepting) throw gone();
      requireThat(
        command.consent === true,
        "Agree to public use before sending.",
      );
      const text = line(command.text, room.config.limit, 5);
      const alias = line(
        command.alias,
        32,
        room.config.identity === "alias" ? 1 : 0,
      );
      requireThat(!alias || room.config.identity !== "anonymous");
      if (existing) {
        if (existing.text !== text || existing.alias !== alias)
          throw conflict();
        return { room: original, reply };
      }
      if (command.revision !== room.policy) throw conflict();
      if (room.items.length >= 40 || room.count >= 20) throw retry();
      room.items.unshift({
        id: crypto.randomUUID(),
        revision: 1,
        text,
        alias,
        stage: "pending",
        answer: "",
        featured: false,
        proof,
        changed: now,
      });
      room.count++;
    }
  } else if (op === "report") {
    shape(command, "action id revision reason");
    requireThat(
      typeof command.reason === "string" &&
        ["personal details", "harassment", "spam", "other"].includes(
          command.reason,
        ),
    );
    const item = room.items.find(
      (i) => i.id === command.id && i.stage === "published",
    );
    if (!room.visible || !item || item.revision !== command.revision)
      throw gone();
    if (room.reports >= 12) throw retry();
    item.reason = command.reason;
    item.stage = "reported";
    item.changed = now;
    item.featured = false;
    item.revision++;
    room.reports++;
  } else throw new Invalid("Unknown audience action.");
  room.revision++;
  return { room, reply };
}
