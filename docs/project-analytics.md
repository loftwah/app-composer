# Project analytics

Open **Projects → Project analytics** in EmDash. Choose a project to see its recorded activity, endpoint checks and underlying sources. Use **Workspace outcomes** for private creator stack and app-instance reports. [Open Project analytics](https://composer.loftwah.com/_emdash/admin/plugins/composer-analytics/projects)

## Find a change

Choose a project and measure above the chart. The first suggestion follows catalogue order and favours a changing series whose daily values match the exact total. It never ranks listening time against game starts. A flat mark means zero. A cross marks a gap. Select **Inspect days** to open the peak day or, without a clear peak, the last day. Compare that reading with the previous period in the project report.

**Endpoint checks now** uses the latest samples even when the usage window is historical. **Failed checks** lists current failures. **Missing or overdue** lists checks waiting for a first sample, overdue checks and unavailable histories. **Usage limits** includes missing measures, incomplete days, sampled values, lower bounds and totals that do not match the daily records.

Use **All project analytics** to return to your filters and the project you opened. The search stays in memory while you move between reports. Reloading clears it. Bookmark **Dated report** to retain the featured measure and group on the overview, or the selected day and measure on a project. Both links include the UTC dates and require administrator access. Search text stays out of the link and export.

## Read a project

Tap or drag the timeline, use the arrow controls, or play through the dates in order. **Link to this reading** reopens the chosen day and measure. In **Endpoint checks**, select a recent sample for its response, timing and revision where available.

- **Usage.** Select 7 or 30 complete UTC days. Inspect the same measure over those days and the preceding window. Period changes appear only when both series reconcile to exact totals, every day is present, and the producer confirms the same definition and comparable coverage. With a zero baseline, the count change is available and the percentage is unavailable.
- **Endpoint checks.** Open the named endpoint and its recent samples, daily coverage, failures and first-seen revision changes. Two adjacent failed checks flag repeated failure. Two missed 15-minute intervals make the latest result stale. A check against an HTML page covers the response from that endpoint. App actions and dependency health need their own evidence.
- **Evidence.** Download the full result as JSON or the selected measure as daily CSV. A dated link queries the sources again. Use the downloaded result to preserve the numbers as read. The public portfolio remains available for published aggregate data and frozen reports.

The producer owns its definitions and collection. Guestbook, Linkarooie, Link Check and Hello World use their existing bounded Composer counters. Their public app pages use a rolling window, while the source JSON carries the exact dates selected here. Treat listening time, game completions, clicks and other actions by their own definitions. A project can have a working endpoint and unavailable activity data. The overview shows both so you can see where to investigate.

## Monitoring

Composer checks registered endpoints every 15 minutes through its existing production schedule. Destination URLs and expected response shapes are fixed in source. The check records time, response class, status code, elapsed time and an allowlisted revision where the endpoint provides one. It stores neither bodies nor request or user details. One project can record one result per interval. Results are retained for 35 days and removed by the existing nightly schedule.

Checks that never ran remain missing. The checks use Cloudflare’s execution network and may observe an edge response. The daily table gives the number of expected, successful, failed and missing slots, with p95 response time once 20 successful samples exist that day. It cannot provide an availability SLA, locate a regression inside an app, or prove that a release caused a change in usage. The first recorded revision change gives the first observation time within the selected range.

The adapters reuse each project’s published aggregate report. To add a project, verify its public endpoint or build identity and add the fixed contract in [the monitor registry](../src/lib/project-monitors.ts). Add measures through [the portfolio registry](../src/lib/portfolio-projects.ts) once the producer publishes the definition, window and coverage. Use the [existing event dictionary](analytics-events.md) for Composer-owned events.

## Agent access

Use the existing EmDash endpoint at `https://composer.loftwah.com/_emdash/api/mcp`. An administrator can enable Agent access for **Project analytics** and issue a named token scoped only to `mcp:tools:composer-analytics`. The token expires within 30 days. The client also needs the existing Cloudflare Access connection. [Connect an agent to EmDash](agent-connect.md#read-project-analytics)

| Tool | Example input | Evidence |
| --- | --- | --- |
| Overview | `{"days":7}` | Daily usage, coverage and current check groups by project |
| Project | `{"project":"loftwahfm","days":30}` | Daily usage, prior comparison where supported, endpoint history and source links |
| Workspace | `{"workspace":"YOUR-WORKSPACE-ID","days":7,"end":"yesterday"}` | Private outcomes for a workspace the issuing administrator can access. Use optional `stack` and `instance` filters. |

The overview JSON and agent tool use the same `findings` groups. Each contains project IDs. Metric `daily` values start at the selected UTC start date. Null means missing. The `partial` and `capped` arrays contain zero-based day offsets. The metric link opens the dated project report with its definition and any eligible comparison.

For public data, use `compare_project_activity` at [Signal Room MCP](https://composer.loftwah.com/activity/portfolio/room/agents). This tool uses the same period comparison as EmDash and returns published usage only.
