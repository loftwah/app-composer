import type { Decision } from "../lib/portfolio-decision-contract.ts";

export const designSpecialistDecisions = [
  {
    "id": "design-specialist-tour",
    "project": "Maestro public tour",
    "category": "Creative review",
    "tags": [
      "Design specialists"
    ],
    "question": "Which direction should Maestro public tour take?",
    "context": "Open the postcard demo or start with Hello. Open the comparison and try the working preview. In your note, name the feature you would keep or drop.",
    "maxSelections": 1,
    "allowAll": false,
    "sources": [
      {
        "label": "Open the phone and desktop comparison",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists#tour"
      },
      {
        "label": "Open the working study",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists/tour"
      }
    ],
    "options": [
      {
        "id": "tour",
        "title": "Maestro tour before the postcard link moved",
        "pitch": "Current links are valid; the postcard action began below the phone viewport.",
        "outcome": "Open the postcard demo or start with Hello.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "tour-a",
        "title": "Exhibition programme",
        "pitch": "Large orange opener; the first postcard link sat below the phone viewport.",
        "outcome": "Open the postcard demo or start with Hello.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "tour-b",
        "title": "Workshop plan",
        "pitch": "The postcard and Hello actions lead; some secondary link labels point to the wrong destinations.",
        "outcome": "Open the postcard demo or start with Hello.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "tour-adapted",
        "title": "Working study",
        "pitch": "First-party study with working task controls.",
        "outcome": "Open the postcard demo or start with Hello.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      }
    ]
  },
  {
    "id": "design-specialist-owner",
    "project": "Maestro owner control panel",
    "category": "Creative review",
    "tags": [
      "Design specialists"
    ],
    "question": "Which direction should Maestro owner control panel take?",
    "context": "Find project, Inbox, decision evidence and media. Open the comparison and try the working preview. In your note, name the feature you would keep or drop.",
    "maxSelections": 1,
    "allowAll": false,
    "sources": [
      {
        "label": "Open the phone and desktop comparison",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists#owner"
      },
      {
        "label": "Open the working study",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists/owner"
      }
    ],
    "options": [
      {
        "id": "owner",
        "title": "Workspace home · fictional baseline",
        "pitch": "The existing fictional workbench supports four tasks; observed separately from real EmDash records.",
        "outcome": "Find project, Inbox, decision evidence and media.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "owner-a",
        "title": "Review desk",
        "pitch": "All four routes at the top; introduced eight unrequested photos and small contrast failures.",
        "outcome": "Find project, Inbox, decision evidence and media.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "owner-b",
        "title": "Operations journal",
        "pitch": "A coherent linked-record hierarchy; two of four primary action buttons start below the 390px viewport.",
        "outcome": "Find project, Inbox, decision evidence and media.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "owner-adapted",
        "title": "Working study",
        "pitch": "First-party study with working task controls.",
        "outcome": "Find project, Inbox, decision evidence and media.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      }
    ]
  },
  {
    "id": "design-specialist-fm",
    "project": "LoftwahFM release sleeve",
    "category": "Creative review",
    "tags": [
      "Design specialists"
    ],
    "question": "Which direction should LoftwahFM release sleeve take?",
    "context": "Play Can’t Tell, switch tracks and open the sleeve during playback. Open the comparison and try the working preview. In your note, name the feature you would keep or drop.",
    "maxSelections": 1,
    "allowAll": false,
    "sources": [
      {
        "label": "Open the phone and desktop comparison",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists#fm"
      },
      {
        "label": "Open the working study",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists/fm"
      }
    ],
    "options": [
      {
        "id": "fm",
        "title": "Current release page",
        "pitch": "Real recordings and sleeve navigation work. The main album play control starts low on the phone.",
        "outcome": "Play Can’t Tell, switch tracks and open the sleeve during playback.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "fm-a",
        "title": "Record-shop sleeve",
        "pitch": "Art carries the page. Track buttons play generated ambient audio and one track name is invented.",
        "outcome": "Play Can’t Tell, switch tracks and open the sleeve during playback.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "fm-b",
        "title": "Broadcast cue sheet",
        "pitch": "The first Play action is prominent. Web Audio synthesises sound, and at 320px the layout scrolls horizontally.",
        "outcome": "Play Can’t Tell, switch tracks and open the sleeve during playback.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "fm-adapted",
        "title": "Working study",
        "pitch": "First-party study with working task controls.",
        "outcome": "Play Can’t Tell, switch tracks and open the sleeve during playback.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      }
    ]
  },
  {
    "id": "design-specialist-composer",
    "project": "App Composer connected apps",
    "category": "Creative review",
    "tags": [
      "Design specialists"
    ],
    "question": "Which direction should App Composer connected apps take?",
    "context": "Edit a postcard and see the shared collection update. Open the comparison and try the working preview. In your note, name the feature you would keep or drop.",
    "maxSelections": 1,
    "allowAll": false,
    "sources": [
      {
        "label": "Open the phone and desktop comparison",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists#composer"
      },
      {
        "label": "Open the working study",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists/composer"
      }
    ],
    "options": [
      {
        "id": "composer",
        "title": "Current two-app workbench",
        "pitch": "Existing workbench keeps a saved demo version and shows the original postcard.",
        "outcome": "Edit a postcard and see the shared collection update.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "composer-a",
        "title": "Guestbook-to-showcase desk",
        "pitch": "Editing and approval update the two panes locally. It does not implement the real App Composer handoff.",
        "outcome": "Edit a postcard and see the shared collection update.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "composer-adapted",
        "title": "Working study",
        "pitch": "First-party study with working task controls.",
        "outcome": "Edit a postcard and see the shared collection update.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      }
    ]
  },
  {
    "id": "design-specialist-depot",
    "project": "Depot Academy lab",
    "category": "Creative review",
    "tags": [
      "Design specialists"
    ],
    "question": "Which direction should Depot Academy lab take?",
    "context": "Run the synthetic queue check with the wrong and fixed lines. Open the comparison and try the working preview. In your note, name the feature you would keep or drop.",
    "maxSelections": 1,
    "allowAll": false,
    "sources": [
      {
        "label": "Open the phone and desktop comparison",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists#depot"
      },
      {
        "label": "Open the working study",
        "url": "https://maestro.loftwah.com/benchmarks/design-specialists/depot"
      }
    ],
    "options": [
      {
        "id": "depot",
        "title": "Current Depot Academy",
        "pitch": "The live Academy opens with a real case question and its own longer lab sequence.",
        "outcome": "Run the synthetic queue check with the wrong and fixed lines.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "depot-a",
        "title": "Fixture and terminal",
        "pitch": "The regression and fix behave correctly in the mockup. Its terminal region and body text need accessibility work.",
        "outcome": "Run the synthetic queue check with the wrong and fixed lines.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      },
      {
        "id": "depot-adapted",
        "title": "Working study",
        "pitch": "First-party study with working task controls.",
        "outcome": "Run the synthetic queue check with the wrong and fixed lines.",
        "pro": "Compare the actual phone and desktop captures.",
        "con": "Check the task evidence before choosing."
      }
    ]
  }
] satisfies Decision[];
