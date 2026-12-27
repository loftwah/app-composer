// Both ends enforce this contract. No command can supply a URL or file path.
export const commands = {
  read: [
    "state",
    "get_pattern",
    "get_mix",
    "backings",
    "kits",
    "presets",
    "disconnect",
  ],
  perform: [
    "open",
    "talk",
    "band",
    "click",
    "drums",
    "backing",
    "metronome",
    "count_in",
    "loop",
    "cancel",
    "hide",
    "play",
    "stop",
    "panic",
    "tap",
    "volume",
    "fade",
    "hit",
    "effect",
    "pattern",
    "fill",
    "tempo",
    "level",
    "mute",
    "solo",
    "mode",
    "swing",
  ],
  wheel: ["wheel", "winner"],
  edit: [
    "set_step",
    "take",
    "local_kit",
    "spin_music",
    "kit",
    "preset",
    "groove",
    "record",
    "overdub",
    "undo",
    "redo",
  ],
  save: ["save"],
  files: ["export"],
};
export const actions = Object.values(commands).flat();
export const validId = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
export const scope = (action) =>
  Object.keys(commands).find((group) => commands[group].includes(action));
const range = (value, min, max) =>
  Number.isFinite(value) && min <= value && value <= max;
const index = (value, max) => Number.isInteger(value) && range(value, 0, max);
export function validCommand(cmd) {
  if (!cmd || typeof cmd !== "object" || !scope(cmd.action)) return false;
  const { action, value, pad, seconds, when, bars } = cmd;
  const keys = ["action"];
  if (
    [
      "pattern",
      "band",
      "click",
      "drums",
      "backing",
      "talk",
      "loop",
      "mute",
      "fill",
      "effect",
      "groove",
      "kit",
      "preset",
      "fade",
      "spin_music",
    ].includes(action)
  ) {
    keys.push("when");
    if (
      when !== undefined &&
      !["now", "beat", "bar", "bars", "next", "winner"].includes(when)
    )
      return false;
    if (when === "bars") {
      keys.push("bars");
      if (!index(bars, 16) || !bars) return false;
    }
  }
  if (action === "fade") {
    keys.push("seconds");
    if (!range(seconds, 0.1, 60)) return false;
  }
  if (action === "set_step") {
    keys.push("step");
    if (!index(cmd.step, 127)) return false;
  }
  if (["hit", "level", "mute", "solo", "set_step"].includes(action)) {
    keys.push("pad");
    if (!index(pad, 15)) return false;
  }
  const values = {
    talk: index(value, 1),
    loop: index(value, 1),
    metronome: index(value, 1),
    band: range(value, 0, 1),
    click: range(value, 0, 1),
    drums: range(value, 0, 1),
    backing: value === -1 || index(value, 1023),
    count_in: [0, 1, 2, 4].includes(value),
    take: [1, 2, 4, 8].includes(value),
    local_kit:
      typeof value === "string" &&
      value.length <= 48 &&
      !/\p{Cc}/u.test(value) &&
      !!value.trim(),
    pattern: index(value, 3),
    winner: value === -1 || index(value, 15),
    set_step: range(value, 0, 1),
    level: range(value, 0, 1),
    mode: ["cut", "layer"].includes(value),
    mute: index(value, 1),
    solo: index(value, 1),
    export: ["wav", "drums", "band", "midi"].includes(value),
    spin_music: [
      "Everything",
      "Kit",
      "Groove",
      "Genre",
      "Tempo",
      "Swing",
      "Effect",
      "Pattern",
      "Fill",
      "Sample",
      "Heavier",
      "Funkier",
      "Weirder",
      "Ridiculous",
    ].includes(value),
    kit: index(value, 1023),
    preset: index(value, 4095),
    groove: index(value, 4095),
    volume: range(value, 0, 1),
    fade: range(value, 0, 1),
    hit: range(value, 0.01, 1),
    tempo: range(value, 40, 240),
    swing: range(value, 0, 50),
    effect: [
      "clean",
      "filter",
      "echo",
      "drive",
      "crush",
      "room",
      "dub",
      "phone",
      "flange",
    ].includes(value),
    save:
      typeof value === "string" &&
      /^[\p{L}\p{N} _'-]{1,48}$/u.test(value) &&
      !!value.trim(),
  };
  if (Object.hasOwn(values, action)) {
    keys.push("value");
    if (!values[action]) return false;
  }
  return Object.keys(cmd).every((key) => keys.includes(key));
}
