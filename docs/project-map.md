# Project Map

## Choose the work

For a Maestro round, start with what someone should be able to make, keep or run. App Composer supplies the reusable platform. Maestro is the experience operated with it. Follow the current request and the project focus in Decisions. Read the [owning issue](ambitious-outcomes.md#resume-from-the-owning-issue), reproduce the problem and choose the most useful unblocked step. A release needs its own evidence at the destination. Ask the owner about a change in direction, spending, publication, access or destructive action when it falls outside existing authority.

- **Platform.** Get Ready, Init and discovery lead into configuration, composition and deployment. EmDash and Creator Stacks support administration, Project Map and workspace collaboration. Agents use existing grants. Share presents approved work. Media Studio owns its media operations and independent release.
- **Mini apps.** Spin and Your Top Nine run in this repository. [Spin](https://spin.loftwah.com/) has its own hostname. For a draw problem, start in [Spin](../src/miniapps/spin/App.astro) and [its session API](../src/pages/api/spin.ts). For board edits, start in [Your Top Nine](../src/miniapps/top-nine/App.astro). The pages import these packages. Dock Drop, Hello World, Paperwork, LDraw, Launch Kit, Link Check, Carry / forward, Here / there (Guestbook) and Linkarooie have independent sources. Keep Carry / forward fictional under [#31](https://github.com/loftwah/app-composer/issues/31). Only Guestbook and Linkarooie also have [mounted revisions](../composition.lock.json). Verify each standalone and mounted destination separately.
- **Wider portfolio.** Fighter, LoftwahFM, Bubbles, Protocol 11, Shoalshot, Bogan Hustler, MAX and Foilbury retain their own priorities. Use them as integration customers where relevant. For example, test the LoftwahFM player when changing Maestro widgets. Leave player features to its own roadmap. A project in Share, Project Map or a dated inventory carries no authorisation to start work. Keep paused and retired projects historical.

The [map inventory](../src/lib/project-map-inventory.ts) joins the [app catalogue](../src/lib/apps.ts), [Spin discovery](../src/lib/spin-origin.mjs), composition lock and historical records. Run `node --input-type=module -e "import {projectMapInventory as map} from './src/lib/project-map-inventory.ts'; console.table(map.map(({id,role,sourceRepository,delivery}) => ({id,role,sourceRepository,delivery})))"` to see current routing. When a product moves, [check the old deployment for continuing costs](finops-attribution.md#check-costs-when-a-project-moves), update its owning source and check `node --test tests/command-centre.test.mjs`. A source link never expands repository access. Keep private priorities in Decisions.

## Inspect the evidence

[Open the native map](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map) or [play a public replay](https://maestro.loftwah.com/share/project-map).

The picker draws from the [dated Woodhouse inventory](portfolio/woodhouse-inventory-20261116.md), connected apps, maintained public source and named research or reference projects. Project understanding gives the purpose, its source and, where recorded, the date, state and what still needed checking. Paused and retired projects retain their history. Public repositories have a bounded GitHub sample. A public dossier can appear without access to the project's internal source or issues.

Choose a project and an issue from its bounded GitHub sample. The map remembers the station and issue number in its address. Review and production show independent observations for the project. A release receipt is only presented as a live check when the receipt records one for that revision. Use Decisions to persist project focus.

## Check the release before choosing a fix

For a Linkarooie problem, run `node --experimental-strip-types scripts/check-project-release.mjs showcase` in an App Composer checkout. For other mini apps, use the [map ID in the agent guide](https://maestro.loftwah.com/agent.md). Each command reads public build records without credentials. Open `release.tree` for the exact source reported by the serving app and `mounted.tree` for the installed copy. A catalogue manifest can still refer to an older reviewed revision. Spin and Your Top Nine use Composer’s release.

- `observed` gives a revision to compare with the owning source. Repeat the reported task in the app.
- `same-revision` means the standalone and mounted copies agree with the lock at the served Composer commit. Check the affected task in both.
- `separate-revisions` means the mount agrees with that lock and the standalone differs. Compare both changes before considering a promotion.
- `mount-mismatch` means the installed copy differs from the served lock. Check the deployment and installation first.
- `unknown` leaves the comparison open. Check the recorded URLs and confirm the checkout contains the served Composer commit.

To see which copy changed, save the first check locally. After the next release, compare it with a fresh read.

```sh
node --experimental-strip-types scripts/check-project-release.mjs showcase > before.json
node --experimental-strip-types scripts/check-project-release.mjs showcase --since before.json
```

Read `comparison.changes` alongside the current status. If only Composer and the mount changed, follow the mount’s diff to see what reached the installed copy. A missing revision or unsettled installation leaves that comparison unknown. The earlier observation comes from your file. Keep it with the reproduction steps.

Share the result and the steps to reproduce the problem. A build record alone cannot establish that the task works.

## API and agent use

| Job | Existing interface | Authority and result |
| --- | --- | --- |
| List project context, or read one project by ID | `GET /_emdash/api/plugins/composer-stacks/commandCentreRead?view=portfolio`, optionally with `&project=bubbles` | Admitted creator. Returns `composer.project-context/1` with the same names, summaries, lifecycle and dated public evidence as the picker. Use `role`, `sourceRepository`, `delivery`, `mount` and `verification` for routing. Only `repository` enables the GitHub sample. Follow `maestro.focusDecision` in EmDash for the current focus. No provider request. |
| Read the project and source evidence | `GET /_emdash/api/plugins/composer-stacks/commandCentreRead?repo=loftwah%2Fapp-composer` | Admitted creator. Returns the `app-composer.command-centre/3` envelope with allowlisted project IDs and bounded observations. |
| Hand off a GitHub issue | Copy the brief at the Hand off station, then use the agent's existing GitHub connection or CLI. | The agent acts under its own existing project access. The issue and resulting PR are the records to return to. |
| Discover workspace rules and private run receipts | `GET /_emdash/api/plugins/composer-stacks/workflowsRead?action=list&workspace=WORKSPACE_ID` | Admitted creator and current workspace member. Read the `composer.workflow/1` response, the workspace role, account, environment and recipe revision. |
| Enable, pause, scan or retry a workspace rule | `POST /_emdash/api/plugins/composer-stacks/workflowsWrite` | Current editor or owner. Existing native origin, authentication and request checks apply. The same [typed commands](../src/lib/workflow-contract.ts) power the map and the Workflows screen. |
| Submit a formal scoped proposal | [Agent connection guide](agent-connect.md) | The existing grant supports reading its scope and briefing and submitting a proposal in an eligible local or Preview environment. |

Native workflow calls use the signed-in Composer admin origin and `X-EmDash-Request: 1`. All results are under `data` in the successful EmDash response. Use the exact confirmed workspace and recipe revision from the most recent read. For example, to turn off an existing summary recipe, send:

```json
{
  "action": "save",
  "workspace": "workspace-id-from-list",
  "recipe": "release-summary",
  "expectedRevision": 3,
  "name": "A summary after publication",
  "enabled": false
}
```

A stale revision requires reading saved state again. Use the resulting snapshot to confirm the new revision and state. The Map's automation controls explicitly target your default workspace. Select another workspace from Workspace access. Use Workflows to scan missed events or inspect the full run history.

These rules prepare private drafts or attention items after supported native events. They stop capturing new events when paused. The recipe's scope, event conditions and recovery are described in [Native workflows](workflows.md). The public replay only reads published evidence. The agent handoff is a brief for an existing agent. It has no hosted agent run or stop control.

## Ask for a change and review the result

Suppose a guestbook says “Done” after someone submits an entry. You want to tell them when they can leave the page. The map's Hand off station gives you project context. To ask a connected agent for a specific change, open [Agent proposals](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/proposals), choose **Use an existing connection** and check the workspace, app, account and environment. Choose **Ask for a proposal** on that connection.

Enter a goal like this one.

> Explain what happens after a guestbook entry is saved. Tell the visitor when they can leave the page. Avoid promising publication.

Select **Prepare brief**. Composer checks the connection again. Read the scope, then choose **Copy brief** and paste it into your agent. If clipboard access fails, copy the selected text manually. Give the agent only the approved source and dated observations for this project. Keep credentials out of the brief.

| Action | Who can do it | Record or limit |
| --- | --- | --- |
| Choose a station or issue, copy or download a map brief | A reader of that map | The address records the selection. The clipboard or file stays local. Neither grants access. |
| Prepare a proposal brief | The current workspace owner named on an active connection | The goal stays in the page until you copy it. The scope comes from the saved connection. Site administrator access is unnecessary. |
| Check scope, read a briefing and submit a proposal | The connected agent on its local or Preview grant | `agent_capabilities` locally or `agent_scope` in EmDash, then `agent_brief` and `agent_submit`. The [typed contract](../src/lib/agent-proposal-contract.ts) uses `composer.agent-connection/1` and `composer.agent-proposal/1`. |
| Inspect the result | A member of that workspace | Refresh the queue or use `proposalsRead?action=show&workspace=WORKSPACE&proposal=ID` under the same plugin API. Compare the ID, version, digest, source and evidence with the agent's receipt. |
| Request changes, reject or accept | A named human reviewer who still has the required workspace role | `proposalsWrite` with `action: review` requires the exact version, digest, environment and a reason. Acceptance requires a current owner and live grant. A designated editor can request changes or reject. Viewers cannot decide. |
| Pause or resume a rule | Workspace owner or editor | Use the workflow controls above. A proposal connection cannot manage rules, cancel an external agent, publish, spend or administer the site. |

The agent can create up to 30 briefings and 30 proposal versions per minute per grant. If a submission times out, repeat the exact input. If a reviewer requests changes, submit the revision with the same proposal ID. Reopen the record after a conflict. Revoking a connection stops future agent operations and blocks acceptance. Review history remains available. Acceptance records a decision. It leaves the source untouched.

[Replay the fictional guestbook](../tests/ordinary-proposal.browser.mjs) from the repository root with dependencies, Chrome and Playwright installed. Run `node scripts/identity.mjs`, `node tests/ordinary-proposal.browser.mjs` and `pnpm test:agents`. The replay mounts the native controls against isolated SQLite data, drives the local MCP endpoint over stdio and compares two copies from the first receipt. It supplies fictional session identities locally and makes no hosted request.

### Which app comes first?

In **Creator stacks**, make a draft and choose **Make a page for an event** on the empty page. You can introduce the host first or invite a message straight away. Select **Put first** beside the app you want visitors to see. **Preview this order** shows the app descriptions. Select **Back to save draft**, save, then bookmark **Reopen saved stack**. The link opens the current saved revision for a workspace member. Saving leaves the public page alone.

An owner with a proposal connection for a visible app can ask for advice. Open **Ask an agent or check its reply**, check connections and prepare a brief. Copy it to the connected agent. The brief includes that app's position and the visible count. It omits the other apps and the page copy. On return, check replies and compare the proposal ID, version and digest with the receipt. Open **Agent proposals** for the evidence, decisions and older records. The stack shows matches from the latest 20 workspace proposals. A new saved revision needs a new brief.

Other editors can use the [ordering and reply helpers](../src/plugins/stacks/visitor-plan.ts) with the [visitor panel](../src/plugins/stacks/visitor-panel.tsx). Keep instance IDs and hidden positions stable. Match one investigation to the saved stack, revision and instance, then check the current grant and workspace. The owner chooses the order and saves through the usual revision check. Advice cannot edit or publish the page.

Run `node tests/visitor-plan.browser.mjs` to replay the handoff on a fictional event page, including the return from a second device, an outdated tab and a read-only member.

## Inspect a game capture

In Command centre, open [Bubbles](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map&project=bubbles), [Protocol 11](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map&project=protocol-11), [SHOALSHOT](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map&project=shoalshot) or [Fighter](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map&project=fighter). Under **Developer**, choose one summary JSON file. Compare the source, build, capture ID, revision and result with the local run. Check the SHA-256 against the native file in the game. A match identifies those bytes. It cannot establish that a game ran, a score is valid or a replay is complete.

The panel reads the file locally. **Clear capture** removes the current view. The [summary format](../src/lib/game-capture.ts) carries up to 40 facts and ten reproduction steps from at most 60 seconds, in 16 KiB. It omits raw events, player saves and images. Truncation counts and replay limits come from the game. Treat all imported fields as untrusted.

To ask a connected agent to compare the same report, expand **Prepare for an agent**. Read the input first. **Copy inspection input** copies the summary to the clipboard. Send it only to an authorised recipient. The agent calls `composer-game-capture__inspect` with the exact project, environment, capture ID and report string. This stateless tool performs no game actions, fetches no game data and stores no reports. Revocation prevents further calls. It cannot recall copies a recipient has already received.

The EmDash tool requires an administrator's active named token with only `mcp:tools:composer-game-capture` and at most 30 days remaining. Its name must match `capture:PROJECT:ENVIRONMENT:CAPTURE_ID`. Existing proposal or project evidence connections cannot be used here. No live connection or new token is required to inspect the file locally.

For an isolated client replay, run `node --test tests/game-capture.test.mjs`. To check a fictional capture through a stdio MCP client, set the command to `node` and arguments to the absolute path of [capture-stdio.mjs](../tests/helpers/capture-stdio.mjs), then the project, environment and capture ID from your fixture. The test transport calls the installed plugin handler with a disposable SQLite grant for that selection. A different ID must fail. This tests the local handler and client, without using hosted credentials.

## Inspect Spin’s technical details locally

Choose **Copy technical details** in Spin and save the exact text in a private JSON file. Check that you recognise the build before sharing. A local MCP client can run `node scripts/spin-support-mcp.mjs FILE SHA256 BUILD` from this checkout. Supply the absolute path, the file’s SHA-256 and the expected 40-character build commit. The client calls `inspect_spin_details` with no arguments. Close the reader when finished.

The reader checks the same file on every call and stops accepting reads after ten minutes. It reports counts and entry positions without names. It cannot replay the draw, establish fairness or tell whether a session has changed since the copy.
