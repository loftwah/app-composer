# One extra file, three release paths

20 December 2026 · [Benchmarks Studio](https://composer.loftwah.com/benchmarks/suites) · [Trial #1343](https://github.com/loftwah/app-composer/issues/1343) · [Protocol](protocol.md) · [Raw observations](runs.json) · [Independent checks](../../results/responsibility-01.json)

The noticeboard kit caught a stray review note before final inspection. So did an ordinary file inventory. Plain copy passed the note on to the reviewer. All three needed a clean staging folder and one retry. Catching a problem earlier did not eliminate the repair.

## What ran

One scripted operator used the same two noticeboard exports, temporary directory layout, isolated loopback listener and Chromium checks in each trial. Six clean runs and six runs with a fictional note. Within each group the order was copy, inventory, kit, then the reverse. We prepared a local first release, started an update, switched to a support check on the first version, then resumed. The handoff back to the update was automatic. The inspection stopped any extra file reaching the listener. No real documents entered the test.

| Path | Stray notes left for final review | Failed preparations or reviews requiring a retry | Total script time per trial | Restore through checkbox test |
| --- | ---: | ---: | ---: | ---: |
| Ordinary copy | 2/2 | 2/4 | 197.7–224.1 ms | 49.3–62.5 ms |
| Copy with a filename check | 0/2 | 2/4 | 198.9–209.2 ms | 50.0–52.2 ms |
| [Composer kit](../../../src/lib/noticeboard-deployment.mjs) | 0/2 | 2/4 | 271.9–351.5 ms | 66.0–84.1 ms |

The local filename check covers this one stale-note case. The kit also checks file types. The kit started a Node process for each preparation and extracted its packaging script once per trial. Both copy paths ran in the harness. The recorded times exclude initial browser startup. Four trials per path on one machine cannot rank end-to-end productivity.

A status-only monitor would have missed all 12 incidents. A different board returned 200 on the same URL. Comparing the served bytes with the intended update detected all 12. Each trial restored the first version, exercised the heading and checkbox at 390 pixels and reapplied the update. All 48 browser checks passed. Six local reads served 4,676 body bytes per trial. No requests to external providers and zero direct hosting charges. Model tokens, operator setup time and machine costs are outside the measurement. No production failover was attempted.

## What still belongs to a person

In every arm, one scripted interruption caused a switch to support and back. No human approvals or interventions occurred during any of the 12 timed windows. The reviewer here was code. Two obligations remained after every run, content signoff and permission to publish. The agent prepared files, resolved the failed attempt in a fresh directory and restored the last known version. The platform served bytes. Neither could grant those permissions.

1. Default to reviewing only the intended asset set before publishing. Show the unexpected filename and offer a fresh staging directory. Preserve the original folder for inspection.
2. Report the intended and served versions together. A green HTTP status alone missed the incident. Keep the previous source and a tested restore command close at hand.
3. Keep a working inventory if the existing tool already has one. No evidence here supports requiring a different agent, buying a service or adding a release gate.

**Human effort remains unknown.** Nobody was recruited. Zero hands-on work during these scripted windows says nothing about reading a report, making a decision or returning to work later. Real interruptions, failed autonomous reasoning and on-call review remain outside these runs. Count those before claiming less work.

## Reproduce

Run in a checkout with the locked dependencies and Chromium. The original run used [12e1df7f](https://github.com/loftwah/app-composer/commit/12e1df7f). The browser replay creates and removes temporary directories and uses loopback only. The offline suite checks the committed observations separately.

```sh
node benchmarks/operations/responsibility/replay.mjs > /tmp/noticeboard-review.json
node benchmarks/runner.mjs --suite RESPONSIBILITY-01
node --test benchmarks/operations/responsibility/measure.test.mjs
```

For opt-in paired observations use the [protocol](protocol.md) and [input example in the tests](measure.test.mjs). Submit an array of pairs on standard input to `node benchmarks/operations/responsibility/measure.mjs`. Each pair covers one operator, one staging condition and either copy or inventory against the kit. Record active intervals in seconds from trial start, including interruptions. Leave gaps for unattended time. Keep failed and single-sided runs. Only completed matched pairs receive a time difference. Keep every participant file and result off public infrastructure.
