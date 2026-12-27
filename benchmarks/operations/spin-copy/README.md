# When Copy link fails

Open [Game Night](https://spin.loftwah.com/?example=game-night) and try **Copy link** with clipboard access denied. The result link should be selected for manual copying. Press Escape, try twice, let the second write finish and then let the older one fail. The success should stay on screen.

**Use the running browser for clipboard behaviour.** Keep design tools separate for now. The keyboard and touch tests can verify the actual selection, permission failure and order of events. A motion prototype might still earn its place for drag and release. No design tool won this trial.

## One brief, four routes

| Route | Chrome 1440 and WebKit 390 after one refused write |
| --- | --- |
| Existing implementation | Share opened on Close. A second copy attempt was needed to select the link. |
| Existing Stitch wheel | Quick flip produced a result. Copy Result displayed “Verdict copied” even though the stub rejected the write. |
| Origami Studio | Blocked. No installed editor or local MCP connection. |
| Stitch and Origami | Blocked at the same step. No direct interchange assumed. |

We reused the existing editable Spin screen in the owner’s Stitch project. We matched the task, not the data or implementation. The draft used a local verdict and a different choice list. Its remote styling dependencies were disabled. Tailwind was unavailable, so no visual ranking follows. [Timings](trial.json) include page creation through inspection after a 220 ms wait. The draft ran locally, the reference over HTTPS. Neither generation time nor total design effort is known. No generation, new licences, credits, installs or hosted tools were purchased. Original generation costs and tokens are unknown. Owner satisfaction remains open in Decisions. We used simulated clipboard events and browser viewports.

### Repeat

1. Use the [Google Stitch CLI](https://github.com/google-labs-code/stitch-skills) with existing access. This trial used @google/stitch 0.12.1 (Apache-2.0 CLI, Node 20 or later). `stitch mcp start` answered tools/list with find, get, create, delete, edit, generate and URL tools. The CLI licence does not grant publication rights to project assets.
2. Use `stitch find projects`, then `stitch find screens --project "$PROJECT" --fields id,title`. Choose **Spin Decision Desk · Interactive Wheel**. The raw download required authentication. `stitch serve --project "$PROJECT" --port 43199` made the existing screen available on loopback. Check its exported HTML digest against the trial before comparing. Keep source and screens private. Use a clean context, block external requests, and stub clipboard writes before navigation. Activate Quick flip, then Copy Result. Record whether it reports a successful write and whether the result is selected.
3. [Origami source f211ebb](https://github.com/facebookincubator/origami-oss/tree/f211ebba454bdd5dd35f3d55a9438d14d4bfcaee) is Apache-2.0. It includes the [editor MCP operations](https://github.com/facebookincubator/origami-oss/tree/f211ebba454bdd5dd35f3d55a9438d14d4bfcaee/Apps/Diamond/Editor/EditorMCP/EditorMCP). The Mac has Apple silicon and Xcode 26.2 under an explicit developer directory, with Command Line Tools selected by default. The source build downloads dependencies and builds the editor. No new install or grant was authorised. Do not count the source listing as a working session. If an editor is available, model result ready → copy requested → refused → link selected. Compare against the same sequence before considering headless rendering.
4. Run `node tests/spin-copy.browser.mjs 'https://spin.loftwah.com/?example=game-night'` with Playwright and browsers installed. Set PLAYWRIGHT_MODULE to an absolute module path if needed. This test replaces clipboard writes in isolated contexts and sends no messages. The repaired implementation selected the exact attempted link and preserved the newer successful write at all three sizes. Replay recorded results with `node benchmarks/runner.mjs --suite SPIN-COPY-01`.

No project source, draft screenshots or generated UI was copied into Spin. The production change reuses the native link field, share dialog and status.
