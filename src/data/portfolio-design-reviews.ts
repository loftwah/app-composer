import type { Decision } from "../lib/portfolio-decision-contract";

export const portfolioDesignReviews = [
  {
    "id": "design-review-home",
    "project": "Composer home",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Composer home take?",
    "context": "Find the first action to make an owned app or return to a working app. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Actual opening at production 36e69a22",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "4a658c5f2c3546775aa91d8fdf4721347a22cf24477141ede1ca3ad8f8e3f117",
          "alt": "Composer home: Actual opening at production 36e69a22."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Lead with Build your first app",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "2c4a9b2b52bea6978903a9d4e24297a5da87c06296a6b89108a2e7df20bbd975",
          "alt": "Composer home: Lead with Build your first app."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Make an app or browse Apps",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "353b314e54df55be2a8a0aa7d2e500afc6b6d421e91cd17018f143411a4eb9c4",
          "alt": "Composer home: Make an app or browse Apps."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Switch between build, explore and apps",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "65a2ec74a7435e2c17679e163e7abed7a74c45bdbe6a400ba26463c7b936b186",
          "alt": "Composer home: Switch between build, explore and apps."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Lead with a working example and action rail",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "efe6e219f5a8504aa68865167890ad04549c7e250e890eab7da5361cfdb12b9c",
          "alt": "Composer home: Lead with a working example and action rail."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Workshop artwork opens an editorial story",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "d267bc9db4053da566d5f206d45915636345ced9415a17720c567a94ba1126f2",
          "alt": "Composer home: Workshop artwork opens an editorial story."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Explain the three practical steps",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "620f267e555fe99bc08eacd3075211481e0f21b0a66ec89b6135b19bcd5ac70b",
          "alt": "Composer home: Explain the three practical steps."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Group three paths before the examples",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "023962ae9b6ef8835d73fb885409e9300f4bc86b9d1c1c534a8209e24f13ed96",
          "alt": "Composer home: Group three paths before the examples."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Start with a compact task index and real proof",
        "outcome": "Find the first action to make an owned app or return to a working app.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "469e16dd6a8e34e967e2df26845c23ce33ba2a5ec5e026c4be26bf1db2c6eff6",
          "alt": "Composer home: Start with a compact task index and real proof."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/home/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/7"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "current",
      "confidence": 0.5,
      "basis": "The desktop group preferred a visible row of task links. Phone results diverged after reversal, and the released home already leads to Ready and the app library. Keep the current opening.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-ready",
    "project": "Ready",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Ready take?",
    "context": "Understand supported host preparation and choose the next step. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Actual opening at production 36e69a22",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "7f5e37fa2d4e55be241d5be98cd447984af8dca41f1a26d33b68929947c6ae20",
          "alt": "Ready: Actual opening at production 36e69a22."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Put agent paths ahead of the lifecycle diagram",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "2cee080e70602a9aa5dd28e0ec825816605881b557a1efae9b2ccc76d9f5fe02",
          "alt": "Ready: Put agent paths ahead of the lifecycle diagram."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Keep first agent, existing agent and Configure in a persistent rail",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "a0176386d1ebf1efe066fc2302eb2cf0073f9cc12da80145e136c740af3364cb",
          "alt": "Ready: Keep first agent, existing agent and Configure in a persistent rail."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Use tabs for current readiness situation",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "c74b6b14cf2fd1062b78ea908a12b2523e2ff19663bb6365e66e98d892741bf2",
          "alt": "Ready: Use tabs for current readiness situation."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Make the checklist the main work area",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "3bc2d75062d2c97c6abf3b157a6c9d642c494c621a23cf849592e3c97a3bf8d4",
          "alt": "Ready: Make the checklist the main work area."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Explain the lifecycle visually before detailed paths",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "c2839fe52d75218ea86a30c28e615cc9b2254ca1d44eb5c1342dc516430512d3",
          "alt": "Ready: Explain the lifecycle visually before detailed paths."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Show preparation as steps and one hand-off",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "00e801b84f284590ed14bdc45e62d42e2a7318694987a243b7e0dfdfec05b50c",
          "alt": "Ready: Show preparation as steps and one hand-off."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Show the three entry routes together",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "5e099ac5df2cd7afd56c973c4a49a4f15b91d3ebd583018b397fafef46dd941b",
          "alt": "Ready: Show the three entry routes together."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Use an indexed readiness guide with one task selected",
        "outcome": "Understand supported host preparation and choose the next step.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "91b64a285aff3ffc9a1a47f5339a59a0fb0037a621193269168b9048a5a83d2a",
          "alt": "Ready: Use an indexed readiness guide with one task selected."
        }
      }
    ],
    "sources": [
      {
        "label": "Follow-up layout trials and working controls",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/flavors/README.md"
      },
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/ready/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/17"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "design-g",
      "confidence": 0.6,
      "basis": "The same three clear entry routes led both phone rounds. Keep the real readiness workflow and offer its existing Configure path alongside the first-agent and existing-agent actions.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-init",
    "project": "Init",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Init take?",
    "context": "Keep one portable draft from app selection to exported JSON. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Actual opening at production 36e69a22",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "c816fc978039577b04b95c5520ad4f9425fc755e8cded59a108c6a4c0ece0fe5",
          "alt": "Init: Actual opening at production 36e69a22."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Lead with Save and Preview then show the editor",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "ec06f39d99a9322f1334c08536a311dfb867623cd39ca62bb91b21e941d5d1cc",
          "alt": "Init: Lead with Save and Preview then show the editor."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Keep draft actions in a side rail",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "53808fada3fb106fb6421f95150e774353dfdf1e752a59c5603df04cc140c70b",
          "alt": "Init: Keep draft actions in a side rail."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Switch among starting point, draft and export",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "695684c8d7d843f4b79bc6f4281e2c3ce021ef27cedf2e1c08873105dd94b315",
          "alt": "Init: Switch among starting point, draft and export."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Make the editor the main work area beside a live preview",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "a3b450cc67c46408aafba6d88bfa3fb39524e6b27b8dab225e27b7a44288306f",
          "alt": "Init: Make the editor the main work area beside a live preview."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Lead with the preview and open the same draft below",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "1b846c081a8ec7f82e12c0ac902e9616082bbf435e33e23f5621227118cc3001",
          "alt": "Init: Lead with the preview and open the same draft below."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Show the form and dependable next steps",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "7f2ba7fea3a8abe188e527a45a610efe6e8554b418dc88b93955713dfe900006",
          "alt": "Init: Show the form and dependable next steps."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Surface actions above brief and preview as three tasks",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "58bde058513c5db388620c2bf66aff9c196589415bcf0641dfdb3c6ea606209b",
          "alt": "Init: Surface actions above brief and preview as three tasks."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Use a draft action index beside the output preview",
        "outcome": "Keep one portable draft from app selection to exported JSON.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "fd9f0e96a205a5935b77f93a3cb5c615e2280c267fcc05f409ef29ae03eb1d30",
          "alt": "Init: Use a draft action index beside the output preview."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/init/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/21"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "current",
      "confidence": 0.5,
      "basis": "The editor-and-preview arrangement led both phone task rounds. The live form already saved, reopened and exported the tested spec. Preserve its validated inputs and recheck placement with saved and invalid drafts before changing the editor.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-projects",
    "project": "Projects",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Projects take?",
    "context": "Find a working project and take a useful action in its owning product. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Actual opening at production 36e69a22",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "bc45e9f7d55437772edaef47b4f5c46fb3cd7ace3662f7150fc5cd382c30a737",
          "alt": "Projects: Actual opening at production 36e69a22."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Put the flagship and its next action up front",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "655c2d7321942bf5eae20e5f66084a294dfcebc660b7b9e563950119f0a72361",
          "alt": "Projects: Put the flagship and its next action up front."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Browse a project rail beside one working example",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "47519d2ea89ef0512776802222e5cf3d25491b7c663aecc7f5a6251d1749531b",
          "alt": "Projects: Browse a project rail beside one working example."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Use product tabs to switch project scope",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "e0e56cd1907935d5e83d1b7def300f64a476e74fa5f7d7d1110be9c28f77ab5a",
          "alt": "Projects: Use product tabs to switch project scope."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Place direct working product links beside supporting proof",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "e3bb79e79d94773d796acfe702eb54ef985d88248529219e67435ae9572f45bc",
          "alt": "Projects: Place direct working product links beside supporting proof."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Let the Studio library capture lead to the story",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "60d2d802555128d91c125575cb00cda3a652c302aa968c4e2e83fa74a28899af",
          "alt": "Projects: Let the Studio library capture lead to the story."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Clarify how to choose, try and adapt an example",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "95c4e69e1c01fbb70844f873eca47c6d5393632a82f5772f640ee9791a6bd81e",
          "alt": "Projects: Clarify how to choose, try and adapt an example."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Show the three usable project routes first",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "a0269cbf5c2640b80acaee0f8ed685826af0e848dc09c7db0796e2c6c611dc80",
          "alt": "Projects: Show the three usable project routes first."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Use a project index with visible current result",
        "outcome": "Find a working project and take a useful action in its owning product.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "037dcf7f276a791c687557b26bfa7105a7d25dacf54b81dfcb420022dbe7d1e8",
          "alt": "Projects: Use a project index with visible current result."
        }
      }
    ],
    "sources": [
      {
        "label": "Follow-up layout trials and working controls",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/flavors/README.md"
      },
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/projects/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/600"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "design-g",
      "confidence": 0.6,
      "basis": "The working product links led the phone task in both orders, while desktop was mixed. Make the existing signed-out Image Tools path easier to find. Keep the case study and signed-in Open your Studio path.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-gallery",
    "project": "Share gallery",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Share gallery take?",
    "context": "Find published work, inspect a piece, and keep browse context. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Actual opening at production 36e69a22",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "b008c56bc861007e81dfa6739f4030be18fd73e6b118a28f68bdeb6e199bc899",
          "alt": "Share gallery: Actual opening at production 36e69a22."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Explain account and explore art with a lead example",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "98c74314333de0d6070f3959d624c49bd4bf0a2d7d1ba3a52ae35fd105b59ba1",
          "alt": "Share gallery: Explain account and explore art with a lead example."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Keep browse views in a narrow rail",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "663df663266d704b25541ec65bd7e5777815c253ebd31915b5c2d18dc8a0f36f",
          "alt": "Share gallery: Keep browse views in a narrow rail."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Switch Artwork, Films and Liked before results",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "645468c5e6425136827584f48b70de08a4133636a2ee39e7c745c82a3a8b26a5",
          "alt": "Share gallery: Switch Artwork, Films and Liked before results."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Lead with a search and real gallery results",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "f213152250dc74c8aeb4e500291bda405091a157e65b10ebea9c8c8628779d3f",
          "alt": "Share gallery: Lead with a search and real gallery results."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Use a featured artwork editorial stage",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "9b1a57945d3e1b4b6100ff92125a8e548e9bc78434a1eeac9ebf1fc2318e3348",
          "alt": "Share gallery: Use a featured artwork editorial stage."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Make the browsing sequence explicit beside search",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "5bb4782cf7a6d64accdf8c3e6879241fb3caed8c336697cb005339cd0c944aa1",
          "alt": "Share gallery: Make the browsing sequence explicit beside search."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Group artwork, films and liked views before the gallery",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "5b92920f55afa152bda68b6816375d5c4a1afd37531fee9f58e82fd2f3841998",
          "alt": "Share gallery: Group artwork, films and liked views before the gallery."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Show a small browse index and featured work with the search below",
        "outcome": "Find published work, inspect a piece, and keep browse context.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "5899705219618875b8e82555e0a2acd1e416294313df327a907c8d7bf51d0f49",
          "alt": "Share gallery: Show a small browse index and featured work with the search below."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/gallery/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/477"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "current",
      "confidence": 0.5,
      "basis": "The lead-artwork idea consistently helped the desktop task. The phone result changed with order. Keep the live filter and preview because returning to the same search and artwork was verified.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-decisions",
    "project": "Native Decisions",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Native Decisions take?",
    "context": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback. Primary desktop task panel; baseline excludes surrounding private navigation and records. The evidence includes public artwork or the labelled operator note.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "The actual released native panel",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "a932beb8c9739946b99c2542f8252298e3ef52f0ff608100a0e86f9a1a8465db",
          "alt": "Native Decisions: The actual released native panel."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Show the pair directly after the question",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "5ae55039ee2c1b0f90f82584177f101dab48a48d16a5352dc40d64bc9dd27611",
          "alt": "Native Decisions: Show the pair directly after the question."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Dock the recommendation beside the pair",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "bca658d15b862e4da84e33dadf14c2291494ca2db55101b74525717304884de5",
          "alt": "Native Decisions: Dock the recommendation beside the pair."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Use comparison, reasoning and feedback tabs",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "4d7e862588075dda247f5dd976e6b6e28b0788d416b6fea7ac758ecf0ad95dff",
          "alt": "Native Decisions: Use comparison, reasoning and feedback tabs."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Lead with the recommendation and give visual controls a side rail",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "bc3bbf17c034195138b7e65d49ccc5a00523dce07f139ff6caa97e03ef128d22",
          "alt": "Native Decisions: Lead with the recommendation and give visual controls a side rail."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Let the image proof lead before the longer question",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "6cceca9cdf80ae9132030b39fec64c864db12c7b323f10a6c5deac525bc2efad",
          "alt": "Native Decisions: Let the image proof lead before the longer question."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Keep baseline beside a larger selected alternative",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "fd7e3788d6ac2ab048e2c23ce169a4b8f47e1be79120de91f2924075232914cf",
          "alt": "Native Decisions: Keep baseline beside a larger selected alternative."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Use a full-width switch for original or alternative",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "ded942e327654e554b93200fff637c371c86b2511f62516ee047dd8190532e76",
          "alt": "Native Decisions: Use a full-width switch for original or alternative."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Keep the decision and feedback actions above the comparison",
        "outcome": "Compare the baseline and one of eight alternatives, check the recommendation, and choose or leave feedback.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "e01d5918189356be2638a1d7201434b17fa3e4fa9093d21b46af35a010efc0b1",
          "alt": "Native Decisions: Keep the decision and feedback actions above the comparison."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/decisions/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/1432"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "design-c",
      "confidence": 0.6,
      "basis": "The compare-first tab treatment led content, character and continuity in both direct rounds. Put the real comparison near its question. Keep the existing ballot, rationale and saved-response paths.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-inbox",
    "project": "Private Inbox",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Private Inbox take?",
    "context": "Read the exact labelled feedback, identify who acts next and find the original target and reply action. Primary desktop task panel; baseline excludes surrounding private navigation and records. The evidence includes public artwork or the labelled operator note.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "The actual released native panel",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "829b5eb79748aebb336aaa3be62772c57cfac571293e6cead32309ec3a546b2f",
          "alt": "Private Inbox: The actual released native panel."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Lead with next actor and original target above the note",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "e6873378f98b72ecd4b18f32bf43ccdd7ae4130cefca21f809228fd33f4764b3",
          "alt": "Private Inbox: Lead with next actor and original target above the note."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Show full conversation and a compact context sidecar",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "045d9fd93a15b50fa8c046c3d62722e2b84803143a28dc5c1e1b054097842b04",
          "alt": "Private Inbox: Show full conversation and a compact context sidecar."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Switch between conversation, original and reply",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "0cd53ed041bd5ebca7216f8b66fe4f3557e2bec1cc3c622dc56cd6d0b345bd29",
          "alt": "Private Inbox: Switch between conversation, original and reply."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Use an Inbox context rail next to the current note",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "c9719ba1bf8868ca2b46308e871641e9a9f1177dbf47733c2ff4a7318bc546c8",
          "alt": "Private Inbox: Use an Inbox context rail next to the current note."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Put the next action and target first",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "3b38a3815baa6f1f361891a399c43a8587e0f38e5bd3dbfb8071e60c842462b8",
          "alt": "Private Inbox: Put the next action and target first."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Collapse the reply behind a clear summary",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "425bdefeed139663b58a4b6225e74a445fad2b5e79ff78e598f151685992964d",
          "alt": "Private Inbox: Collapse the reply behind a clear summary."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Show original note and next action as peers",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "9d5bc38848a97c29ab7cd1447fe2e848d2696bad4e962ebd62484bb832e40f86",
          "alt": "Private Inbox: Show original note and next action as peers."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Keep the original words visible and open reply only when chosen",
        "outcome": "Read the exact labelled feedback, identify who acts next and find the original target and reply action.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "8d538b9d8f669868ab8f197228e357efb1ab6d6fe10cb2adebfded253f417d7f",
          "alt": "Private Inbox: Keep the original words visible and open reply only when chosen."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/inbox/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/app-composer/issues/117"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "design-g",
      "confidence": 0.6,
      "basis": "The treatment with original feedback and next action led content, character and feasibility in both direct rounds. Separate the visible next actor from the project label, preserving exact words and the existing reply flow.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-studio",
    "project": "Media Studio Image Workbench",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Media Studio Image Workbench take?",
    "context": "Correct, inspect and export one intended image size with the source and revision available. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Released image-first workbench with separate locally processed output",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "cbd4d26124772973bde7103ae0b4b8f5c0f98d85c53f05bc2e994a1d51e16dc9",
          "alt": "Media Studio Image Workbench: Released image-first workbench with separate locally processed output."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Image-led pair. Show before and after first, then corrections and export.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "cb4d99b89a0760b6f8c6898b2da78bfc9ad16000db09cf5f2d4b50c72682f395",
          "alt": "Media Studio Image Workbench: Image-led pair. Show before and after first, then corrections and export.."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Docked inspector. Keep picture and edits side by side at desktop widths.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "cb74dcc9ce87332c5ba614bbb426c3545bf93bed5367086501178f5ad3ae8ba1",
          "alt": "Media Studio Image Workbench: Docked inspector. Keep picture and edits side by side at desktop widths.."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Three steps. Concentrate on inspection and export once the crop is made.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "e04aa9dd016a9caecee4e78158c52c58f7473f6d6dadc6fa1af1a07e350a8913",
          "alt": "Media Studio Image Workbench: Three steps. Concentrate on inspection and export once the crop is made.."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Wipe comparison. Show before and after in one square stage.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "78749dc5e684c08cbe26300ae7a442df057c4fd09749ffc7da91b24503725f22",
          "alt": "Media Studio Image Workbench: Wipe comparison. Show before and after in one square stage.."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Output receipt first. Lead with actual dimensions and the export action.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "04d6c5c701953fba4bc083f914145958236639ff8760ddd4f59f591890330d6d",
          "alt": "Media Studio Image Workbench: Output receipt first. Lead with actual dimensions and the export action.."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Working-image tray. Select the original or corrected item in one large viewer.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "78cba97dc05e0d62db0bc7870227b030fbee843b7eb9603766b72adc93b53715",
          "alt": "Media Studio Image Workbench: Working-image tray. Select the original or corrected item in one large viewer.."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Correction controls first. Protect the edited output as the main canvas.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "ec92dc70970a4161c3d05fe3e75029f7fe9ce4d5613a9b017e2dd39a372f05ed",
          "alt": "Media Studio Image Workbench: Correction controls first. Protect the edited output as the main canvas.."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Touchable source switch. Give the original or output the full preview width.",
        "outcome": "Correct, inspect and export one intended image size with the source and revision available.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "854e877a383c944bd9036e0328e10ad9039ba66887b811f30b7041e210da276f",
          "alt": "Media Studio Image Workbench: Touchable source switch. Give the original or output the full preview width.."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/studio/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/composer-media-studio/issues/183"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "design-h",
      "confidence": 0.6,
      "basis": "The full-width Original and Output switch led phone task, character and continuity in both orders. The production implementation retains the desktop pair and independent output bytes.",
      "method": "submitted"
    }
  },
  {
    "id": "design-review-prints",
    "project": "Prints Desktop comparison",
    "category": "Creative review",
    "tags": [
      "Surface design"
    ],
    "baseline": "current",
    "question": "Which direction should Prints Desktop comparison take?",
    "context": "Use the original pair and saved reasoning to continue an offline selection. Desktop and representative small viewport; matched public task and primary load/result state. Key unsupported controls remain simulated.",
    "maxSelections": 1,
    "allowAll": false,
    "options": [
      {
        "id": "current",
        "title": "Current baseline",
        "pitch": "Released native comparison after saving selected and rejected references",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "The observed source has working controls and known release identity.",
        "con": "The captured viewport covers the stated task only.",
        "capture": {
          "digest": "5b3a44425f8e67e24121d94d4619c05e9907d0f8c992b7353fa3436de0d17143",
          "alt": "Prints Desktop comparison: Released native comparison after saving selected and rejected references."
        }
      },
      {
        "id": "design-a",
        "title": "Design A",
        "pitch": "Keep the large shared comparison and put the saved notes in a disclosure.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "6d736bf8dc85c337b916eee4bda0bed22339a79b1745f51e673730b02a4d9ee6",
          "alt": "Prints Desktop comparison: Keep the large shared comparison and put the saved notes in a disclosure.."
        }
      },
      {
        "id": "design-b",
        "title": "Design B",
        "pitch": "Pair each crop with its own decision and reason directly under the image.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "019f7acd22a2f1b5e561027f4c819d8d75e0f7ef3a7049ed5acf7a2f1a7849d6",
          "alt": "Prints Desktop comparison: Pair each crop with its own decision and reason directly under the image.."
        }
      },
      {
        "id": "design-c",
        "title": "Design C",
        "pitch": "Keep the pair together while a narrow inspector carries the reasons.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "2a7c94a704a40f172d605a8b8f034ee73d8f69eb01145899d755fa3f2b04bed4",
          "alt": "Prints Desktop comparison: Keep the pair together while a narrow inspector carries the reasons.."
        }
      },
      {
        "id": "design-d",
        "title": "Design D",
        "pitch": "Lead with a reference notebook and show the linked crop pair beside it.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "61db4496e6d0d0d61d59825927a85f2df6772df84ccb7271e7a86f6aae583457",
          "alt": "Prints Desktop comparison: Lead with a reference notebook and show the linked crop pair beside it.."
        }
      },
      {
        "id": "design-e",
        "title": "Design E",
        "pitch": "Show the chosen output and reason first, with the rejected context a disclosure away.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "2203d5dfa62ea51467b4408f4078421844cb35a0bb9dcf2fb207ecedc84a9003",
          "alt": "Prints Desktop comparison: Show the chosen output and reason first, with the rejected context a disclosure away.."
        }
      },
      {
        "id": "design-f",
        "title": "Design F",
        "pitch": "Keep the images visible above the current note editor.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "bdaf1fec83b16ace62d8629bcffb4bbd3a9eebb71ce4cf6c9e98e2acac20f07f",
          "alt": "Prints Desktop comparison: Keep the images visible above the current note editor.."
        }
      },
      {
        "id": "design-g",
        "title": "Design G",
        "pitch": "Use a large selected print and show the rejected comparison in a smaller column.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "2a57edb5ef81d730654afea08b4238830e825793fb2b8bd5dfbf71428b388f5f",
          "alt": "Prints Desktop comparison: Use a large selected print and show the rejected comparison in a smaller column.."
        }
      },
      {
        "id": "design-h",
        "title": "Design H",
        "pitch": "Use a saved-reference tray to switch between full-width details and preserve the selected print action.",
        "outcome": "Use the original pair and saved reasoning to continue an offline selection.",
        "pro": "A different arrangement of the stated steps and evidence.",
        "con": "The layout study uses simulated actions and captures one task state.",
        "capture": {
          "digest": "42890411950fbf83cd67bf94864da20d0e7e82e2c878d2dd93489afc34efe8d1",
          "alt": "Prints Desktop comparison: Use a saved-reference tray to switch between full-width details and preserve the selected print action.."
        }
      }
    ],
    "sources": [
      {
        "label": "Capture hashes and Clef results",
        "url": "https://github.com/loftwah/app-composer/blob/main/docs/design-evidence/surface-design-pilot/wave/prints/review.json"
      },
      {
        "label": "Owning issue",
        "url": "https://github.com/loftwah/prints-desktop/issues/25"
      },
      {
        "label": "Public workflow replay",
        "url": "https://composer.loftwah.com/share/workflow-replay"
      }
    ],
    "recommendation": {
      "choice": "current",
      "confidence": 0.5,
      "basis": "The direct task choices changed when the images were reversed at both sizes. Keep the native square comparison and the saved pair, which already delivered a verified original export.",
      "method": "submitted"
    }
  }
] satisfies Decision[];
