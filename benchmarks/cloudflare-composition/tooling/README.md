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

Run the same command with Node 26.15.1. Keep the temporary package lock.
The current protocol checks the tool versions and pins each operation schema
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

## Which operation should an agent use?

[CF-TOOLS-03](cf-tools-03.json) ran on 1 January 2027 UTC. Retain the direct
proposal path. Use CLI discovery for read-only checks. The [cost plan](
https://composer.loftwah.com/cloudflare#recipe) now carries instructions for
checking binding IDs, recovering lost replies and reviewing new subscriptions.

| Route | Catalogue bytes | Setup ms | Read ms | Diagnose ms | Propose, retry and reopen ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct | 325 | 0.146 | 2.546 | 0.416 | 8.655 |
| MCP in memory | 899 | 55.251 | 2.047 | 0.396 | 6.200 |
| Code Mode | 1127 | 295.487 | 23.326 | 12.798 | 18.090 |

All nine fixed operations produced the expected result. Each adapter
refused 18 invalid calls. The owner view showed one edit to
`wrangler.jsonc` per workspace, with the same expected ID and no handoff
to deployment. Code Mode 0.5.11 paused twice. Rejection ended the first
request and approval resumed the second. The CLI read 1,449 schema bytes
and refused the local Worker lookup. Version, schemas and refusal took
3,313.487 ms together. The CLI could neither diagnose the local Worker
nor submit a scoped Composer proposal. The first two harness attempts in
the [earlier trial](https://github.com/loftwah/app-composer/issues/992)
failed. Keep their outcomes separate from this revision.

A separate authorised read through cf 1.4.0 checked the selected account,
then matched Worker name, D1 ID and R2 bucket name against the declaration.
After dry runs, the GET commands took 982, 759 and 846 ms respectively.
Only metadata was checked. This says nothing about write grants or model
selection. The first search match for “inspect worker settings” was an SPF
inspection. We discarded that suggestion before issuing any command.

These are single observations on Apple Silicon with Node 26.15.1.
The fixture used fixed calls and zero inference. Model selection errors,
input, output, reasoning tokens, onboarding minutes and cloud costs were
unmeasured. No hosted model trial was authorised. The CLI schema hashes
pin the operations actually consumed. No full OpenAPI revision was reported.

## Review a proposed subscription

Run `node benchmarks/cloudflare-composition/tooling/activation.mjs`.
[Six local cases](activation-result.json) compare the
[read schema](subscription-schema.json) from
`cf schema accounts subscriptions get` alone and with the recipe handoff.
Both routes use the same mock approval rules. A static site needs no
upgrade. Uploads and the higher-volume Worker need review. In each of these
cases an unsupported approval prompt sends the reviewer to the dashboard
once. A denial, stale answer or wrong account cannot create a review.
A lost answer is reconciled before retry, leaving one local record.

The handoff adds explicit questions about the payer, account, recurring
charge, usage and plan. This comparison measures written guidance and
fixture behaviour. It does not measure a person's speed, an autonomous
agent's choices, provider checkout or real customer onboarding.
Keep activation manual. Neither a redirected terminal nor approval of a
local proposal authorises spending.
