const root = "/diagrams/event-trays";

export const eventTrayExample = {
  id: "event-trays",
  path: "/demo/examples/event-trays",
  decisionId: "brief-0023ae05-2a98-466c-b7ac-b629f117d379",
} as const;

export function eventTrayReviewReturn(id: string, params: URLSearchParams) {
  const from = params.getAll("fromExample");
  return id === eventTrayExample.decisionId && from.length === 1 && from[0] === eventTrayExample.id
    ? eventTrayExample.path + "#comparison"
    : null;
}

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
  if (decisionId === eventTrayExample.decisionId) {
    if (option.id === "option-a") return eventTrayDiagrams["tenant-trays"];
    if (option.id === "option-b") return eventTrayDiagrams["arrival-order"];
  }
}
