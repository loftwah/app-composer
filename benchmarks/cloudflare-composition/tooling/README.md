# Which database did the Worker bind?

A database has a display name that matches another database’s ID. Matching
either field makes the dependency report point to the wrong database. Start
with the Worker’s binding ID. Compare it with the ID in the declaration.
If the settings are stale, refresh them before proposing a correction.

The [CF-COMPOSE-01 pack](../cf-compose-01.json) checks this case without
extra packages. The optional [#992](https://github.com/loftwah/app-composer/issues/992)
trial also exercises a lost reply. A fictional agent submits the same proposal
twice. The local store must contain one proposal and one version.

## Reproduce the local trial

From the repository root with the locked project dependencies installed, use
the versions in [the plan](protocol.json). Install the extra tools in a temporary
directory. Only the package installation needs registry access.

```sh
lab=$(mktemp -d)
mkdir "$lab/home"
npm install --prefix "$lab" --ignore-scripts --no-fund --no-audit --save-exact \
  @cloudflare/codemode@0.5.11 @modelcontextprotocol/sdk@1.32.1 zod@4.6.7
env -i PATH="$PATH" HOME="$lab/home" node benchmarks/cloudflare-composition/tooling/trial.mjs "$lab" > "$lab/result.json"
```

Read the final JSON entry even when the script exits successfully. A CLI
probe can be inconclusive. Keep the result and package lock together.

- The direct call, in-memory MCP tools and local Code Mode connector share a
  handler. Each uses a fresh SQLite fixture with Composer migrations and
  temporary local grants. Only the fictional proposal store receives changes.
- Each route checks wrong account, wrong profile, extra input, expired or
  absent scope and cancellation before submission. The Code Mode approval
  exercise only returns a string. It cannot activate a product or change a bill.
- The separate `cf` probe reads three operation schemas and tries a local
  Worker lookup. An unsupported lookup gives no evidence about the deployed
  Worker. There is no CLI equivalent here for Composer proposal grants.

The scripts use fixed calls. The catalogue byte counts cover different
representations. They cannot establish model token use or cost. A single
local timing includes process and cache effects. Use this exercise to check
behaviour, leaving model choice, hosted permissions and production latency
for a separately authorised trial.

## Interrupt a queued proposal

Run the same command with Node 26.14.0. Keep the temporary package lock.
The second protocol checks the tool versions and pins each operation schema
by its exact bytes. On macOS the CLI runs with outbound connections restricted
to localhost. Other platforms skip that arm. A different schema or unexpected
local result fails the check. Keep stderr with the report on a failed run.

After checking the current grant, each adapter waits while the caller cancels
one queued submission. Read `afterCancellation` for proposals and versions.
Both must be zero. Release a second submission through the same queue, lose
the reply and retry once. Both counts must now be one. This exercises the
handler before commit. It cannot stop a provider operation already underway.

On 27 December 2026 the two local repeats passed all three tasks on each
fixture adapter. Each refused 18 invalid calls across the three operations.
Code Mode paused twice, rejected one request and resumed the other. The CLI
supplied three schemas but refused the local Worker read. The remaining CLI
tasks had no scoped equivalent. Retain the direct path for this handoff.
Use the CLI schemas for discovery. No model selected an operation, no service
plan changed and no deployed Worker was inspected by these fixtures.
