const root = "/diagrams/event-trays";

export const eventTrayDiagrams = {
  "tenant-trays": {
    title: "Tenant trays",
    src: root + "/linkarooie-trays-v1.png",
    editable: root + "/linkarooie-trays-v1.excalidraw",
    width: 1175,
    height: 696,
    alt: "Fern’s tray holds A, A and B. Moss’s tray holds A. Arrival numbers run from one to four.",
  },
  "arrival-order": {
    title: "Arrival timeline",
    src: root + "/linkarooie-order-v1.png",
    editable: root + "/linkarooie-order-v1.excalidraw",
    width: 1096,
    height: 696,
    alt: "Four cards in order show Fern A, Fern A, Fern B and Moss A.",
  },
} as const;

export type EventTrayDiagram = (typeof eventTrayDiagrams)[keyof typeof eventTrayDiagrams];

export function decisionDiagram(
  decisionId: string,
  option: { id: string; diagram?: keyof typeof eventTrayDiagrams },
): EventTrayDiagram | undefined {
  if (option.diagram && Object.hasOwn(eventTrayDiagrams, option.diagram))
    return eventTrayDiagrams[option.diagram];

  // These two published PNGs were the original sources of this saved question.
  if (decisionId === "brief-0023ae05-2a98-466c-b7ac-b629f117d379") {
    if (option.id === "option-a") return eventTrayDiagrams["tenant-trays"];
    if (option.id === "option-b") return eventTrayDiagrams["arrival-order"];
  }
}
