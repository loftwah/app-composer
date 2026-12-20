# Keep the artwork. Show the tool.

[Flavors trial #2290](https://github.com/loftwah/app-composer/issues/2290) · 20 December 2026

Projects invited visitors to try Image Tools. The link sat inside a collapsed build record. The selected change puts a 44 px link in the existing opening actions. At 390 px wide it starts 736 px down, within the 844 px screen. The preview, the signed-in Studio path and build record stay in place. In Get Ready, keep the current layout. Its existing-agent link already starts at 362 px. Two decorated headings pushed it to 489 and 483 px.

## Evidence

Open the [Projects phone](projects-390.webp) and [desktop](projects-1440.webp) sheets or [Ready phone](ready-390.webp) and [desktop](ready-1440.webp) sheets. Read across each row, then down. The order is current, A through H, then selected. Desktop captures are reduced to fit. The selected Ready capture repeats the current layout.

The [Projects comparison](../surface-design-pilot/wave/projects/review.json) and [Ready comparison](../surface-design-pilot/wave/ready/review.json) contain the earlier Clef rounds. The same two [native Decisions](../../../src/data/portfolio-design-reviews.ts) link here. This follow-up does not replace their choices, cast a vote or reuse earlier scores for new variants.

The fixed briefs were “Find the signed-out Image Tools path and keep the project preview usable” and “Find the existing-agent route and download the browser check”. Keep the current content, navigation, artwork, fonts and working controls. Retain Maestro colours. No new data, sign-in or submission.

The [source](trial.mjs) applies each option to real local pages. A–D use the existing design language to test an action rail, stacked opening, vertical action list and compact title. E–F adapt the Riso poster heading and angled stamp. G–H try Lumen framing around the opening or the action group. All eight add the same Projects shortcut at the end. The selected link sits earlier, with the existing arrow. The test isolates a layout family, not individual CSS properties. The stacked opening reached the link early but demoted the working preview. A visual frame around the actions cost space. The simpler shortcut addresses the actual missing step.

From a local development checkout run the following against its loopback port. Use a fresh directory.

```sh
node docs/design-evidence/flavors/trial.mjs /tmp/maestro-layout-trial 4321
```

[60 observations](observations.json) across 390, 820 and 1440 px. All 30 project states switched previews, restored the first preview and exposed a focusable link to the same destination after opening the record where required. All 30 setup states followed the link by keyboard, selected a browser task and downloaded Markdown. No horizontal page overflow. Reduced motion, dark theme, isolated Chrome. Two-frame layout observations ranged from 24 to 84 ms with a 45 ms upper median. This is browser timing, not generation or human speed. No independent reader or new Clef call. No provider charge. Chat token counts unavailable.

## Reference access

The free [Riso](https://flavors.design/shad/riso) and [Lumen](https://flavors.design/shad/lumen) Style Kits exposed their DESIGN.md export dialogs without sign-in. SHA-256 of visible dialog text was respectively `6db0aff481068e2a4b11affd2bb008b111185d1e5b2df4c269a7b09857a8f40f` and `eacd0af704de5f937b0a63e4510170c328c63002249446814350af0f4ce35783`. The [terms](https://flavors.design/terms) allow adaptation in projects and constrain redistribution. No third-party source, fonts or kit files are included. Free gallery entries Lunear and Zedative requested sign-in on download. The kits provided a separate working Markdown path.

The [documented API](https://flavors.design/llms.txt) lists catalogue search and detail tools including source and tokens. Streamable HTTP initialization returned 401 without credentials. Tool discovery and authenticated calls were blocked. The vendor lists API keys and OAuth with separate read and write scopes. [Pricing](https://flavors.design/pricing) lists Pro at $9 monthly or $49 annually, with authenticated API access for coding clients. [Privacy](https://flavors.design/privacy) covers key metadata and operation counts. Numeric account limits remain unknown. No account, key, installation or subscription was created.

**Adapt the direct action. Defer MCP.** Neither reference improved access enough to justify a second visual system. We cannot compare authenticated latency or tool output until access exists. If retested, use the same two briefs, read-only scope and matched screenshots before considering a subscription.
