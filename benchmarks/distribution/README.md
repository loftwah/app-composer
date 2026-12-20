# Rehearse a browser game release

Run these commands from the Composer checkout. Keep builds and reports in a private location. There is no upload or store connection.

```sh
umask 077
review=$(mktemp -d)
python3 benchmarks/distribution/package.py ../app-composer-dock-drop "$review/a"
python3 benchmarks/distribution/package.py ../app-composer-dock-drop "$review/b"
cmp "$review/a/dock-drop.zip" "$review/b/dock-drop.zip"
unzip "$review/a/dock-drop.zip" -d "$review/check"
node --test benchmarks/social/store-study.test.mjs
```

The [pinned game](https://github.com/loftwah/app-composer-dock-drop/tree/c09bc7e7d7faa1f69acad820eefce3b8246bb3f2) must already be present locally. The adapter reads that Git revision, inlines game logic and style, omits the site launcher and installation links and points challenge links at the web game. The ZIP contains one unsigned HTML file. Each build gets an input and output hash receipt. It is a review candidate only. No native executable, media clearance or store approval is implied.

Disconnect the test browser from the network. Open the extracted file with a fresh profile. Start a game, press Space over the barge, pause with P, resume and miss the stack. Check that a new game starts at zero. Inspect the saved best after reload. Check Polar night on a touch viewport. Local-file storage support varies. No request should leave the browser during play.

## Project one title at a time

Run `node benchmarks/social/store-study.mjs estimate plan.json`. Use USD for cost and price, and fractions for effective deductions. Supply the channel share from the applicable agreement. This example uses illustrative assumptions.

```json
{"price":4.99,"channel":0.30,"tax":0.10,"refunds":0.08,"development":800,"operations":150,"fee":100,"recoupAt":1000}
```

The model subtracts refunds and effective indirect tax sequentially, then the channel fraction. It compares paying all fixed costs before recovery with covering development and operations once adjusted revenue qualifies for recovery. Set recoupAt to null for a nonrecoverable fee. A null break-even count means the plan cannot cover its costs. This estimate omits rounding per transaction, regional prices, payout delays, exchange, withholding and chargebacks. Replace assumptions with the actual settlement when available.

## Compare permitted monthly reports

Run `node benchmarks/social/store-study.mjs import reduced.csv` with one of these two exact headers. Supply only unquoted, locally normalised monthly aggregates from an authorised export. Keep raw reports out of the repository. The importer has no remote access.

```text
month,app,utm_source,utm_medium,utm_campaign,visits,tracked,purchases
month,app,net_usd_cents
```

Month is YYYY-MM and app is a numeric store app ID. Only canonical Composer campaign tags are supported. Keep a separate source receipt, reporting timezone and reduction log. Combine the same campaign across any omitted content tags only when the dimensions are disjoint and the reporting window agrees. A monthly net amount is signed and expressed in USD cents after reported adjustments. Keep campaign observations separate from settlements. A purchase attributed to a tracked visit is not a payout. Replace a corrected month explicitly and preserve the previous revision. Empty input below a header means no observations.

[Steam monthly reports](https://partner.steamgames.com/doc/finance/payments_salesreporting) · [UTM definitions](https://partner.steamgames.com/doc/marketing/utm_analytics) · [App fee and recovery](https://partner.steamgames.com/doc/gettingstarted/appfee)
