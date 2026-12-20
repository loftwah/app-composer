# A free X handoff from Share

[Try the Top Nine campaign](https://composer.loftwah.com/share/campaigns/top-nine?placement=x) · [Release ff69962b](https://github.com/loftwah/app-composer/commit/ff69962b42e29d907f8ab9ba23216c1c2e7d62b2) · [Issue #1046](https://github.com/loftwah/app-composer/issues/1046)

The manual route works without an X developer account, API key or payment card. Review the text, save the image and copy the description. The [X web intent](https://docs.x.com/x-for-websites/post-button/guides/web-intent) carries the text and tagged link. Attach the image or video and supply its description in X. For audio, link to the recording or prepare a video. You still need to sign in to X to post.

A calendar download creates a reminder when you import it. Keep the caption out of shared calendars unless you want other readers to see it. The tab can remember your draft with permission. The handoff indicates a request to review. A personal note that you posted remains reversible and unverified. Check X before retrying if another client timed out.

## What was measured on 20 December 2026

On the live release, fresh signed-out browsers checked the local estimate and all nine reported problems. An uncertain result held the composer link until the operator acknowledged checking for a duplicate. A simulated first-party download failure left the draft intact. Each retry retrieved a 507,711-byte image. No X domains were requested. Each elapsed time covers one automated workflow including startup and screenshots.

| Browser and viewport | Elapsed | Capture with fictional CSV totals |
| --- | ---: | --- |
| Chromium 320 × 850 | 5.995 s | [Narrow screen](review-320.png) |
| WebKit 390 × 850 | 5.262 s | [Phone layout](review-390.png) |
| Chromium 1440 × 850 | 9.755 s | [Desktop](review-1440.png) |

The desktop run also clicked the actual tagged link, checked HTTP 200 and the Top Nine title, and read the click and landing counts back through the local file picker. That is one QA navigation. It supplies no audience or impression evidence. The controls rejected a different channel, a duplicate day and metric, a future date, a formula and an extra column. Missing observations stay unknown. The browser reads daily totals locally. It adds no visitor tracking or persistent analytics store.

The [earlier owner rehearsal](https://github.com/loftwah/app-composer/issues/1046#issuecomment-7074233222) reached the native composer. The current tests inspect the link and stop before X. They make no claim about provider readback, actual publication or physical phone behaviour.

## Cost and failure boundary

The limit here is zero X API requests and US$0. The manual flow needs no developer allowance. Account credit, individual eligibility and current approved scopes are unknown. [X’s published rates](https://docs.x.com/x-api/getting-started/pricing) on 20 December list US$0.20 for a linked create request. Thirty linked POST /2/tweets requests in 30 days would cost US$6 for those writes alone. Uploads and analytics could cost extra. Registration alone establishes no free allocation.

The estimator cannot grant access or send a request. Automated publication, media upload, native analytics and authenticated readback stay unavailable. A future integration needs separate account and app approval, a current endpoint quote and a hard budget. No automatic recharge or retry. The checks for exhausted budget, missing credit, 401, 403, 429, pending review, expired connection, unknown result and timeout use operator-selected scenarios. They never trigger a paid operation. The optional paid adapter and its live trial remain unauthorised.

## Recheck

Set PLAYWRIGHT_MODULE to the installed Playwright entry point when needed. Supply a fresh screenshot directory as the last argument.

```sh
node --test tests/x-campaign-review.test.mjs tests/share-x-handoff.test.mjs tests/share-campaigns.test.mjs tests/campaign-links.test.mjs
mkdir -p output/screens
node tests/x-campaign-review.browser.mjs https://composer.loftwah.com output/screens
node tests/campaign-x.browser.mjs https://composer.loftwah.com
node tests/campaign-recovery.browser.mjs https://composer.loftwah.com
node tests/campaign-reminder.browser.mjs https://composer.loftwah.com
```
