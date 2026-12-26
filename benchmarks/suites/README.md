# Versioned suite packs

A suite pack is a small JSON file that names deterministic checks already
implemented in `benchmarks/suites/*.mjs`, plus the committed results file that
contains its evidence. It is data, not executable code: adding a pack cannot add
a provider call, a credential or a spend.

The validator is `src/lib/benchmark-suite.mjs`. It refuses a pack that is
undated, asks for a network or credential, claims spend, references a check the
committed results do not contain, or claims a recorded result that did not pass.
`/benchmarks/suites` calls the same validator while building.

## Schema `benchmark-suite/v1`

```json
{
  "schema": "benchmark-suite/v1",
  "id": "FLOW-01",
  "name": "Short pack name",
  "description": "What this pack measures, in 20 to 400 characters.",
  "kind": "deterministic",
  "providerFree": true,
  "requirements": {
    "network": false,
    "credentials": [],
    "spendMicro": 0
  },
  "checks": [
    { "module": "sandbox-save-reopen", "id": "edit-survives-reopen" }
  ],
  "evidence": {
    "status": "recorded",
    "file": "benchmarks/results/latest.json",
    "source": "951b31384a6abb85f947fbc46c87a3ee95363c63",
    "recordedAt": "2026-11-15T13:30:04.758Z"
  },
  "limits": [
    "What this pack still does not prove, in one readable sentence."
  ]
}
```

| Field | Rule |
| --- | --- |
| `id` | Uppercase pack id such as `FLOW-01`, at most 32 characters. |
| `kind` | Must be `deterministic`. A provider run belongs in a separate record. |
| `providerFree` | Must be `true`. |
| `requirements.network` | Must be `false`. |
| `requirements.credentials` | Must be an empty array. |
| `requirements.spendMicro` | Must be `0`. |
| `checks[].module` | File stem in `benchmarks/suites/`, for example `sandbox-save-reopen`. |
| `checks[].id` | Check id exported by that module. |
| `evidence.status` | `recorded` or `not-run`. |
| `evidence.file` | A committed `benchmarks/results/*.json` file when recorded. |
| `evidence.source` | The exact 40-character source revision of that run. |
| `evidence.recordedAt` | The `generatedAt` timestamp of that run. |
| `evidence.note` | Required when `status` is `not-run`: say why no evidence exists yet. |

A pack with no evidence says **not run** on `/benchmarks/suites` and is never
rendered as a pass. The committed results file is checked for every named check
and for the same source and timestamp. If they disagree, the pack is not run.

## SHIPPED PACKS

| Pack | What it checks | Evidence |
| --- | --- | --- |
| `FLOW-01` | Public sandbox save/reopen, tamper refusal, moderation after restore and blueprint export | `benchmarks/results/latest.json` (recorded 15 November 2026) |
| [`CREATIVE-01`](../creative-production/creative-01.md) | Compare local cuts, verify the retained paired sample and check seeded faults | `benchmarks/results/creative-01.json` |
| [`MOTION-EDIT-01`](../creative-production/motion-edit-01.md) | Title and reveal changes, sound and recovery in two event cuts | `benchmarks/results/motion-edit-01.json` |
| [`SCENE-SWARM-01`](../creative-production/scene-swarm-01.md) | Five local Blender tasks, protected objects and portable exports | `benchmarks/results/scene-swarm-01.json` |
| `UNDERSTANDING-01` | Scoped project direction, exact release evidence, unknown sources and immutable Inbox reviews | `benchmarks/results/understanding-01.json` |

## RUN ONE

```sh
node benchmarks/runner.mjs --suite FLOW-01
```

The runner loads the JSON spec, resolves the named modules, runs only the named
checks and prints the same result shape as a normal run. The existing `.mjs`
suite discovery is unchanged: `node benchmarks/runner.mjs` still runs every
suite.

To record a single pack, run from a clean committed source and use
`--write --out benchmarks/results/<pack>.json`. The receipt records which
module ran each check. Set `evidence.file` to that result, `evidence.source` to
its exact `source`, and `evidence.recordedAt` to its `generatedAt`. Check all
named results for `pass` before recording evidence. A blocked run can exit zero.

`UNDERSTANDING-01` runs fictional cases through the working code with no
network or provider access. The [first fresh-agent trials](../../docs/evaluations/understanding-fresh-agents-20261203.md)
compare public source recovery with and without the project map. The
[bounded handoff follow-up](../../docs/evaluations/understanding-bounded-handoff-20261203.md)
tests whether the map and issue record are sufficient to answer questions about
the latest deployment and its verified scope. Actual scoped session and owner review
remain open in [#1596](https://github.com/loftwah/app-composer/issues/1596).

## Cloudflare creation campaign

[CF-COMPOSE](../cloudflare-composition/README.md) defines six creator journeys
and a local foundation pack for the Cloudflare wishlist. Its optional pack uses
this runner with `--suites benchmarks/cloudflare-composition --suite CF-COMPOSE-01`.
Local helper results and full browser/provider qualification are reported
separately; this campaign does not add a routine release gate.

Its [nine real-product outcome profiles](../cloudflare-composition/cases/real-product-profiles.json)
cover the concrete App Composer, phone release, Artifacts/Git, Media Studio,
game, IAM, recovery, self-rebuild and portfolio demonstrations from the Cloudflare
wishlist. All are **not-run** until independently qualified. The existing
[/benchmarks](https://composer.loftwah.com/benchmarks) overview links this
campaign; these definitions are not another JSON pack and do not acquire a
automatic provider execution or a passing evidence status.

The companion [WordPress Studio/Spacefast comparison](../cloudflare-composition/wordpress-studio-spacefast.md)
adds nine separately tracked workflow procedures to the same campaign without
changing the six required journeys or nine existing profiles. These comparison
cases are all **not-run**; the protocol is not an executable JSON suite pack or
recorded evidence. [#1008](https://github.com/loftwah/app-composer/issues/1008)
owns the crosswalk and [#935](https://github.com/loftwah/app-composer/issues/935)
owns execution.
