# Which version did the visitor get?

[Release page](https://composer.loftwah.com/release#sources) · [Update procedure](../../source-update-review.md) · [Issue 8](https://github.com/loftwah/app-composer/issues/8)

At 00:48 UTC on 26 December 2026 the standalone Linkarooie site had moved ahead of the copy running inside Maestro. Both were serving the intended builds. Opening the first review on the release page showed that both commits were already installed. Opening the next review on the same page showed exactly one proposed change.

| Installed pair | Next proposal |
| --- | --- |
| ![The first report matches both installed commits.](installed.jpg) | ![Guestbook stays on 0709b77a4d. Linkarooie offers a comparison with d871cba6cc.](proposed.jpg) |

These are signed-out browser captures at a 390-pixel viewport. The browser read the two reports locally with network requests blocked after the page loaded. Clearing the comparison removed the file results.

## What changed

[Guestbook](https://github.com/loftwah/app-composer-guestbook/compare/40b4b3b92cbad04b781983091544005a742de3a4...0709b77a4d78699d70eec90114d9c377793f0515) and [Linkarooie](https://github.com/loftwah/app-composer-showcase/compare/e3169dc0bea5076560cc8916efdd28fd744323c8...47ccb9aa6a4e310ccdeb0645b4ac9ea834805890) updated Sharp’s semver dependency from 7.8.5 to 7.8.6. Both changes touched only the package lock. The source check predicted composition `b018bc836cc44442`. Repeating the check returned the same review and skipped a duplicate write.

| Root source | Guestbook | Linkarooie | Composition |
| --- | --- | --- | --- |
| [bac27fdd](https://github.com/loftwah/app-composer/blob/bac27fdd7cc45e98e5d5aeb950832ac6d5ec92d2/composition.lock.json) | 40b4b3b9 | e3169dc0 | 75be524e37a559a9 |
| [5fd78ccf](https://github.com/loftwah/app-composer/blob/5fd78ccf949a5ff06d8c5410b17e8494c8cf44f1/composition.lock.json) | 0709b77a | 47ccb9aa | b018bc836cc44442 |

At 00:47:26 UTC the previous Worker kept 100% of normal traffic. The candidate joined the same deployment at 0%. The release command requested the candidate with a [version override](https://developers.cloudflare.com/workers/versions-and-deployments/version-overrides/), checked both source addresses and mounted revisions, tested the public files and checked that signed-out visitors could not enter administration. Ordinary requests still returned the previous source and pair.

At 00:47:40 the same candidate version took 100%. The deployment history showed the same version ID in both steps. At 00:47:49 the public active record matched the predicted composition. Both **Check mounted build** buttons returned a match. The deployment took 316.6 seconds, above the 120-second target.

## What happens to a local edit?

In a disposable checkout of the old Linkarooie source, changing the accent from lime to blue produced a private merge with the real incoming revision. The blue style survived byte for byte. A second checkout changed the same lockfile as upstream. That conflict blocked the release plan. Both local files and upstream revisions stayed intact.

[Source checks](../../../tests/source-updates.test.mjs) cover stale candidates, manifest changes and overlapping edits. [Claim tests](../../../tests/mount-promotion.test.mjs) exercise competing operators. [Rehearsal tests](../../../tests/mount-stage.test.mjs) cover failed probes, lost responses, ignored overrides and replaced deployments. Those failures were simulated locally. Production exercised the successful switch.

## When the next review landed

[Linkarooie #65](https://github.com/loftwah/app-composer-showcase/pull/65) moved the second pin to `d871cba6`. Guestbook stayed at `0709b77a`. [Composer 0cbd713c](https://github.com/loftwah/app-composer/blob/0cbd713c0af8072530aaff5a5bd088a362d5c956/composition.lock.json) rehearsed at 0% at 00:51:45 UTC. The same version took 100% at 00:51:56. By 00:52:11 the active composition was `522c57a736e72000`.

Opening the same two reports again showed why the base revision matters. The first report was now stale. The second matched both running apps.

| First report after the switch | Second report after the switch |
| --- | --- |
| ![The first review started from a different installation.](stale.jpg) | ![The second review now matches the installed Guestbook and Linkarooie.](current.jpg) |
