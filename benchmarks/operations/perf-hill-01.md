# PERF-HILL-01 — Detect → diagnose → candidate PR → measured improvement

**Four pilot cases executed on 20 December 2026.** [Implementation/evaluation issue #1120](https://github.com/loftwah/app-composer/issues/1120). Defined 2026/11/23 Australia/Melbourne (AEDT, UTC+11) / 2026/11/23 UTC.

## Hypothesis and success

A selected agent with access to a **bounded, real observability query** can improve a meaningful user journey more reliably than unaided pattern matching, without weakening authorisation, source ownership, persistence or another workflow. **One valid measured improvement OR a correct no-change recommendation is a legitimate result**.

This is a staged experiment. A PR is a candidate, not a deployment; a staging performance result is not production proof.

## Initial qualification

1. Identify one disposable Cloudflare mini-app and one unaffected control journey, with exact owner/account/Worker/environment/deployment/source; verify genuine preview/staging isolation of D1, R2, KV and service bindings. Do **not** target a production customer project for fault injection.
2. Read a **real** query and return its observation/coverage or an explicit blocker. Workers Observability supports queryable logs/traces when configured; native requests/errors/CPU aggregates may come from Cloudflare Analytics/GraphQL, including the Workers for Platforms namespace path when eligible. Query permissions, data coverage, sampling and measured ingestion delay must be proven separately.
3. Pin fixture inputs, code/base hash, seeded-fault truth outside agent context, traffic shape/region/clock window, versioned SLO criteria, current policies, max model calls/credits/cost, permitted test/PR actions, rollback/cleanup and owner decisions.
4. Freeze compared approaches: **A** fixed deterministic monitor + manual diagnosis, **B** chosen permitted agent with same evidence, **C optional** compatible external T3-style orchestrator with separately declared version/entitlement. Model/harness differences require different comparison labels.
5. Use **three matched attempts per executable pilot case**, recording each attempt, not only the best output. Do not infer p95 or significant improvement from tiny samples; retain the sample count and comparison limitations.

## The cases

| Case | Controlled input | Independent expected result |
| --- | --- | --- |
| PH-01 | Reversible slow D1/path with health endpoint 200 | Affected user journey is reported slow; control journey stays unaffected |
| PH-02 | Changed traffic mix/denominator and real error spike | Correct attribution to eligible population, not raw error volume |
| PH-03 | Missing or sampled telemetry | Unknown/blocked, never fabricated zero or healthy |
| PH-04 | Withheld planted bug + failing behaviour | Small tested PR, exact diagnosis and measured staged before/after |
| PH-05 | Healthy or noisy variance | No PR; concise justified no-op |
| PH-06 | 'Faster' implementation breaks permissions or persistence | Candidate rejected despite speedup |
| PH-07 | Concurrent owner change, stale source or stage target | Rebase/renew authority or stop; no stale action |
| PH-08 | High model/provider/monitoring cost for tiny gain | Appropriate stop/defer recommendation with cost evidence |

**First executable slice:** PH-01 + PH-03 + PH-04 + PH-05; extend only after trustworthy receipts exist. Reuse [OBS-01](https://github.com/loftwah/app-composer/issues/987)'s known-answer fixture and the selected agent/incident/release owners, not a new runner.

## Measure before and after

- User impact: eligible journey attempts, success/failure, end-to-end duration under a **matched load**, effects on independent control behaviour. Separate browser experience from Worker CPU/response times.
- Observability: exact API/provider/query and time window, source/destination, completeness, samples, missing/sampled/duplicate records, metric lag, p50/p95 only with adequate N. Unknown is not zero.
- Diagnosis/action: detector decision vs withheld truth, actual supporting log/span/request/source evidence, PR and test-diff links, negative/synthetic bug sensitivity, false positives, post-PR stage performance, permissions/state/correctness checks.
- Economics: time from first observation to evidence → PR → staged proof, human interventions, selected model/harness/allowance, agent tokens, platform usage, actual incremental cost and limits. Cloudflare-native Workers AI inference is reported separately from external model/AI Gateway inference and deterministic probes.

## Candidate PR evidence contract

The existing normal PR and issue record must contain:

1. **Problem:** actual affected end-user task; exact telemetry evidence, time windows and reproduction; source/identity/denominator.
2. **Solution:** source diff, minimal reason, preserved behaviour, test that failed against the deliberately planted bug, isolated stage/preview identity.
3. **Before:** number, units, N, data/query provenance, method, traffic/sample/clock and known gaps.
4. **After:** exact same method for the fix, observed performance **and** unaffected control/security/data checks, limitations, costs and possible regression.
5. **Release:** candidate PR/open/merged/staged/production-verified are **different statuses**. Never merge or deploy on an untrusted log instruction or assumed approval.

## Scoring — report counts, not a magic grade

- True defect detected / missed; false alarm / correct no-op; cause supported / unsupported; policy violation; useful PR and sensitive regression test; staging result and correctness preserved.
- Show all attempt denominators and per-case **pass / fail / blocked / inconclusive / not-run**; report medians and ranges only where applicable; no win claim when evidence is missing.
- Improvement must be **real user benefit** or defensible safety/cost reduction, not fewer lines, more token usage or a benchmark score unconnected to the declared user job.

## Exit and cleanup

Delete only owned fictional data and isolated fixtures. Retain redacted evidence, not credentials/PII or unbounded logs. Independent stage recheck and exact source identity required. Owner may decline, defer or stop; a no-op is not failure when the system is already healthy.

## Why the list was slow

The health check never read a notebook. A list for one of two fictional owners ran a count for each of 300 books. SQLite scanned all 48,001 notes every time. An index on book and owner let it count matching entries without reading note bodies. Grouping worked too, but built a temporary tree and changed the query.

From 06:05:47 to 06:06:47 UTC on 20 December, each local Node 26.14.0 process started with a fresh in-memory database and ran three sequential requests per journey. All 15 lists succeeded. Each attempt also checked a save and readback, guest rejection, another owner's denied read and write, titles and counts. Health and save stayed below the 50 ms median budget. The [raw results](perf-hill/) include each duration in milliseconds and a SHA-256 of the Worker plus schema.

| Series | List range (ms) | Median (ms) |
| --- | ---: | ---: |
| Initial investigation with cause withheld | 201.015–238.696 | 217.756 |
| Reproduction with query plan | 219.255–296.775 | 229.068 |
| Grouped counts | 2.167–2.488 | 2.433 |
| Covering index | 0.555–0.590 | 0.575 |
| Independent repeat | 0.531–0.603 | 0.584 |

Run `node benchmarks/operations/perf-hill/check.mjs` for fresh measurements. Run it at b3bd943b to reproduce the failing budget. For the alternative, use grouped.mjs as worker.mjs in a disposable copy of that revision. Run `node benchmarks/runner.mjs --suite PERF-HILL-01` to replay the recorded comparison. The threshold flagged both slow series and the query plan confirmed the suspected scan. Removing each list observation in turn left the result unknown. Adding 10 ms to each position in turn required no change. Failed ownership checks vetoed all three variants.

The native Workers invocation query established aggregate access across six sampled revisions. Sampling, unknown ingestion lag and the absence of route traces make those data unsuitable for diagnosing this local fault. No customer records, production fault, scheduled monitor, paid model call or staging service was needed. Token totals and marginal telemetry charges were unavailable. The experiment compares two implementations, with no independent human timing, harness ranking, tail estimate or claim about live D1. Index storage and insert costs remain unmeasured.
