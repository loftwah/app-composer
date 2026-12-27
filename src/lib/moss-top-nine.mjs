const workshopBoard = {
  game: "top-nine",
  byline: "",
  skin: 0,
  title: "Nine clues for Moss’s missing click",
  subtitle: "Linkarooie Enterprise workshop · Event trays v1",
  items: [
    "Fern A twice", "Fern B once", "Moss A once",
    "Tenant name", "Event ID", "Arrival order",
    "Wrong counts", "Scoped repair", "Replay a new event",
  ],
  pages: [
    null, null, null,
    null, null, null,
    "https://composer.loftwah.com/demo/examples/event-trays",
    "https://composer.loftwah.com/diagrams/event-trays/recipe.json",
    "https://composer.loftwah.com/articles/depot-agent-feedback-loop#four-deliveries",
  ],
};

export const mossTopNinePath = `/top-nine#${new URLSearchParams({ result: JSON.stringify(workshopBoard) })}`;
