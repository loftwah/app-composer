# Check a Get Ready recipe against the deployed starter

A working site can hide a broken release path. Ready Example moved Wrangler
into its `cloudflare/` workspace. The old package still verified GitHub and
the live site but could no longer find the tool needed for the next release.

## Scope and limits

The Composer operator can replay this regression after a relevant packaging
change with an authorised local Codex session, the existing GitHub and
Cloudflare sign-ins and the clean, trusted Ready Example checkout at
`c38a3737ba8b6a6b47aef59836e78a906621b272` with its reviewed tools installed.
The exercise is manual. Skip it on ordinary polls. If the live source moves,
review the new target and pins first.

One invocation runs at most three sessions of four checks each. Each session
allows two GitHub API reads, two Cloudflare routing reads, one HTTPS build
read and the adapter's bounded local commands, including Wrangler identity
checks. Wrangler may make its own authentication requests. The report counts
checks and elapsed time, without estimating provider billing or internal
requests. There are no model calls, uploads, DNS changes or setup operations.
The checks use live permissions and keep the readiness session in memory.
An unexpected outage stops the exercise. Apply the existing incident backoff
before another attempt.

## Run in a fresh private directory

Start at the Composer checkout. Use the installed Node and npm versions from
the release. The packer runs offline, ignoring package scripts. These two
archives have the same package version, so the operator checks full Git
revisions and SHA-256 digests. A checksum mismatch stops execution.

```sh
set -eu
ROOT=$(mktemp -d)
export ROOT
for SOURCE in fde388c829f7b346f577a65d808d42ebf9b07a9a 7cfb50818d7b851014e3d2bcccb9454fa9d80026
do
  export SOURCE
  git worktree add --detach --no-checkout "$ROOT/build" "$SOURCE"
  git -C "$ROOT/build" sparse-checkout set --no-cone /lib/get-ready/ /scripts/package-get-ready.mjs /LICENSE
  git -C "$ROOT/build" read-tree -mu HEAD
  (cd "$ROOT/build" && node --input-type=module -e '
    import {packageGetReady} from "./scripts/package-get-ready.mjs"
    const {ROOT,SOURCE} = process.env
    packageGetReady({destination:ROOT+"/"+SOURCE,destinationBoundary:ROOT})
  ')
  git worktree remove "$ROOT/build"
done

# Keep HELLO_ACCOUNT_ID in the selected local environment.
node scripts/ready-canary.mjs --exercise "$ROOT" "$ROOT/trial" ../app-composer-ready-example
```

The trial directory is disposable. Never point other users at it. On a hard
interruption discard the trial and inspect the cause before a fresh run.
Share only the report. Keep sign-in output, local paths and setup files private.

## Publish and roll back a standalone recipe

A private channel consists of archives named by their digest and an
`active.json` pointer. An operator can keep this directory outside the
Composer checkout. After a candidate clears isolated checks, retain both
archives, save the current pointer and select the approved pin. Use the same
operation with the saved pin to roll back. The switch checks the bytes and
replaces the pointer atomically. It needs no Worker release. Trust the
reviewed source and digest, never values supplied by an untrusted download.
Use a single publisher for each private channel.

```js
import {switchRecipe, checkedBytes} from './scripts/ready-canary.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

switchRecipe(channel, approvedPin)
const bytes = checkedBytes(readFileSync(join(channel, approvedPin.sha256 + '.tgz')), approvedPin)
```

The drill uses the same switch inside a separate channel. It checks the
repaired package, selects the archived regression, restores the repaired
digest and runs fresh checks. Only `detected-and-recovered` proves the
expected deployment tool failure and recovery. `baseline-unavailable` means
there was no healthy starting point. A restored pointer without successful
rechecks leaves readiness unverified. The local drill never changes the
public package or deploys the starter.

## Observed result

On 20 December 2026 UTC, `fde388c8` passed all four checks in 4.214 seconds.
`7cfb5081` missed Wrangler 4.164.0 and passed three in 1.772 seconds.
Restoring the original digest passed four in 4.698 seconds. The repaired
archive matched the released download for that revision. These results
describe that run only. Each successful readiness report expires after an hour.

## Report a reviewed recovery

Run `python3 -B scripts/ready-incident.py RECEIPT.json` to preview the
public-safe summary of this specific drill. Only an authorised owner should
add `--post`. That updates the existing issue #1126 with a comment. It never
opens or closes an issue. The command checks the two pinned archive identities
and all twelve observations. Review the original run independently before
posting. A local file is evidence supplied by its operator.

One owner machine serialises posts across checkouts. The command checks the
remote fingerprint again on every restart. Use a single reporting machine.
The local lock cannot coordinate simultaneous writers on different hosts.
The scheduled catalogue check has no issue-writing capability.
