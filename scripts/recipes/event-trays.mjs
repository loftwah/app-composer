import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const destination = process.argv[2] ?? "public/diagrams/event-trays";
const ink = "#16192a";
const muted = "#50566e";
const groups = [
  { name: "Fern", fill: "#eef1ff", edge: "#4e53a2" },
  { name: "Moss", fill: "#dcf7ef", edge: "#26735f" },
];
const deliveries = [
  { group: 0, event: "A" },
  { group: 0, event: "A" },
  { group: 0, event: "B" },
  { group: 1, event: "A" },
];

function scene(kicker, title) {
  const elements = [];
  function add(type, x, y, width, height, strokeColor, backgroundColor, props = {}) {
    const sequence = elements.length + 1;
    elements.push({
      id: "tray-" + sequence, type, x, y, width, height, angle: 0,
      strokeColor, backgroundColor, fillStyle: "solid", strokeWidth: 1,
      strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [],
      frameId: null, roundness: null, seed: sequence, version: 1,
      versionNonce: sequence, isDeleted: false, boundElements: [],
      updated: 0, link: null, locked: false, ...props,
    });
  }
  const rect = (x, y, w, h, fill, edge = fill) =>
    add("rectangle", x, y, w, h, edge, fill);
  const text = (value, x, y, fontSize, color = ink) =>
    add("text", x, y, value.length * fontSize * 0.62, fontSize * 1.25,
      color, "transparent", {
        text: value, originalText: value, fontSize, fontFamily: 5,
        textAlign: "left", verticalAlign: "top", containerId: null,
        autoResize: true, lineHeight: 1.25,
      });
  rect(0, 0, 480, 300, "#ffffff");
  text(kicker, 24, 16, 17, muted);
  text(title, 24, 40, 32);
  return {
    rect, text,
    output: () => ({
      type: "excalidraw", version: 2, source: "https://ldraw.loftwah.com",
      elements, appState: { viewBackgroundColor: "#ffffff" }, files: {},
    }),
  };
}

function tenantTrays() {
  const { rect, text, output } = scene("LINKAROOIE ENTERPRISE", "Four deliveries, two trays");
  const positions = [0, 0];
  groups.forEach(({ name, fill, edge }, index) => {
    const y = 96 + 96 * index;
    rect(24, y, 432, 83, fill, edge);
    text(name, 40, y + 25, 24);
  });
  deliveries.forEach(({ group, event }, index) => {
    const x = 143 + 96 * positions[group]++;
    const y = 108 + 96 * group;
    rect(x, y, 80, 59, "#ffffff", groups[group].edge);
    text(String(index + 1), x + 9, y + 5, 15, muted);
    text(event, x + 36, y + 17, 25);
  });
  return output();
}

function arrivalOrder() {
  const { rect, text, output } = scene("LINKAROOIE ENTERPRISE", "Four deliveries in order");
  deliveries.forEach(({ group, event }, index) => {
    const { name, fill, edge } = groups[group];
    const x = 24 + 110 * index;
    rect(x, 98, 102, 166, fill, edge);
    text(String(index + 1), x + 14, 115, 18, muted);
    text(name, x + 14, 155, 23);
    text(event, x + 14, 204, 30);
  });
  return output();
}

function queueTrays() {
  const { rect, text, output } = scene("DEPOT ACADEMY FIXTURE", "Where the 20 seconds go");
  const stages = [
    { name: "Waiting", seconds: 8 },
    { name: "Running", seconds: 12 },
  ];
  let x = 24;
  stages.forEach(({ name, seconds }, index) => {
    const { fill, edge } = groups[index];
    const span = 432 * seconds / 20;
    rect(x, 104, span, 116, fill, edge);
    text(name, x + 14, 120, 25);
    text(seconds + " s", x + 14, 158, 32);
    x += span;
  });
  text("20 s elapsed", 24, 239, 27);
  return output();
}

await mkdir(destination, { recursive: true });
for (const [name, drawing] of Object.entries({
  "linkarooie-trays-v1": tenantTrays(),
  "linkarooie-order-v1": arrivalOrder(),
  "depot-queue-v1": queueTrays(),
})) {
  await writeFile(join(destination, name + ".excalidraw"), JSON.stringify(drawing, null, 2) + "\n");
}
