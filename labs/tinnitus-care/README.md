# Tinnitus care agent rehearsal

Open the [public rehearsal](https://composer.loftwah.com/tinnitus-lab/care/) to watch a bounded workflow play the patient, clinic and reviewer. The browser and command-line tools use the same rules.

A clinic can run the fictional exercise from this checkout with `pnpm dev` and open `http://127.0.0.1:4321/tinnitus-lab/care/`. The live and local rehearsals use the same fictional event format. Save a replay in one and open it in the other. Files contain action IDs only. Treat these as reproducible exercises, not signed attestations.

## Bring your own agent

Run the following in the repository root inside an isolated folder for outputs. Give an agent the result of `inspect` for its designated role, ask it to choose one offered action, then apply that action. The tool returns a new receipt and records whether the attempted action was allowed. Feed the new receipt to the next turn under the appropriate role. Require the reviewer to independently open the final replay in the browser.

```sh
node labs/tinnitus-care/agent.mjs start withdrawn > rehearsal.json
node labs/tinnitus-care/agent.mjs inspect Patient rehearsal.json
node labs/tinnitus-care/agent.mjs act Patient request rehearsal.json > turn.json
jq '.receipt' turn.json > rehearsal.json
```

Scenario IDs are `standard`, `cancelled`, `ambiguous`, `withdrawn` and `missing`. Roles are `Patient`, `Clinic` and `Reviewer`. The CLI performs no network or file writes. Its role projection is part of the fictional simulation. Use one controlled process per role if you want an agent to have only that projection, because a local process with filesystem access can read the fictional source too.

[Care pilot and evaluation protocol](../../docs/tinnitus-lab/care-pilot.md)
