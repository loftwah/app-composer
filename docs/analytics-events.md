# App event dictionary — contract 1, receipt extension

Existing `lib/usage/index.mjs` remains the runtime allowlist and owning aggregate store. This document describes it; it creates no parallel registry. Collector bodies stay exactly `{contract: 1, event}`. Private per-app tokens scope writes, queries are bounded, and no content or identities are accepted. Fork publishers remain absent/off by default.

| Event | Owner and trigger | Recorded meaning | Retry/duplicate rule |
|---|---|---|---|
| `app_open` | Owning app, successful public home HTML | Recorded home requests | Reloads/bots may repeat; not unique people |
| `item_open` | Guestbook, successful public contribution HTML | Recorded contribution opens | Repeated opens may count |
| `inspection_completed` | Link Check, accepted completed inspection | Recorded completed checks | Completion, not a button click |
| `postcard_received` | Guestbook, POST of the exact guest-postcard route returns JSON with status 201 after its new pending insert commits | One newly accepted pending postcard per successful request | The publisher sends once with no retries. A retried form that creates a second record is a second admission, not a unique-message/person count. Failed, rejected, closed, paused, full-queue and non-201 responses do not count |

`guest_postcards_received` is the separate public-safe daily aggregate of `postcard_received`. It contains no caption, alias, item ID, URL, visitor/IP/session identity or owner activity. It cannot describe successful approval/publication, a unique person, a private creator workspace or a conversion funnel. Those remain separate unmeasured outcomes under #116 and its workspace/stack dependencies. Existing `actions` and `/activity` totals keep their contribution-open/inspection meaning.

Standalone Guestbook uses its optional existing publisher. Composed Guestbook receipts are recorded once by Composer after the pinned service's successful response; pinned services omit standalone publisher credentials. Native owner API paths do not match the guest route and are not counted. Verification is excluded by the app/proxy and by an authenticated, shape-validated collector; the marker never supplies authentication. Publisher outage, rate limits and daily caps can drop counts without blocking submission.

## Public views and snapshots

`/activity` and `/activity/<app>` apply one UTC window and route surface to the daily series, app totals and receipt coverage. The published finding is a lower bound, not a conversion path. `/reports/new` previews a frozen public story; `POST /api/reports` recomputes the aggregate and stores only the allowlisted `composer.public-report/1` snapshot in `composer_reports`. The snapshot contains the app, signal, period, surface, daily values, coverage, source revision and creation time. It contains no visitor, enquiry, workspace, stack or private record. See [public analytics](public-activity.md) for the route and image contracts.

## History and availability

The existing table has no publisher-enablement registry. Use the first **retained observed receipt day**, queried across the retained range rather than merely the selected window, as a conservative per-measure lower bound. With no observation, or when a selected window ends before it, return `null`, unavailable quality and no daily points. Never invent older zeroes. The first observed day is partial; later zero means no recorded receipt, not proof that nobody submitted or that every publisher stayed enabled. Existing measures keep their own earlier availability.

The counter remains capped at 1,000 per app/event/surface/day, subject to the existing shared location rate limit and 35-day retention. It supplies recorded lower bounds, without sessions or cross-domain attribution.

## Schema and release

`0003_postcard_receipts.sql` rebuilds the existing aggregate table with one additional Guestbook-only event and copies every old row. A bidirectional set-equality constraint verifies the copy inside the same migration transaction before the old table is dropped; a mismatch aborts the migration. It creates no new database/provider and changes no Guestbook content table. The release guard checks the extended schema before upload. Before applying remotely, inspect the actual owned schema/dependencies, require the exact reviewed old DDL, retain a D1 restore bookmark and aggregate before-image, and verify the transaction-local preservation assertion. External snapshots can change with legitimate live recording and must not be labelled an atomic before/after pair. Local SQLite transaction tests are not D1 or production acceptance. Use official [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) and [D1 transaction/foreign-key semantics](https://developers.cloudflare.com/d1/sql-api/foreign-keys/); do not turn constraints off. Exact source, migration, live browser/API and collector evidence belongs in #11. No new publisher or measure is adopted merely because this source exists.

## Selected stories and owner-permitted summaries — 23 October 2026

A composed-route finding carries its comparison numerator/denominator through
`story=composed-share`; a busiest-day finding carries `story=peak-day&day=YYYY-MM-DD`.
The server derives route totals from the same grouped read as the daily series.
Preview, frozen storage, captions and all three image formats retain the selected
story. Existing report URLs and previously stored snapshots remain compatible.
A received postcard is an acceptance event in the selected period, not the
current moderation queue. Contribution-page opens remain recorded actions,
not completed submissions.

The native owner report can preview and explicitly permit a public summary of
`app_open_action` for one published stack instance. The server recomputes that
scope, requires the complete preview digest and consent, then checks current
owner membership and published-instance eligibility in the insertion itself.
A changed count requires another preview. This route does not accept client
counts or private record content; the public `/api/reports` route cannot select
owner measures.

The public projection includes only the event definition, dates, counts/daily
series, coverage, source revision and demonstration/unclassified/mixed traffic
classification. It excludes workspace names, instance labels, scope IDs and
record bodies. Historical counts describe an instance, since an instance ID
can survive a change of application; they are not relabelled with its current
app identity. Demonstration summaries are not customer adoption.

## Australian AI opportunities

Open [the reader totals](https://composer.loftwah.com/api/resource-summary?resource=opportunities&days=7) for seven UTC days, including today. Use `days=30` for a longer window. The regular resource summary keeps the same scope as before.

| Action | What a browser reports |
| --- | --- |
| `directory_open` | The directory loaded, including a reload or a new filter selection. |
| `detail_open` | A listing loaded, including a closed one. |
| `organiser_click` | A reader activated “Continue to the organiser”. A status link cannot add to this count. |

These are three independent totals. Repeats and automated visits can contribute. A click cannot establish arrival, eligibility, an application or a hire. A missing observation leaves the value unknown. The collector keeps at most 1,000 counts per action per UTC day for 35 days. The shared rate limit can drop additional events.

On the configured public origin, expand **About reader activity** and choose **Browse without activity counts**. The directory carries the exclusion through filters, listings and the return link. Any `qa` parameter, `analytics=off`, Global Privacy Control or Do Not Track also excludes the visit. The browser sends the contract number, the fixed resource name and the action to the existing resource collector. It omits credentials and the referring URL. The totals contain no listing ID, person, draft, search or session.

Apply the additive `0063_opportunity_actions.sql` migration before deploying the reader. It creates an empty table alongside the resource totals. Existing rows and constraints stay in place. Confirm the target database, pending migrations and recovery point before applying. Check both summaries afterwards. An unavailable count returns 503. An empty window returns a null total.

Run `node --test tests/opportunity-actions.test.mjs` to check isolation, migration, opt-outs, limits and retention. Run `node tests/opportunity-measurement.browser.mjs http://127.0.0.1:4321` against a development server or omit the origin to use the public pages. Both paths intercept writes and organiser navigation and use disposable SQLite for the counts. They do not establish production usage.
