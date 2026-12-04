# Compare two advertising periods

Pull two complete, comparable periods from the same explicitly authorized account or export. Use non-overlapping totals. Confirm currency, timezone, attribution window, click definition, conversion event and placement scope match. Save the source exports privately. Convert Ads Manager rows to one object per period with inclusive `start` and `end` dates in YYYY-MM-DD format, a `scope` object and `rows` array. Supply the earlier period first. Use one total row or mutually exclusive breakdown rows. The scope keys are `currency`, `timezone`, `attribution`, `clickDefinition`, `conversionEvent` and `placement`. Each row has `spend` in the account's major currency unit, `impressions`, `linkClicks` and `conversions`. Use JSON numbers and use null for unavailable values.

For an English campaign-level Ads Manager CSV, run the [local Meta export comparison](../../../../benchmarks/meta-ads/README.md) against a private manifest. It checks export grain and account scope. Its CTR uses percentages and its change uses percentage points. The JSON command below uses a fraction.

Run the pack's local command for normalized JSON.

```sh
node .agents/skills/promote-this-release/scripts/compare-periods.mjs period-a.json period-b.json
```

The output includes spend, impressions, link clicks, conversions, link CTR as a fraction, CPC, CPA and period B minus period A. A partially missing total or zero denominator leaves a null result. Name the change in spend, delivery, click-through or later conversion that the totals support. Identify one next creative test. Track qualified visits, exported blueprints or completed replays from the same observation window. A published link, an automated QA run and a qualified human action each need their own record.

If comparing against a provider, send the same two periods and definitions using an authorized read-only route. Reconcile differences with the exports before using either provider's explanation. A fixture can check the arithmetic while access is pending.
