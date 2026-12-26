# Can I keep the better edit after both workspaces disappear?

**Keep local Git for Maestro remixes.** On 26 December 2026, a pair of edits to the same event gave us identical commits, reviewable diffs and portable bundles through either route. Adding the Artifacts simulator took about a second before either fork could start. It saved no steps for the creator choosing a draft. This is the measured stop at [#717, step A](https://github.com/loftwah/app-composer/issues/717).

## What survived

We started with the [event template](../../../src/lib/creator-hub-event.mjs). Both tasks changed the same title in `event.json` from “My event” at `d5b9e234f254d422069d4c2adaf7122a068efe88`. Git raised a conflict on merge. The reviewer could still take either version intact.

| Task | Title | Commit |
| --- | --- | --- |
| Left | The pier | `ac068c0fff102c9f7a15e39ccb93ba49ec2c3637` |
| Right | Friday night at the pier | `50835f4b7c2f4b189d3b7d82ed1f9c0799ff25dc` |

After cleanup we cloned all four bundles, verified each parent, changed path and exact spec, then tested the choice in two places.

- In a disposable workspace a single scoped MCP client submitted both diffs. Duplicate submissions returned the existing proposal. A scripted owner review selected the right edit because it includes the day. Swapping in the left file then failed handoff with `SOURCE_STALE`. Restoring the selection prepared its original digest with execution still marked `not-performed`.
- In fresh browsers on [/init](https://composer.loftwah.com/init), cancelling the left import preserved an unsaved draft. Confirming the right import, saving and reloading returned that exact spec in the download and agent instructions. We checked WebKit at 390 px and Chromium at 1366 px, then applied the phone handoff to disposable Guestbook and Showcase handlers and checked configuration and repeated link application.

These checks cover separate tasks with scripted edits and a simulated owner. They make no claim of independent human review, a physical phone, a connected pair of agents or a live release. The creator can reopen either JSON file without the lab. Git users can clone either bundle. Neither action grants publication rights.

## Cost of keeping two choices

Medians in milliseconds from [three local runs and their shared results](results.json). Paired values are left and right. Git starts with a new fixture commit. Artifacts starts from that commit and adds Worker startup, repository creation and a seed push. The setup median uses each run's total. These timings exclude installations, review, browser checks and unrelated lifecycle assertions.

| Operation | Git | Local Artifacts |
| --- | ---: | ---: |
| Setup | 61 | 1,028 additional |
| Worktree or fork | 24 / 24 | 122 / 114 |
| Clone fork | unnecessary | 158 / 130 |
| Push candidate | unnecessary | 187 / 185 |
| Bundle | 17 / 17 | 13 / 16 |
| Clean restore | 25 / 24 | 21 / 23 |
| Remove worktree or delete fork | 17 / 16 | 22 / 18 |

A few milliseconds either way on bundle export tell us little. The extra remotes, tokens and state recovery are real work. We had to rediscover the Git port after interrupting the simulator and occupying its old port. Restart took 519 ms at the median. The restored refs still matched. No hosted latency or shared tenancy was measured.

## Reproduce from the Composer root

Use this revision with project dependencies, Node 26.14.0, Git 2.50.1 (minimum 2.32) and Wrangler 4.177.0 available locally. The command below requires an already cached Wrangler. A local Woodhouse clone must contain [the reviewed lab commit](https://github.com/loftwah/woodhouse-new/tree/012744c15eb07f7a10788785425b5b7bf869859b/lab/artifacts-lifecycle). The runner extracts five pinned files into a temporary directory and applies [the fixture changes](event.patch) there. No change to either checkout is needed.

```sh
lab=benchmarks/operations/artifacts
npx --offline --yes --package=wrangler@4.177.0 -- node "$lab/replay.mjs" ../woodhouse-new
# Use the Evidence directory printed by that run.
run=.private/event-forks/run-REPLACE
node "$lab/proposal.mjs" "$run"
git clone "$run/git-right.bundle" "$run/selected"
git -C "$run/selected" show HEAD
```

For the separate browser check install Playwright with WebKit and Chromium. Supply the usual sibling app checkouts for the final integration check. The browser requests the public page with GET and HEAD only. A local Init server at `http://127.0.0.1:4321` also works.

```sh
node "$lab/reopen.browser.mjs" "$run" https://composer.loftwah.com
GUESTBOOK_ROOT=../app-composer-guestbook SHOWCASE_ROOT=../app-composer-showcase \
  node tests/init-pair.integration.mjs --handoff "$run/handoff-390.txt"
```

Keep the evidence directory until both variants are accounted for. Treat a failed run as incomplete. Never reset a shared Wrangler directory.

## Boundaries

The [Woodhouse lifecycle comparison](https://github.com/loftwah/woodhouse-new/issues/281) runs with a fresh home, explicit [local binding](https://developers.cloudflare.com/artifacts/guides/local-development/) (`remote: false`), local account metadata and loopback Git URLs. No account credentials, public imports or remote namespaces are used. The replay checks wrong and revoked credentials, an inert hook, an oversized push, stale ref updates, failed export and retry, repeated deletion and survival of sibling state. We saw create, token creation, revocation and push events. **Push-triggered automation remains unsupported here.** The observed local event is diagnostic. Only explicit ref checks establish the candidate. Existing trusted release controls remain in charge.

- Keep independent GitHub repos and pinned monorepo subdirectories on their existing paths. Revisit remote task forks only if a cross-machine handoff proves difficult with a bundle. No hosted provider, new account requirement or new deployment gate ships here. Repository storage offers no execution isolation.
- Before any hosted trial, decide region and budget. [Workers Paid](https://developers.cloudflare.com/artifacts/platform/pricing/) includes 10,000 operations per month and 1 GB-month before usage charges. Free allowances are smaller. [US or EU placement](https://developers.cloudflare.com/artifacts/guides/data-localization/) gives no Australian residency guarantee. Respect the [32 MiB file and 64 MiB push limits](https://developers.cloudflare.com/artifacts/platform/limits/). Keep media originals in Studio.
- Defer the optional [ArtifactFS acquisition comparison](https://github.com/cloudflare/artifact-fs/blob/2b87a48691ef4ae82d391b7bbe4976c06c7fadf7/README.md). This Mac lacks a FUSE driver. No driver was installed. Full, shallow, partial and mounted checkout performance and filesystem semantics remain unmeasured. This storage comparison gives no basis for changing how Composer acquires source.
