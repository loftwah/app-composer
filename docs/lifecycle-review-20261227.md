# Reopen the version you chose

On [Init](https://maestro.loftwah.com/init), keep a named version of a Linkarooie profile and its Guestbook. Choose Review, then edit the title while the read is pending. On de341985 the old review could still take focus and offer to replace the new draft. This reproduced in WebKit. No replacement happened without a click.

## Review method

[Composer #519](https://github.com/loftwah/app-composer/issues/519) follows the [November review](untangle-20261106.md). The older OpenCode copy was removed in #1900. Use the single reviewed [Caldo method](../.agents/skills/untangle-codebase/PROVENANCE.md) and [state map](../.agents/skills/implicit-state-machines/PROVENANCE.md). Invoke both by name for this bounded task. Leave optional comment and test sweeps out. Keep each project's instructions and permissions.

For a separate app, bring just these files from a reviewed Composer revision into a disposable clean clone when needed. Run from the full clone root with COMPOSER pointing at Composer and REV at the reviewed commit. Stop on a name collision. No global install, build hook or runtime dependency.

```sh
(
  set -eu
  a=.agents/skills/untangle-codebase
  b=.agents/skills/implicit-state-machines
  test ! -e "$a" && test ! -e "$b" || exit 1
  git -C "$COMPOSER" archive "$REV" "$a" "$b" | tar -xk
)
```

On 27 December both methods were absent in the starting app trees. With that exact file set in disposable source snapshots for all eleven repos below, fresh Codex 0.174.0 skills/list found both enabled project paths. OpenCode 2.3.2 skill.list returned both matching bodies after initial discovery. An immediate one-shot list returned empty. No extra model calls. Applied both methods to each row. The source scan covered first-party browser, server, SQL and script files. Generated assets, dependencies and calculations received no line-by-line review. There were no open PRs at inspection. These are selected lifecycle families and evidence, without a general assurance claim.

## State catalogue and decisions

The table uses the baseline at de341985. Each row identifies one risk and the owner that decides the next transition. Keep these native except for the two typed client changes. No new retry engine. Dropping a stream or closing a tab stops observing, without establishing a remote cancellation.

| Family and source | States, events and decision |
| --- | --- |
| Get Ready and Init · src/lib/ready-session.ts:5, ready-progress-client.ts:125, init-client.ts:132–170 | Missing → validated local report or rejected import. Dated observations cannot provision. On save re-read the draft under its browser lock. A mismatch keeps both edits and offers export. Refactor the separate version read below. |
| Access · src/lib/workspace-access.ts:194, agent-proposals.ts:284–356 | Invited → active, revoked or expired. Check current workspace and grant on use. Reject stale membership, never copy an old role on switch. |
| Proposals · src/lib/agent-proposals.ts:1339,2071,2246 | Submit → review → revise or accept → separate handoff. Repeated submission returns its version. Changed digest or lost owner role refuses review. Execution and verification have their own records. |
| Connections and media · src/lib/connections.ts:88, media-capability-runtime.mjs:104,255,391,858 | Recheck scope and project before dispatch. One job per workspace and request ID. After timeout inspect the stored job and pending provider identity before retry. A local stop cannot undo admission. [Studio #65](https://github.com/loftwah/composer-media-studio/issues/65) owns provider internals. |
| Pins and release · scripts/mount-promotion.mjs:7, check-project-release.mjs:46–61, src/lib/delivery-runs.ts:95 | Active/staged pair → acquire slot → recheck before upload. A competing release waits. A failed build releases only its own slot. Absent or changing identity stays unknown. Re-read source and both mounts before claiming verified. |
| Share and visibility · src/lib/share-approval.ts:587, member-contribution-bridge.ts:60, activity-insight.ts:178 | Private snapshot → approval scoped to content → separate delivery receipt. Reconcile an uncertain publication by identity. Changed public population or unpublished stack suppresses its projection. |

## App owners

Each name is the repository under github.com/loftwah and a sibling checkout under gits. Each independent app owns its Worker or static release and its AGENTS.md, except Dock Drop which uses its README. The shared opt-in method above passed in each. All independent main revisions matched their deployed records at baseline. No standalone code, pins, data or permissions changed. The first two use Composer’s release. Migration Map is an additional local editor in the same source. The app catalogue, project map and composition lock determine routing.

| Owner and revision | Workflow traced and verdict |
| --- | --- |
| app-composer · Spin · src/lib/spin-session.ts:63–87 | Open → advance or finish. Owner, expiry and D1 revision guard each insert. Duplicate spin returns current session. Keep native. |
| app-composer · Top Nine · src/browser/share-experiences.ts:2529–2654 | Capture board → encode → persist. Busy rejects double submit. Fingerprint names only the saved board. Clear writes a tombstone so old local storage cannot reappear. Share transaction cleanup with Init. |
| app-composer · Migration Map · src/miniapps/migration-map/editor.ts:231 | New import or cancel supersedes a pending file by generation. Rejected files preserve the plan. Keep native. |
| app-composer-guestbook 16871d2b · src/app.ts:195–250 | Pending upload → insert or clean up the file. Moderation checks revision before deletion. Keep app-owned media and D1. Mounted at the same pin. |
| app-composer-showcase 8867bb4e · src/achievements.ts:51–55 | Edit → compare collection revision → accept or conflict. Keep server ownership. Mounted at the same pin. |
| app-composer-paperwork f9de5ccb · src/document.ts:96, src/find.ts:74–145 | Local PDF open and search. A new search drops earlier results by generation. Keep document bytes local. |
| app-composer-launch-kit 16bb9c28 · src/client.ts:165,657–685 | Start or replace comparison. Abort prior viewer work independently of the current preview. Keep native. |
| app-composer-ldraw 6eaaea2a · src/App.tsx:468–482 | Check session and drawing revision before and after asynchronous restore. A new edit wins. Keep native. |
| app-composer-linkcheck ac90c8d0 · src/batch.ts:211,413,460 | Admit targets → run bounded batch → return typed outcome per URL. Keep Effect here for concurrent requests, deadlines and retries. |
| app-composer-hello ea7b383c · src/browser/navigation.ts:170–247 | Read → compare saved copy → save or clear. Another tab’s change leaves download available. Keep native. |
| app-composer-state d8aa8a7f · src/browser/client.mts:34,370 | Fictional only. Compare last seen copy before saving. Keep #31 restrictions. |
| app-composer-ready-example 3c9fe056 · public/brand/reference.js:17–27 | Theme read and preference write. Leave this lightweight display state alone. |
| app-composer-dock-drop 662cc5af · public/game.js:45–64,521 | Home → play → pause or end. Optional score persistence, separate validation before applying a route. Leave local game state alone. |

## Confirmed transition and repair

1. At src/lib/init-versions.ts:74 the old Review handler waited for IndexedDB. It had no revision yet. A later edit at init-client.ts:265 dismissed the previous preview.
2. The earlier read then entered reviewFile at line 608, advanced revision and became the newest choice. The list refresh generation only guarded list rendering. A later file could lose its place too.
3. Start the revision at selection instead. A discriminated upload or saved-version source supplies the bytes. Discard superseded results before validation and again after reading text or decoding a picture. Only explicit replacement fills the editor. Save remains separate.
4. Top Nine and Init had different rules for a blocked database. One short-lived transaction now owns open, blocked, abort, commit and cleanup. A late unblock cannot start a rejected write. Retain both version-1 schemas, separate databases and app-specific validation. Do not move the draft, grant or billing state into a generic controller.

## Evidence at 18b9882f

Across both consumers, Init client and the new helper, nonblank runtime lines fell from 1,023 to 1,012. TypeScript branch sites rose from 329 to 332 counting conditions, loops, catch, cases, ternaries and short-circuit operators. The largest function, reviewFile, rose from 47 to 50. getFile went from two to four. Casts, non-null assertions and explicit any stayed at 147 combined. This misses the 50–75% reduction trial. Keeping the stale and blocked guards mattered more. The two open paths now have one implementation. Independent minified esbuild browser entry sizes changed from 660,296 to 660,745 bytes for Init and 2,732 to 2,709 for the Top Nine draft module. No extra server query, request, logging or runtime package. No latency claim. Effect would add a dependency without owning the browser commit event. Keep native here and retain [Woodhouse’s independent review](https://github.com/loftwah/woodhouse-new/issues/269).

Run tests/init-review-race.browser.mjs against an origin with PLAYWRIGHT_MODULE set. Chromium at 1366 and WebKit at 390 exercised delayed reads, a newer file, cancel and intentional reopen. init-versions and init-tabs also covered a paired profile and Guestbook, second edit, original handoff, pictures, blocked storage and conflicting tabs at 320, 390 and desktop. top-nine-saved-revision and top-nine-photos covered late encoding, export recovery and undo. Device transaction tests cover abort and delayed unblock. The ordinary-proposal browser fixture uses the EmDash controls and isolated MCP, including a stale review, duplicate submission and accepted version with no execution. Separate contract checks exercised revocation, lost acknowledgement, withdrawn content and unknown releases. These are fictional workflows. [#11](https://github.com/loftwah/app-composer/issues/11) carries the independent release and live replay.
