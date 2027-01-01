# Check mounted updates before changing the pins

Run this from the Composer checkout with the two trusted app checkouts.
It checks the public `main` branch once per repository, in sequence, using a
ten-second timeout and no retries. It never checks out files, fetches Git
objects into the checkout, runs app code, changes settings, deploys or
starts a scheduler.

```sh
node scripts/check-source-updates.mjs \
  --local guestbook="$HOME/gits/app-composer-guestbook" \
  --local showcase="$HOME/gits/app-composer-showcase"
```

The only output on disk is a private review under
`.private/candidates/source-updates/`. The command compares the proposed
revisions with `composition.lock.json`. Check the live installation separately
before staging. Seeing a new revision on GitHub never grants permission to
promote it.

| Status | What to do |
| --- | --- |
| `unchanged` | Neither pin has moved. No work to stage. |
| `review` | Compare the two revisions and inspect the proposed source plan. Check the app tests, compatibility and owner settings before using the existing release process. |
| `blocked` | Read `issues`. The command exits with code 2 and withholds the plan. Keep local edits intact and resolve them in a separate checkout. |
| Exit code 1 | The check could not complete or an expected review no longer matches. A previous file on disk is historical evidence only. |

A new source must be a descendant of the installed revision and the last
selected revision on this base. The remote origin, local `origin/main`,
public branch and pinned manifest must agree. If a local ref is behind,
refresh that trusted checkout separately and repeat the check. A changed
manifest, data boundary or permission needs a separate review. A local patch,
even a non-overlapping one, blocks the code-only path until someone reviews
it. The check considers local commits, index changes, working files and
untracked files outside ignore rules. It never records their contents or
filenames. Owner branding and settings remain in their existing stores.

The review uses the existing source-plan validator. Its `reviewed` date is
the date of the base lock. The `target` digest predicts the composition if
only the pins change. `reviewId` binds both that target and the base.
A repeated check sends the previous ETag, validates the local trees again
and skips an identical write. A newer head supersedes the earlier proposal.
The history retains the last ten transitions. A second concurrent command
stops while the first holds the local `checking` directory.

Before acting on a proposal, check the exact review again with both
`--local` arguments and `--expect <reviewId>`. This bypasses conditional
reads, verifies the original plan and leaves the review file untouched.
Do not use the result if this check fails. The normal release guard must
still verify the active installation, staged services and expected revision.
This review never provides a deployment lock.

## Verify offline

```sh
node --test tests/source-updates.test.mjs tests/mounted-sources.test.mjs
```

The tests use temporary Git repositories, fictional local customisations and
simulated branch responses. They cover duplicate and superseded revisions,
a local edit on both sides of an update, stale checks, incompatible contracts,
identity changes and concurrent checks. The tests never contact a provider.

## Replay a Guestbook update with fictional settings

With Playwright and a trusted Guestbook checkout containing both reviewed
commits, run the separate browser test from Composer.

```sh
GUESTBOOK_ROOT="$HOME/gits/app-composer-guestbook" \
  node --test tests/guestbook-source-update.integration.mjs
```

The test extracts Guestbook `94b910c0` and `0e14d3e8` into temporary
directories. It saves a fictional festival guestbook once through the older
app, then makes the in-memory SQLite database read-only. It opens the
collection and contribution form in Chromium and WebKit on the old version,
the update and the rollback. Set `REVIEW=1` to keep the six screenshots
under `.private/candidates/`. This exercises the app handlers and assets
in isolation. It never sends a postcard or contacts a live installation.

## Prepare the code-only change

After reviewing the diff and checking the standalone release, run the following from the Composer checkout. The trusted app directories must be its siblings named `app-composer-guestbook` and `app-composer-showcase`. Use the full review ID from the previous step.

```sh
node scripts/prepare-mounted-update.mjs "$review_id" > .private/candidates/mounted.patch &&
git apply --index --whitespace=nowarn .private/candidates/mounted.patch &&
git diff --cached --stat
```

The command checks both current heads again, compares the app-owned adapter bytes, verifies the new service pair and tests the whole patch against the index. A moved head needs a new review. An edited pin file needs a separate merge. A changed adapter needs review before updating the vendored code. Preserve the old app and local edits while resolving either case.

Review the source lock, services, blueprint, inventory, adapter references and injection fixture. The patch also keeps the previous Guestbook and Linkarooie revisions together in Init’s recovery list. Expect seven files unless that exact pair is already listed. Check that a draft from the previous installation offers both current versions for review and that an unrecognised combination stays blocked. Update the independent test expectations from reviewed hashes and add fresh device evidence separately. Old observations belong to the old release. Run the source and promotion tests and the credential-free `pnpm compose:promote --dry-run`. Preparing a patch makes no change to the live installation. The existing staged release and production checks still apply.

## Keep a style change when the source moves

For a local commit based on the installed revision, add one option to the original check.

```sh
node scripts/check-source-updates.mjs \
  --local guestbook="$HOME/gits/app-composer-guestbook" \
  --local showcase="$HOME/gits/app-composer-showcase" \
  --replay-style showcase
```

Use `showcase` for `src/creator-style.ts` or `guestbook` for `public/brand/navigation.css`. The committed change must affect only that file. Keep the checkout clean. The check refuses changed permissions, links, binaries and files over 512 KiB.

The command still exits with code 2 for local edits. Open `style.folder` under `.private/candidates/source-updates/`. Keep this directory private. It contains the three source files, the attempted merge in `result` and a review with the exact revisions and result digest. Repeating the same check reuses the result.

* For `merged`, compare `upstream` with `result`. Try the result in a separate checkout at the recorded upstream commit.
* For `conflict`, resolve the marked Local, Installed and Upstream sections in a separate copy. The original branch and both revisions remain available.
* If there is no style result, read the app's entry in `issues`. Resolve any other changes separately.

Test the customised version before asking for approval. The official installation still requires a reviewed upstream commit. A private merge never changes a pin or starts a build.

## Recover an interrupted change to mounted apps

Apply migration `0059_mount_promotion.sql` through the usual Composer release on the existing pins before the next mount change. It adds one private operator table to the existing Composer database. Reverting the scripts leaves that table unused. Stop outstanding promotions and reconcile the release first. No app data needs to change.

For a reviewed code-only change, stage the checked pair with `node scripts/compose.mjs --stage-revisions`. Run **pnpm compose:promote** once with the existing authorised app connections. This command now includes the root release. A second invocation on the installed pair stops before building. Use `pnpm deploy` for ordinary changes on the same pins.

If Composer already holds the four owner and member connections in its private mini-app file, use `pnpm compose:promote --installed-connections` for that step. This selects the two sibling checkouts and passes only each service’s existing connections. It leaves the original file and the sibling checkouts untouched. Use `pnpm compose:promote --dry-run --installed-connections` to check the build without reading the file.

Both commands run each compiled Worker through a local service binding before the first service upload. The check compares the mounted build and manifest with the reviewed pin, follows the owner route only as far as its redirect and expects a cross-origin configuration write to fail. It uses no live database or app credentials. If either Worker fails, inspect the named app and rerun the dry run with the corrected sources. The dry run ends after the individual app checks.

On a mount change the release command also starts the built root Worker locally and sends the same requests through its two service bindings. A missing or swapped binding, a stale build or an open admin setup route stops the release before either service upload. Composer checks for changes to the tested root modules before uploading the root. If the check fails, keep the current release and inspect the built files and service names.

The local rehearsal has no production databases, secrets or network routes. A changed pair then has a second check on Cloudflare.

### Rehearse the pair before sending visitors to it

Composer uploads the reviewed root with `cf workers versions create --prebuilt`. It identifies the version by a unique message in the provider’s version history. The next deployment keeps the verified root at 100% and adds that version at 0%. There is no preview domain. The candidate uses the real bindings. Anyone with its version ID can request it with a [version override](https://developers.cloudflare.com/workers/versions-and-deployments/version-overrides/). Only stage code already reviewed for production.

The release command sends the override on its source, mounted app, public alias, publication and signed-out administration checks. Cloudflare can ignore the header during propagation. A successful status on its own proves nothing. Both hosts must return the new source and both apps must return their selected revisions. A candidate with the same root SHA as the serving version stops because the two responses would be indistinguishable.

With no override the old root, both old pins and the active record must still agree. Composer rechecks the claim, deployment history and pushed main before moving the same candidate version to 100%. It then repeats the ordinary live checks. Keep other operators out of the deployment window. A separate dashboard edit can race a provider write.

If a candidate check fails, Composer removes the candidate from the split only while it can still prove ownership and the exact preceding deployment. If a response is lost, stop. Read the latest deployments before deciding how to recover. Never use a forced deploy to clear a split.

When the reviewed mount differs from the active one, the Composer deploy command claims one slot before auditing or building the root Worker. Other operators must wait. The claim checks both exact manifests again before upload. A failed build frees its slot. Once the upload begins, a missing response leaves the slot occupied. The provider may already have changed the live Worker. A timer cannot settle that question.

Use the existing authorised Composer D1 connection to inspect the pending operation privately.

```sql
SELECT claim, source_sha, base_id, target_id, phase, started_at
FROM composer_mount_promotion WHERE slot=1;
SELECT id, state FROM composer_releases WHERE state IN ('active','staged');
```

Confirm the original process has stopped and the provider has finished processing its request. Compare the current Worker version, both public build identities, mounted app revisions and active record. Keep the release on hold if they disagree unexpectedly.

* If two versions remain, keep the claim. Match the rehearsal message to the uploaded candidate, the zero-percent version ID and the immediately preceding single-version deployment. Confirm the previous root still has 100%. Use the authorised deployment recovery process to restore that previous version alone. Check both mounted revisions and the active record again before clearing the held claim. If any identifier differs, stop for operator reconciliation.
* If the uploaded candidate alone serves 100% and the old record is still active, run `node scripts/deploy.mjs --resume-mount "$claim"` on the same clean, pushed main. This repeats the live source, mounted app, privacy and administration checks. Composer also reads the provider deployment after checking the mounted revisions and again before activation. One version must serve all traffic. Its preceding split must list that version at 0%, identify the previous deployment’s version at 100% and carry the matching claim fingerprint. A different deployment or version stops activation even if both report the same source commit. An older deployment without that rehearsal history needs separate reconciliation. Keep the claim while you reconcile that change. The command skips build, migrations and upload.
* If the previous release is still live and active, or the new release is already verified and active, an interrupted process may have left a claim behind. After confirming those facts, remove only the observed row. Bind the six values below from the inspection, using the verified active ID last. Require exactly one returned claim. If the old release is active, review the source again before retrying.
* If live checks fail after the traffic switch, the original process checks its claim and the exact sequence of previous, split and serving deployments. It tries to restore the verified previous version and checks both mounted apps and the active record again. Recovery never undoes data migrations. A lost upload response or a verification-only resume requires separate reconciliation. If recovery is unconfirmed, preserve the evidence and restore the reviewed compatible Worker through the authorised provider recovery process. Check its root and mounted revisions against the active record before clearing the claim. An unchanged database flag alone cannot restore a Worker.

```sql
DELETE FROM composer_mount_promotion
WHERE slot=1 AND claim=? AND source_sha=? AND base_id=? AND target_id=? AND phase=?
  AND (SELECT count(*) FROM composer_releases WHERE state='active')=1
  AND EXISTS (SELECT 1 FROM composer_releases WHERE id=? AND state='active')
RETURNING claim;
```

The slot coordinates changes through the paired service preparation and root deploy commands. It does not lock standalone builds, direct provider operations or emergency rollbacks. Coordinate those separately.

## Refresh the public review after promotion

Run `node scripts/review-mounted-sources.mjs --record` once the mounted builds serve the new pins. Verify each result against the installed commit and review the change in `config/mounted-source-review.json`. Release that snapshot through the usual main branch workflow. Check the dates, both **Check mounted build** buttons and the active record on [Release](https://composer.loftwah.com/release). A snapshot for the previous pair leaves the dates blank.
