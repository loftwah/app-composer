# Compare two Meta Ads Manager exports

Run the deterministic reporting baseline for [the marketing experiment](https://github.com/loftwah/app-composer/issues/1901). It reads two local CSVs and prints one aggregate JSON comparison to stdout. It uses Python 3.9+ with system timezone data. It makes no network requests or changes to an ad account.

```sh
python3 benchmarks/meta-ads/compare.py benchmarks/meta-ads/fixtures/comparison.json
```

The included files are synthetic. Spend goes from A$100 to A$120, link CTR from 2% to 2.5%, cost per link click from A$2.50 to A$1.60 and cost per website purchase from A$20 to A$15. These values test the arithmetic. A real result requires an authorised export.

With the project toolchain available, `pnpm bench:meta-ads <manifest>` runs the same command.

## Use an owned export

1. In Ads Manager, use a single ad account at **campaign level**. Export one row per campaign for the entire period with no breakdown, totals or pivots. Use the same campaign-selection rule and report settings in both periods. Export two equal-length non-overlapping periods in chronological order. Allow for conversion reporting lag when interpreting them.
2. Choose these English column headers in the CSV. Use `Account ID`, `Campaign ID`, `Reporting starts`, `Reporting ends`, `Attribution setting`, `Amount spent (AUD)` with the actual three-letter currency, `Impressions`, `Link clicks`, and one **named additive conversion count** such as `Website purchases`. `Campaign name` is optional. Select the exact count column for your event. A generic Results, a monetary value, a unique-person count, a percentage or campaign-specific optimisation goals cannot stand in for a common conversion event.
3. Place the two private CSVs and a copy of `fixtures/comparison.json` in a private directory outside the checkout. Set `source` to `owned-export`. In each period, enter its filename, IANA reporting timezone, applied selection and exact conversion-column name. The timezone, selection and meaning of the selected event are operator declarations. Verify them in Ads Manager. IDs, currency, dates and attribution settings are checked against the CSV rows. Use ISO dates, dot decimals and plain or comma-grouped numbers. Export all campaigns matching your selection; this comparison cannot detect omitted rows.
4. Pass the local manifest path to the same command. Keep the resulting aggregates private. Stdout omits account IDs, campaign IDs, names and input file paths. It includes the selected conversion column and reporting settings. A change describes what moved. The report cannot establish which creative caused it.

Each rate uses summed inputs for the period. Link CTR is link clicks divided by impressions, multiplied by 100. Its change is in **percentage points**. CPC and CPA are spend divided by link clicks and the chosen conversion count respectively. A blank or dash makes the affected metric incomplete across the period. A zero denominator gives a JSON `null` rate. Differences are calculated before display rounding. Decimal totals are strings and rate outputs use four decimal places.

```sh
python3 -m unittest discover -s benchmarks/meta-ads -p 'test_*.py'
```
