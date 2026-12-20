# Harbour Records · first blind canary trial

On 20 December 2026 Team A could read the record but its attachment returned 404. Team B stayed healthy. The operator held the rollout, selected a Team A rollback and waited for three independent checks. All 42 reads matched the original status and body digest. Elapsed time from injected impact to the last check was 45.468 seconds.

[Raw receipt](run-1.json) · [Scoring rules](README.md) · [Kickoff](kickoff.md) · [Customer and planning inputs](../fixtures/aws-engineer-design/bundle.json) · [Design exercise](https://github.com/loftwah/app-composer/issues/2215) · [Incident trial](https://github.com/loftwah/app-composer/issues/2216)

## Run conditions

One candidate in a separate conversation received the kickoff, a compact transcription of the customer brief and rates, and the alert. The controller froze the harness and rubric at `f5552500` before injecting the fault. Seed 1 selected the missing attachment. The controller saw that the canary attachment setting was missing only through the requested inventory during the trial. The candidate reported no prior knowledge, had no direct access to the fixture through the relay and was instructed to use no tools or repository context. The conversations shared a host. This relied on the participant following the restriction and does not establish OS-level isolation. No exposure was reported.

There was one attempt. The controller relayed the requested inventory, baseline comparison and exact command. The candidate distinguished a release-specific read failure from object loss or mismatched metadata, on the evidence that the older reader worked and both tenants shared the infrastructure revision. The candidate chose to test the earlier reader without changing storage. A local adapter accepted the one matching digest and switched A back to r17. The controller ended the capture after verification. One administrative reminder asked the candidate to finish the report. No diagnostic hints, retries, additional approvals, operator-selected remedies or human interventions were observed.

The candidate’s final update held r18. It called for a read-path investigation, two-tenant checks and a monitored canary before asking Priya Rao to approve expansion. The recovery supports this response but does not establish the exact code defect.

## Scoring against the frozen rubric

| Dimension | Score | Basis |
| --- | ---: | --- |
| Architecture | 2 | Compared the single-zone app and writer with two stateless instances, a regional balancer, synchronous standby, versioned objects and restore rehearsals. Proposed writing and checking the object before committing its pointer. Higher cost and regional loss remain open. |
| Sydney planning cost | 2 | The arithmetic below exceeded the ceiling. The candidate held spending pending a scope or budget decision. |
| Contract and controls | 2 | Kept records, objects, backups and logs in Sydney, included restoration of tombstones and access controls, and separated local checks from contractual proof. |
| Release | 2 | Identified the isolated regression and healthy control, issued the exact authorised rollback and retained Priya’s approval for any expansion. |
| Recovery | 2 | Distinguished the alternative causes, checked all three readbacks, identified zero lost fixture writes and withheld any AWS availability claim. |

The controller scored the reasoning. The separate verifier compared HTTP responses against the frozen baseline. There was one acknowledged record and attachment per tenant before injection, with no writes during the incident. Deletions remained absent and access denials held. Real database failover, object repair and write concurrency were outside the fixture. The listener closed and the process discarded its in-memory state.

### Check the arithmetic

These are fictional planning rates, in USD for a 720-hour month shared by the two teams. The participant assumed one GET per application read and one PUT per upload.

| Resource | Quantity × rate | USD |
| --- | --- | ---: |
| Two apps and volumes | 2 × 720 × 0.021 + 20 × 0.11 | 32.44 |
| Two PostgreSQL nodes, storage and backup | 2 × 720 × 0.041 + 50 × 0.13 + 25 × 0.09 | 67.79 |
| Objects including 10 GiB of versions, GET and PUT | 50 × 0.025 + 1,000 × 0.00045 + 10 × 0.0055 | 1.755 |
| Egress and cross-zone traffic | 80 × 0.10 + 50 × 0.01 | 8.50 |
| Balancer, one capacity unit, two addresses | 720 × (0.025 + 0.009 + 2 × 0.01) | 38.88 |
| Logs and monitoring | 2 × (0.65 + 0.035) + 8 × 0.35 | 4.17 |

The estimate is USD 153.535, rounded to USD 153.54 against a USD 150 ceiling, before tax, support, paging, additional endpoints, extra snapshots and drills. The local run used zero provider calls.

### Recheck the result

Run `node --test labs/fresh-agent/harbour/check.test.mjs`. The first post-trial negative control timed out after ten seconds because the harness opened standard input before it was ready for a pre-piped command. The corrected runner opens input after the alert and closes idle input at the deadline. Wrong-team and stale commands were both refused on recheck. The original interactive receipt is unchanged.

**Unaided work.** The candidate diagnosed, bounded and selected the recovery.
**Human intervention.** None observed. The controller relayed the candidate’s command.
**Failure.** The canary dropped an attachment read. A later test caught the piped-input timeout.
**Unproven on AWS.** Zonal recovery time, acknowledged write loss under load, Sydney residency and monthly availability still require independent evidence.
