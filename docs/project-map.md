# Project Map

[Open the native map](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?view=map) or [play a public replay](https://maestro.loftwah.com/share/project-map).

The picker draws from the [dated Woodhouse inventory](portfolio/woodhouse-inventory-20261116.md), connected apps, maintained public source and named research or reference projects. Project understanding gives the purpose, its source and, where recorded, the date, state and what still needed checking. Paused and retired projects retain their history. Public repositories have a bounded GitHub sample. A public dossier can appear without access to the project's internal source or issues.

Choose a project and an issue from its bounded GitHub sample. The map remembers the station and issue number in its address. Review and production show independent observations for the project. A release receipt is only presented as a live check when the receipt records one for that revision. Use Decisions to persist project focus.

## API and agent use

| Job | Existing interface | Authority and result |
| --- | --- | --- |
| List project context, or read one project by ID | `GET /_emdash/api/plugins/composer-stacks/commandCentreRead?view=portfolio`, optionally with `&project=bubbles` | Admitted creator. Returns `composer.project-context/1` with the same names, summaries, lifecycle and dated public evidence as the picker. No provider request. |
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
