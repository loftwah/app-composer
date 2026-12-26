import type { Decision } from "../lib/portfolio-decision-contract";

export const shareDesignReview = {
  id: "share-artwork-design-review",
  baseline: "current",
  project: "Share",
  category: "Creative review",
  question: "Which artwork detail should Share keep?",
  context:
    "Compare the released artwork detail with eight signed-out design studies. The studies simulate sign-in and reactions. Desktop and phone Clef runs favoured different placements. The artwork stage is retained, with feedback moved beside the title in the first release attempt.",
  maxSelections: 1,
  allowAll: false,
  options: [
    {
      id: "current",
      title: "Current artwork detail",
      pitch: "The live artwork page before the feedback placement change.",
      outcome:
        "Keep the current image layout and bring feedback beside its title.",
      pro: "Keeps the artwork and real role, note, and reuse paths.",
      con: "Requires a contextual placement change to surface feedback sooner.",
      capture: {
        digest:
          "f042bf52d4e4b8fd5a627c5efc1db2fd021b050766fe81b1a1ee68d393f36a86",
        alt: "Current artwork detail showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-a",
      title: "Gallery reaction strips",
      pitch: "Put reactions on the artwork in the gallery.",
      outcome: "React without opening a separate page.",
      pro: "Reduces navigation for a quick reaction.",
      con: "Can crowd the grid when more than one control is shown.",
      capture: {
        digest:
          "fd060a3680f5070d7695ab9fa1aff732ab028dc4c5d832b6687f2c91f4af32e8",
        alt: "Gallery reaction strips showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-b",
      title: "Immersive artwork stage",
      pitch: "Let the artwork lead and keep reactions in one compact block.",
      outcome: "Find feedback beside the artwork when reviewing one item.",
      pro: "Led multiple direct Clef task comparisons.",
      con: "Position reversal changed the phone result.",
      capture: {
        digest:
          "7196244cbcde1291cbf974344640080924e120465efa2577ad837a5c4a44bf59",
        alt: "Immersive artwork stage showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-c",
      title: "Artwork inspector",
      pitch: "Show the image and review tools in a fixed inspector.",
      outcome: "Inspect a piece and react without searching through details.",
      pro: "Makes the art and review jobs explicit.",
      con: "Less room remains for a large image on a small screen.",
      capture: {
        digest:
          "e6c558671c08dd18f3124242e3278a402db80cff67d33448362788cf47a75e28",
        alt: "Artwork inspector showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-d",
      title: "Editorial project page",
      pitch: "Lead with the project story and its poster.",
      outcome: "Understand the project before choosing what to do.",
      pro: "Gives more space to provenance and the project story.",
      con: "Pushes feedback further down on phone.",
      capture: {
        digest:
          "f9b21844555caa768a02ddadba4262400ed3efb54f8108067ec191f7c75a5b8a",
        alt: "Editorial project page showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-e",
      title: "Contextual side panel",
      pitch: "Keep the collection in view while inspecting a piece.",
      outcome: "Return to the same collection position after inspecting.",
      pro: "Clef favoured its phone continuity in one early group.",
      con: "The gallery is compressed while the panel is open.",
      capture: {
        digest:
          "5d36fb5041e1852db6ec35409a5440bbaa57746cff6b2ff7bebd930ebc9c68bc",
        alt: "Contextual side panel showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-f",
      title: "Browsing workbench",
      pitch: "Keep selection, artwork and feedback together in a workspace.",
      outcome: "Move through several works while maintaining review context.",
      pro: "Led desktop continuity for its group.",
      con: "Adds persistent structure for a task often done once.",
      capture: {
        digest:
          "b60caba6d950764173a97c2f9333a05796df22c0e245477b413ac5a421489a15",
        alt: "Browsing workbench showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-g",
      title: "Expanded collection",
      pitch: "Expand the piece inside its gallery row.",
      outcome: "Keep the neighbouring works visible while a piece is open.",
      pro: "Keeps place and neighbouring work visible.",
      con: "Expanded rows can interrupt scanning the collection.",
      capture: {
        digest:
          "b8b26dfe48361270cca4384b4fd4ac63d7636dcbd253d8480053545c96cec63e",
        alt: "Expanded collection showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
    {
      id: "design-h",
      title: "Sequential lookbook",
      pitch: "Show one piece at a time with previous and next actions.",
      outcome: "Review consecutive work with a predictable return path.",
      pro: "Led its desktop group for task and continuity.",
      con: "Next and previous alone can obscure gallery context.",
      capture: {
        digest:
          "d8caa829add0690bdb56a1ed4dc00c677a6677bc8c11811df4765c3ad57196eb",
        alt: "Sequential lookbook showing the orange and ink App Composer Workshop manifesto and its surrounding controls.",
      },
    },
  ],
  sources: [
    {
      label: "Design evidence and Clef comparisons",
      url: "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/share-artwork-review.json",
    },
    {
      label: "Artwork detail and feedback repair",
      url: "https://github.com/loftwah/app-composer/issues/1459",
    },
    {
      label: "Eight-design implementation",
      url: "https://github.com/loftwah/app-composer/issues/1463",
    },
    {
      label: "Live artwork",
      url: "https://composer.loftwah.com/share/artwork/composer-workshop-01-manifesto",
    },
  ],
  recommendation: {
    choice: "current",
    confidence: 0.55,
    method: "submitted",
    basis:
      "The grouped comparison favoured the stage until we reversed the phone images. Clef 2 picked three different layouts for the task in three orders. Keep the artwork stage and group the source and return links with feedback. The inspector puts the source one Tab after the note link.",
  },
} satisfies Decision;
