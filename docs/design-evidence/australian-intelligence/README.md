# Australian Evidence Desk — four working design studies

Owning issue: [App Composer #1477](https://github.com/loftwah/app-composer/issues/1477).

Research checked **2026/11/29 AEDT (UTC+11) / 2026/11/29 UTC**. This is a code-native design study for the existing Composer Decisions/research/Share workflow. It is not a production application, a connection to private Composer records or a measured civic outcome.

## Open and compare

Open `index.html` in a browser. It is self-contained and makes no network requests to render. The source links open the original public evidence when selected.

| Candidate | Local URL suffix | Different design premise |
| --- | --- | --- |
| A — Decision brief | `?view=a` | Lead with the useful result, a short explanation, an explicit recommendation and the strongest counterargument. Evidence coverage, other options and the publication boundary follow. |
| B — Evidence atlas | `?view=b` | Lead with a source-coverage heat map, interactive evidence-layer details and geographic limitations. |
| C — Compare options | `?view=c` | Put four experiments beside each other, with the intended benefit, strongest limitation and measured outcome. Mobile uses full option summaries. |
| D — Action board | `?view=d` | Explain a bounded experiment as evidence → next-step tool → comparison → publication, with honest current states. |

All four use the same sources and factual content. The user specifically requested four alternatives for this task; this study does not manufacture extra candidates to satisfy the separate eight-design programme.

**Provisional recommendation: A as the public entry point**, with the source-coverage matrix from B, the option comparison from C and the experiment detail from D available as deeper views. This is an agent judgement, not a Clef result or an owner decision.

## Working behaviour

- Four concept controls update the local URL and rendered composition.
- Plain-language and technical TL;DR tabs support keyboard arrows and a roving tab stop.
- The theme control switches dark/light presentation without storing a preference.
- Evidence layers in B change the source explanation and relevant limit.
- Source, methodology and publication disclosures expand on selection.
- A exports the public brief as Markdown. It contains public sources and the proposal only.
- The real GitHub issue and original source links remain ordinary links.

There is no analytics, local storage, account state, private feedback, simulated publication action, owner voting or API write. The page states the missing production connection and the unrun Clef assessment.

## Content and publication boundaries

The first proposed experiment is a skills and apprenticeship navigator. Its measurable hypothesis is that someone can reach a correct official next step with less effort. The existing Jobs and Skills Atlas is a substantive baseline, not an absent capability to rebuild.

The heat map is explicitly **qualitative source coverage**, not statistical shortage severity or an invented local score. No statistical series has been ingested. A future geographic layer must carry its metric, unit, time period, supported geography, classification, source revision and missing-data treatment. Metropolitan IVI data must not be represented as a Sunbury-specific measurement.

Public Decisions should be explicit, versioned snapshots. Publishing the selected brief must not expose private feedback, private attachments, account details, prior response history or later private revisions. A public model recommendation does not count as an owner verdict or satisfaction.

## Review method and status

The assessment axes are task clarity, source visibility, public/private clarity, visual character, mobile use and actual interaction. Clef has **not run** on these designs. No score is invented. The first implementation remains a reviewable local study.

The inline JavaScript passed `node --check`. A code reviewer identified an external-link listener issue and insufficient light-theme accent contrast; both were corrected before handoff. Orange brand/button surfaces use Composer’s canonical `#fc5b05`; light-theme accent text uses a darker colour for readability.

Local Playwright is installed, but its Chromium executable is missing. The system Chromium launcher points to a missing binary. An attempted official headless-shell download returned network HTTP 403. **No local browser capture or browser interaction result is claimed from that attempt.** The cloud browser also rejected local-file navigation under its security policy. No bypass was attempted. Actual rendered evidence remains outstanding.

First edit: **2026/11/29 13:23:12 AEDT (UTC+11) / 2026/11/29 02:23:12 UTC**. This four-direction design exploration exceeded the routine 120-second change target. The main bottleneck after authoring was the unavailable local browser; code generation, research and design review also form a larger scope than a routine release. There is no claimed production release.

## Reproduce captures on a browser-enabled runner

Run `python3 capture.py` with an installed Playwright Chromium, or `python3 capture.py --browser-executable /path/to/chromium`. The script captures all four candidates in dark/light at desktop 1440×1000 and phone 390×844, checks horizontal overflow and console errors, and exercises the actual local controls. It writes only under `captures/` and closes its browser.

`overview.html` is a four-up contact sheet made from the local HTML views, so it remains inspectable without raster assets. The coordinating agent must inspect actual pixels before claiming visual acceptance.

## Clef preparation on the authorised runner

After successful real captures, run `node docs/design-evidence/australian-intelligence/prepare-clef.mjs` from the repository root. It requires the actual PNG files, checks their dimensions and documented input bounds, and writes inputs plus hashes without making an inference call. The desktop and phone inputs each compare four candidates in forward and reverse image order.

Use the existing runner, with the installation’s existing authorised secret injection:

```sh
node --env-file=.env scripts/evaluate-decision-research.mjs --visual docs/design-evidence/australian-intelligence/evaluation-inputs/desktop/visual.json
```

Desktop and phone inputs have separate directories because the existing evaluator writes `clef-visual.json` next to its input. Preserve each run in a new directory before a later repeat; do not overwrite earlier receipts. Preserve the source/capture hashes and label model preference separately from the owner's response. The checked-in `evaluation-status.json` records the actual not-run state of this session.

## Acceptance and integration

The source-level study belongs to #1477. Shared native publication remains with #1432, variable-count design capture comparison with #1463, and public proof with #613/#477. This code does not relax permissions, add a public data endpoint or migrate a database. The production issue remains open until the selected public Decision and its real user journey are implemented and verified.
