# Commit identity

Check the [configured author](../scripts/commit-identity.mjs) with `pnpm identity:check`.
Keep lane and model names in the work record.

## Why this exists

On 25 October an agent authored commit `b1a0a145` as
`OpenCode Lane E <lane-e@users.noreply.github.com>`. GitHub attributed it to the
real, unrelated `@LAne-E` account. That is a provenance collision, not evidence
of third-party write access. History was left intact; no signature or past
credit was changed.

## Check a branch

Run `node scripts/commit-identity.mjs --range origin/main..HEAD` to inspect
new commits. To check future commits in this clone, `pnpm identity:install`
selects the tracked hooks directory. Review any existing hooks first.
[Identity and trailer cases](../tests/commit-identity.test.mjs)

## Portfolio

This follows the Woodhouse portfolio agent-identity guidance
([woodhouse-new AGENTS.md](https://github.com/loftwah/woodhouse-new/blob/main/AGENTS.md))
and the incident record in [App Composer #478](https://github.com/loftwah/app-composer/issues/478).
The checker is small enough to copy into another maintained repository without
pulling a dependency.
