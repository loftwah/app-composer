# Melbourne publication dates

The opportunities feed used the summer UTC offset all year. An update dated
1 June 2027 would have appeared at 23:00 on 31 May in Melbourne. The feed now
uses the midnight that starts 1 June, or 14:00 UTC on 31 May.

## Reproduce

Run from the repository root with the locked install and Node 26.

```sh
node benchmarks/operations/calendar/replay.mjs
node --test tests/calendar-day.test.mjs tests/share-calendar.test.mjs tests/opportunity-shortlist.test.mjs
```

On 20 December 2026, local workerd 1.20261208.1 with the 13 October compatibility date passed all seven cases with and without the [Temporal flag](https://developers.cloudflare.com/changelog/post/2026-12-01-temporal-api/). The control used Intl. The second run used Temporal. Each case checks midnight against a fixed UTC expectation across New Year, leap day, winter and both clock changes.

| Node 26.14.0 path | Correct | Median milliseconds per conversion |
| --- | ---: | ---: |
| Fixed offset | 4/7 | 0.00052 |
| Intl fallback | 7/7 | 0.09523 |
| Native Temporal | 7/7 | 0.00099 |

Each median covers seven batches of 70 conversions using performance.now. These are local observations. The isolated shared helper measured 1,459 bytes gzipped, including code that previously lived in Share. No package was added. The combined Worker upload grew from 8,768.63 to 8,770.93 KiB gzipped alongside a benchmark validation change. That delta cannot isolate a single function.

## Scope

The Composer Worker opts into Temporal while keeping the 13 October date. Its Share queue keeps its existing later occurrence during a repeated hour and skips missing times. Manual edits can retain an earlier occurrence. Provider handoffs keep the original instant and delivery key. The tests include New York and Melbourne, retries, calendar exports and occupied slots. The feed advertises the selected conversion path in X-Calendar-Engine.

The generated content site and Guestbook still target 13 October. Studio targets 10 November. Neither a timestamped asset release nor an expiry duration needs local calendar arithmetic. Leave those, alarms, fixed elapsed windows and monotonic clocks alone. Recheck native and fallback paths with the next runtime inventory under [#318](https://github.com/loftwah/app-composer/issues/318). Revisit recurring delivery under [#663](https://github.com/loftwah/app-composer/issues/663) if its wall-clock policy changes.
