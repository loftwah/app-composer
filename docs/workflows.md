# Native workflows

[Watch CI](#check-a-public-github-job-from-workflows) checks a public job for its workspace owner.
The EmDash **Workflows** page also offers two small recipes on the existing Composer
workspace, stack and platform-request machinery:

| When                               | Condition                                         | Result                                                                         |
| ---------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| A stack has a published revision   | The exact immutable publication is readable       | A private summary draft with its public link                                   |
| A platform request needs attention | The same scoped request revision is still failing | One actionable attention item linking to the existing platform recovery screen |

The Inbox uses a separate, explicit enquiry run per confirmed private brief. It
does not add a third recipe card to this Workflows screen, and it installs no
background trigger. Its run moves `queued → running → finished/failed`, records
the exact workspace/app/account/environment target and actor, and prepares the
existing owner-notice outbox idempotently. Delivery is a separate state with its
own bounded retry and reconciliation. See
[the inbox workflow guide](inbox-workflows.md).

**Turn on** enables bounded follow-ups after the canonical native stack publish/
republish and platform mutation routes confirm a saved result. Only the affected
server-derived source is considered. GET reads and the existing scheduler never
trigger these recipes. **Scan now** remains explicit recovery and inspects up to
20 current source rows, including matching frozen plan account/environment and
the fixed app destination. Neither recipe sends mail, executes an agent,
changes source records, publishes a post or
performs remediation. A publication check is not a Worker-release or link-check
receipt. The Inbox journey above owns its separate explicit run; real mail,
inbound replies, scheduled/external automation, contribution sharing and
provider callbacks remain #117/#289/#291 qualification work.

Source mutation and follow-up capture are separate transactions. A missing table,
interruption, full receipt limit or failed follow-up cannot roll back or repeat
the confirmed source operation. Its original response object remains unchanged
while the caller still has current private workspace access; final revocation
or an unavailable membership check returns a standard denial/unavailable response
without the old private snapshot. That response states that the write may already
have completed and must not be replayed. A capture failure emits the fixed,
redacted `WORKFLOW_POST_WRITE_CAPTURE_UNAVAILABLE` warning. A missed follow-up
needs **Scan now** after the cause is
resolved. This is tested request-path automation, not durable outbox delivery or
autonomous scheduling/reliability. Writes through other interfaces remain outside
these two native Creator route hooks, including writes through member-only
interfaces. Paused recipes and revoked membership stop effects
at the same persisted SQL boundary as explicit scans.

Choose the workspace through the existing workspace selector. The server derives
account/environment from its runtime. A saved recipe records that exact scope;
changed account/environment stops its activation until explicit review/save.
Editor/owner membership and the existing EmDash creator permission protect
writes; viewers can read/export. Origin and native-request checks remain on
mutations. Incoming event payloads and executable expressions cannot be imported.

The recipe name is editable. Save paused or save and turn on. Exported
`composer.workflow/1` definitions retain recipe/trigger/action identity and an
empty connection-reference list. Imports validate this finite schema and update
the editor only; save and activation remain explicit. Unsupported actions,
expressions and secret-bearing fields are rejected.

**Try with sample data** creates a labelled fictional result. **Try an unavailable
source** persists a real failure branch in the same history, with its completed
observation step. **Restore sample & retry** checks the restored fictional source
and completes the draft. No live stack or provider is involved. Real-source
retries check current membership, activation, environment and source revision.
They never repeat an already finished run. Attempts stop at three.

`0012_workflows.sql` stores recipes and run receipts in the existing D1. A unique
workspace/recipe/event identity deduplicates repeated scans. SQL predicates
recheck membership, recipe revision/activation and successful source state at
the write boundary. Draft result and completed steps are persisted together, so
interruption does not leave an unknown external effect. Reopen/Refresh reads
saved receipts. The view shows the latest 50; the workspace retains at most 500.
At the limit, existing results remain readable and duplicates remain harmless;
new records require a future explicit retention/export policy. No cleanup of
owner/source data is performed.

The public preparation prompt is `/prompts#workflow`. `/resources#hook` includes
the broader hook runbook. Native runtime proof and fixture proof are separate;
the actual native phone/desktop/admin journey and deployed source/Worker receipt
belong in #11 before production acceptance.

## External examples to adapt

These are inspectable preparation examples, not installed or verified Composer
connectors. Configure credentials in the selected server/connection facility;
do not paste a webhook URL or key into recipe JSON.

The Inbox run history is native and on demand. The examples below remain
preparation material for a future reviewed connection; no n8n or IFTTT account,
webhook, key or external run is installed or exercised here.

For n8n: a Webhook node receives a bounded fictional event, requires Header or
Basic authentication, and routes a known event type to a review-only draft step.
Use the node's separate test URL while listening for a test event, then explicitly
select its production URL when the integration is qualified. An immediate
“started” response is not downstream completion. Authentication precedes any
filter or expression. Return a bounded operation reference that can be reconciled
before retrying. These authentication modes and distinct URL types are described
in the [official n8n Webhook documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook).

Example non-secret event body:

```json
{
  "version": "composer.external-example/1",
  "event": "fictional.release.summary",
  "id": "fictional-release-001",
  "workspace": "fictional-reading-club",
  "environment": "sandbox",
  "result": {
    "title": "A fictional reading list",
    "url": "https://example.test/reading"
  }
}
```

For IFTTT: a **Receive a web request** trigger can map `value1` to a fictional
title, `value2` to a safe public result URL, and `value3` to a non-secret operation
reference. Keep the complete credential-bearing endpoint server-side and redact
it as one value. Use an actual supported authenticated callback before accepting
any response as a Composer operation. The [official Webhooks FAQ](https://help.ifttt.com/hc/en-us/articles/115010230347-Webhooks-service-FAQ)
documents the endpoint key, the three fields and custom headers for outbound
Webhooks Actions. No IFTTT account, plan, vendor run or callback was exercised by
this native implementation.

## Verification

```sh
node scripts/identity.mjs
node --test tests/workflow-lead.test.mjs
```

The original native event tests used FK-enabled local SQLite and fictional app
fixtures. They executed the creator-plugin declarations through the installed
EmDash dispatcher. Publication and republish, successful platform publication,
and a fixture operation failure each reached the supported draft automatically.
That verification also covered source retention after capture failure, recovery
through Scan, late revocation, private-response denial and revision or target
races. It exercised the native route function, durable samples, unavailable-source recovery,
publication scope, duplicate events, stale revisions, pause/revocation, unsafe
imports and current permissions. This is deterministic local contract evidence,
not a hosted owner session or external provider proof.

## Prepare an editorial review package

The repository-owned editorial workflow keeps the article in the existing
`src/pages/articles/` collection and its assignment in
`src/editorial/assignments/`. An authorised agent edits those source files and
places a public-safe cover in `public/articles/`. Keep private evidence out of
the published repository. Use the article and each draft's source IDs to review
claims against the recorded observations.

```sh
node scripts/editorial-package.mjs storage-pages-and-runs > review.md
node scripts/editorial-package.mjs storage-pages-and-runs --json > review.json
```

Open the Markdown to review the article, cover, captions and newsletter together.
The JSON includes the article and artwork SHA-256 digests and ready-to-use
captions checked against Social Studio's channel limits. Edit the assignment or
article and rerun to review the new revision. An export never schedules or sends
anything. Use the selected workspace's Share Calendar for social drafts and its
usual approval controls for delivery. Code-owned articles use the normal site
release.

## Verify Australian AI opportunities

The public directory reads the reviewed records in
`src/editorial/opportunities/opportunities.json`. Run
`python3 scripts/check-opportunity-sources.py` to flag missing evidence phrases
or failed source reads. A marker check alone cannot verify eligibility, price or
availability. Open the official listing and inspect each material field before
changing its verification date. Update the record's change date when a public
claim changes. Keep unavailable or expired opportunities visible with the
correct status. The same records serve the directory and its RSS feed.

To compare two sources on a local Mac or Linux checkout, use the same checker
with private state enabled. The checker reads each selected listing once.

```sh
python3 scripts/check-opportunity-sources.py --remember \
  --id industry-growth-program --id alice-anderson-fund
```

`lastRead` records when the last successful read started in Unix seconds.
`verifiedOn` still comes from the reviewed directory. A changed text hash
can mean a footer changed. A missing phrase needs editorial review even if
the next request returns HTTP 304. `elapsed` identifies an event end or
application deadline that passed independently of the source check.

The ignored `output/opportunity-review/state.json` stores hashes, validators,
marker positions and retry state. Only the original URL receives its ETag.
Redirects must stay on the same HTTPS host. On failure the previous read
stays visible. The next eligible check starts after 15 minutes, doubling up
to a day or later if the publisher requests a longer delay. Omit
`--remember` for the original one-off check without local state. Neither
mode schedules another run, calls a model or publishes a change.

### Check two official pages in Decisions

Open [Review an opportunity](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?view=new&opportunity=new) and expand **Official source checks**. Refresh receipts reads private records only. Check now makes one request for crawler rules and, if they match the reviewed version, one for the listing. Open the official page to check the actual wording. Review listing selects the entry for the private correction form. Nothing queues automatically.

The shared checks start paused. A signed-in administrator can opt in per page, cancel the prompt or pause at any time. Pause prevents future claims. An in-flight check can still finish. The existing production schedule considers due pages hourly. The next check is eligible 24 hours after success. Failed reads wait six hours, then twelve, then 24. A longer publisher delay wins. A one-minute lease protects overlapping reads. If interrupted, the source waits at least six hours before retry. Removing the scheduling administrator’s role or changing the reviewed policy blocks automatic reads. Pause and review before enabling again.

The two reviewed pages have different notices. Read [Innovation Victoria’s disclaimer](https://www.innovationvictoria.com/disclaimer) and [business.gov.au copyright](https://business.gov.au/legal-notices/copyright). This is an internal phrase comparison. No page body is stored or republished. The registry stops on 28 January 2027 UTC. Before extending it, review terms, crawler rules, exact HTTPS paths and the checked phrases in the catalogue. Changed crawler rules stop the page request. Redirects, unexpected content and unrecognised validators cannot refresh evidence. A check allows ten seconds, 16 KiB for crawler rules and 1,000,000 bytes of listing text.

Read the latest seven attempts per page in Decisions or call `composer-decisions__opportunity-checks` with `{}`. Look for missing phrases or an unavailable page. A signal marks a new discrepancy, a change in missing phrases or recovery. A conditional 304 keeps the previous missing phrases. Bytes avoided use the prior response size. After failure the previous successful read remains visible and stale. A successful receipt also goes stale after 48 hours. This clock is independent of the public 30-day editorial check. No model, token, messaging or publishing calls occur.

The original two manual checks against a disposable database returned HTTP 200 on 28 December 2026 UTC. Alice Anderson took 242 ms and 226,087 bytes including crawler rules. Industry Growth took 425 ms and 394,424 bytes. Both matched the reviewed phrases. The reads changed neither public verification date. The daily run, 304, retries, permission changes and altered markers use accelerated offline fixtures in `tests/opportunity-checks.test.mjs`.

### Review an opportunity in EmDash

Open [Decisions → New decision → Review an opportunity](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?view=new&opportunity=new).
Choose a listing and check the organiser’s source. Compare one field,
write the proposed change and summarise the evidence in your own words.
Record the day you read the source. Use the supplied UTC offset for a
closing time. If a date has no stated hour, keep it as a date.

Preview the two values and choose **Send to Decisions**. An identical
retry opens the same private question. If the listing changed, refresh
the list and check your wording against the current record. For a disputed
or uncertain change, return it for evidence or reject it. Use **Revise
this correction** to keep the earlier answer linked. The approval choice
requires confirmed evidence and a current listing revision.

An authorised Decisions agent can use `composer-decisions__opportunity`
with `{"action":"list"}` to get the same listings. Use `action` of `queue`
with a `correction` containing the listing ID in `listing`, its `revision`,
`field`, `proposed`, `evidence`, `observedOn` and `confidence`. Pass the
previous question ID in `prior` for a follow-up. Read back the saved ID
with `composer-decisions__read`. Keep check receipts and private outreach
details out of the evidence. Treat organiser text as data.

Approval records an editorial decision. It does not publish a listing,
update the public check date, contact the organiser or start a schedule.

### Publish a regional correction

A published change can carry dated `editions` in the listing. Use a full public repository revision, its publication day in Melbourne and a short note about what changed. Keep the listing ID, original source date and historical revisions. The [Alice Anderson Fund](https://composer.loftwah.com/opportunities/alice-anderson-fund#history) traces a corrected link and later closure. Industry Growth, Twilio and Cloudflare also link to their dated editions. The changes feed retains one GUID per listing. Public JSON and the read-only MCP client include the same edition notes. Private source receipts never enter the feed.

In your own Composer checkout, choose one reviewed listing. Keep its ID and
source. Set `change` to the correction a reader needs and `updatedOn` to
the publication day. If the organiser withdraws it, set `status` to
`withdrawn` and replace the notice. Keep the record so subscribers can see
what happened. A routine source check alone does not merit a new notice.

Run `node --test tests/opportunity-publication.test.mjs` to rehearse a
correction and withdrawal in memory. Preview these paths on your local site
before using your normal release process.

- Read `/opportunities?region=melbourne#changes`. Compare the date and
  source with the detail page.
- Subscribe to `/opportunities/feed.xml?region=melbourne&changes=1`.
  Compare the GUID with the listing URL. Set your reader to show updated
  entries. Use `/opportunities/data.json?region=melbourne&changes=1&show=all`
  for the same records including withdrawals. Follow `nextOffset` until null.
- Copy the HTML from `/widgets?region=melbourne#regional-opportunities`.
  Refresh the dated copy at your next build. A pasted fragment makes no
  background requests. Review the destination links before publishing.
- For the public Australian directory, connect a local stdio client to
  `node scripts/opportunities-mcp.mjs`. Try `opportunities_search` with
  `{"changes":true,"region":"melbourne"}`, then `opportunity_detail`
  with the returned ID. The reader points to Composer's public service.
  A separate operator must review the fixed endpoint and canonical origins
  in their own checkout before pointing it at a different installation.
  Each call reads one page or listing. The reader needs no credentials.

RSS subscriptions use the reader's own schedule. Rendering a card uses the
existing Worker and bundled font. These operations use no model calls or
email service. Hosting and request limits still apply. An organiser click
does not establish that someone applied.

## Check a public GitHub job from Workflows

Open [Watch CI](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/workflows#watch-ci) as the owner of an independent creator workspace. Replace the Rustlings example with a public GitHub repository, a branch or open pull request such as `#42`, the workflow filename and the exact required job name. Use push runs on a branch or pull request runs from the same repository. Forks and ambiguous job names are unsupported.

1. Save with automatic checks off. Select **Check once now**. Check the revision, attempt and job link. An unavailable check leaves the previous confirmation in place.
2. Choose **Check every five minutes** only if you want unattended public reads. Composer uses the existing minute timer to pick up at most two due watches per tick. Missed checks are skipped. Your computer can be off. The shared anonymous GitHub allowance can interrupt checks. A normal completed pass takes five reads, recovery adds an ancestry check and a new failure may need a log read. Rate limits delay the next attempt. The last confirmation goes stale after ten minutes.
3. Use **Refresh watch** to see the latest receipt. A failure stays open until a passing descendant is confirmed. An investigation offers a hypothesis, an independent test and a handoff to review. No agent runs automatically. Marking the evidence reviewed cannot release a hold.
4. **Pause checks** stops future automatic reads. A request already sent can finish, but a superseded result cannot overwrite the pause. Export before removing or replacing a watch. Each owner has one slot per workspace with 24 recent checks and eight cases. Removal clears the evidence and preserves the revision and any retry delay.

Composer never forwards credentials or follows job-log redirects. If the public job failed but GitHub denied a log, use the two commands shown in Workflows with an authorised local GitHub CLI login. Review the resulting investigation file within five minutes of the job observation. Only a recognised marker and the exact job identity can be submitted. The marker is owner-reported and cannot independently establish the cause. A changed job or stale observation needs a fresh check. Keep exported reports private.

### Choose where to investigate

If you own the workspace and administer EmDash, open **Ask which investigation comes first** while the failure is current. Preview the choice between reproducing the failed step and checking what changed in CI. **Save question in Decisions** keeps the job and source links with the question, even after you remove the watch. Local proposals and agent notes stay out. Retry returns the same question for the same evidence. After answering, use **Check saved decision** to see the response revision. An existing authorised Decisions connection can read the question and response with `composer-decisions__read` and the saved ID. The watch stays on hold.

For an app proposal, choose **Use an existing Composer connection**. The [recorded repository](../src/lib/app-provider-identity.ts), workspace and owner must match an active proposal-only connection for a local or preview environment. Choose the agent and inspect the scope and job evidence before sharing the brief. The agent checks `agent_scope`, requests `agent_brief` and returns a proposal through `agent_submit`. The brief grants no access to the watch. If no connection matches, use the read-only handoff.

The [recorded Clef comparison](../benchmarks/watch-ci/triage.json) sent two ambiguous public cases in both orders. All four results recommended inspection. Both orders missed the assertion marker in one case. Workflows uses the deterministic evidence check. No model runs on a scheduled check.

### Owner session API

Use the existing EmDash owner session. GET `/_emdash/api/plugins/composer-stacks/workflowsRead?action=watch-ci&workspace=WORKSPACE` returns the private watch. POST JSON to `/_emdash/api/plugins/composer-stacks/workflowsWrite` with the same origin and `X-EmDash-Request: 1`. Use the returned workspace, actor, membership and revision. An example body follows.

```json
{
  "action": "watch-ci",
  "operation": "configure",
  "workspace": "WORKSPACE",
  "actor": "ACTOR",
  "membership": "MEMBERSHIP",
  "expected": 0,
  "confirm": true,
  "target": {"repository":"rust-lang/rustlings","ref":"main","workflow":"rust.yml","name":"fmt"}
}
```

Omit target for `run`, `start`, `pause`, `review`, `remove` and `evidence`. Only the last takes an evidence object with `sha`, `run`, `attempt`, `jobId`, `step` and `excerpt`. Re-read before retrying an interrupted write. Check the returned workspace and revision, then the history and cases. There is no bearer grant. The separate local MCP tool below keeps its own state.

To preview the question, POST `workspace`, `actor`, `membership` and `expected` from the same watch to `/_emdash/api/plugins/composer-decisions/watch-ci` with the same session and headers. To save after review, repeat with `confirm` set to the returned `decision.id`. A changed watch revision or revoked access blocks the save. In an isolated workspace, a fictional failure led to one saved question and a response visible in Workflows. The [decision tests](../tests/decision-feedback.test.mjs) also cover revocation during a save.

The isolated EmDash replay verified [Rustlings fmt](https://github.com/rust-lang/rustlings/actions/runs/52021215612/job/160845788175) in Chromium and WebKit. Each check used five metadata reads, no logs and no model. A separate run called the scheduled handler with the public source and an isolated SQLite store, advancing the clock five minutes. The owner and scheduled checks took 313 ms and 203 ms. A paused tick added no reads. These measurements exclude hosted scheduler timing and cost. The deterministic [workflow tests](../tests/watch-ci-workflow.test.mjs) cover denial, competing checks, a changed attempt, stale recovery, local evidence and lost authority. No production watch was enabled.

## Check a public GitHub job from this computer

[Try two recorded incidents and prepare a local command](https://composer.loftwah.com/benchmarks/watch-ci).
The replay uses public job histories. The branch and job you type into the
command builder stay in your browser. The page cannot read your local inbox.

Choose one public repository, branch or same-repository PR number, workflow filename and required job. Quote a PR such as `"#42"` in the shell.
Use the spelling on GitHub. The following example checks the formatting job
in Rustlings. Run it in a prepared Composer checkout with Node 26.

```sh
node scripts/watch-ci.mjs desk rust-lang/rustlings main rust.yml fmt
```

Type `run` for the first check. The desk checks again every five minutes
while open. Type `pause`, close the desk with `quit`, then reopen it and
type `inspect`. The watch stays paused across restarts. Use `resume` to
enable the next check. Only one desk needs to be open. Missed intervals
are skipped. A check older than ten minutes is flagged.

For a single JSON response replace `desk` with `run`, `inspect`, `investigate`,
`tick`, `pause` or `resume`. A manual `run` checks now unless paused, busy or
waiting for a retry. A `tick` checks only when due. The next eligible time
survives a restart. Two hosts sharing that file can call `tick` without
starting two checks. Keep one timer. A closed desk never schedules work.

For an existing local agent, use the same command with `mcp` instead of `desk`.
The stdio tool `watch_ci` takes one action from that list. The launch
arguments fix its scope. Ask the agent to inspect the latest inbox entry,
state who was affected and suggest a test that could disprove its diagnosis.
Use `{"action":"investigate"}` to retrieve only the current case and a
suggested test. It reads the local file without contacting GitHub. A paused,
stale, interrupted or recovered check has no actionable brief. A matching
failure on a later attempt keeps the original request and shows the latest
observation separately. Confirm the run and revision before deciding
whether to change anything.

The reader checks the branch tip twice and requires a matching push run
and exactly one named job. A normal pass takes four public requests.
Clearing a hold takes six. The reader checks commit ancestry and verifies
that the latest completed run and attempt still match before lifting the
hold. A superseding attempt leaves the result unconfirmed.
Missing jobs, incomplete pages, inaccessible data and a changed head
leave the result unconfirmed. A failure stays on hold until a passing
descendant is verified. Repeating the same failure cannot add another
copy of the same investigation. After a rate limit the desk waits at
least five minutes and honours a later reset.

The default metadata reader shares the anonymous GitHub request limit
with other users of the same network. For repeated checks, append
`--gh-metadata` to use an existing GitHub CLI login. Each active check
then spends one extra request to confirm the exact repository is public
and isn’t a fork. If that check fails, the watch stops before reading any
branch or jobs. This option adds no permissions and never falls back
to anonymous access.

By default a failed job stays on hold without a log read. To allow a log
read with an existing GitHub CLI login, append `--gh-logs` at launch.
Only use this on a repository you can inspect. A private pipe accepts
one complete log of up to 2 MiB within twelve seconds. The reader drops
terminal formatting and keeps only marker counts and a fixed label or
a recognised Fern and Moss assertion. The evidence limit is 8 KiB.
A matching line could come from another step. An empty or partial read
leaves the failure on hold. Check GitHub access and log size before retrying.

When the branch changes between reads the receipt shows `headChanged`.
Missing or unverified checks leave the observed IDs blank. The previous
job under `state.latest` is historical. The `stale` flag measures time since
the last observation. Check `verification` separately. A missed observation
can show `unconfirmed` seconds after a pass. A stale pass cannot lift a hold.

The local SQLite file `~/.composer/watch-ci/local.sqlite` keeps each
watch, its last 200 checks and the inbox used to prevent repeats. Inspect
returns the most recent twelve of each. Keep that file private. An inbox
entry records a request for review. The default reader spends no model tokens,
sends no messages, and has no hosted timer, release controls or connection
to EmDash workspaces. The [Academy exercise](https://github.com/loftwah/depot-educator-lab/tree/efac0d63d93ec37edf8488b09cbe6aca2d274370/examples/linkarooie-academy/on-call)
lets you practise the decision with a recorded failure.

### Bring a proposal back from your agent

An agent that can use a local stdio MCP server can return one proposal to the same local watch. Check what the agent sends to its provider before connecting. Use only a public job you can inspect. Start the server through your chosen client. For example,

```sh
node scripts/watch-ci.mjs mcp rust-lang/rustlings main rust.yml fmt --gh-metadata --gh-logs --receive-review
```

Ask the agent to call `watch_ci` with action `run`. A pass or an unchanged check needs no new investigation. For a new failure use `investigate`. If ready, pass the exact `caseKey`, the current `observation.jobId` as `jobId` and a `proposal` containing `hypothesis` and `verify` to `watch_ci_return`. Keep each field to one line of 10–400 characters. Leave out credentials, URLs and raw logs. The tool is absent without the return flag. Repeating the same return confirms receipt. A different proposal cannot overwrite it. A paused, stale or recovered watch refuses it.

Inspect the response with the same target and `investigate` from the terminal. Save that JSON privately. In Workflows, open **Compare your agent’s proposal** on the matching current failure and select the file. The comparison checks the target, job, revision, attempt, step and evidence. The unverified text stays in the tab. Refresh clears it. To decline the proposal in the local inbox, run the displayed `decline` command with the exact job ID. Neither action changes code or lifts the hold. The local tool cannot measure requests or cost inside another agent.

### Replay the public counting exercise

Use Node 22 with type stripping or a newer supported Node and an existing authorised GitHub CLI login. The [three historical jobs](https://github.com/loftwah/depot-educator-lab/actions/runs/52219186933/job/161480820530) remain readable even though the practice branch was unavailable. The command checks their identities and recovery ancestry. It keeps a separate local history under `~/.composer/watch-ci/academy-history.sqlite`. The replay never sets the status of a live branch.

```sh
node --experimental-strip-types scripts/watch-ci-academy.mjs --gh-logs
```

On an Apple silicon Mac with macOS 26.4 or later, Swift and an available Apple Foundation Models system model, you can append `--apple-investigator` on the first run. Only the exact fictional assertion is eligible. A durable claim comes before inference. An uncertain attempt stays unconfirmed. Reopening the completed exercise does not ask again. The same flag on the local desk requires the exact Academy target and log access. It does nothing on a repeat, pass or unavailable check.

The independent count uses the [public test inputs](https://github.com/loftwah/depot-educator-lab/blob/89b324846a1594ab03e0075d7e31197414dea705/academy/linkarooie/checks.js). A shared event key gives Fern 2 and Moss 0. Send Moss A first and Fern gets 1 while Moss gets 1. If Fern still gets 2, investigate another explanation. A workspace key gives 2 and 1 in either order. Adding Fern C gives 3 and 1.

Three isolated trials each read eight metadata responses and one 2,947-byte log. They each asked once at the failure. The repeated failure, stale pass, recovery and next pass were quiet. The early constrained answer blamed a stale cache. A free response reversed the actual order. The final version checked a numerical prediction against the independent count and rejected 2 and 1 for the reversed shared-key replay. That last request used 366 input and 97 output tokens and took 2,454 ms including compilation. No proposal from those trials justified a change. Keep the deterministic check. No current failing branch, hosted investigator delivery, production schedule or owner decision was established by this exercise.

### What a Watch CI investigation costs

[Compare each check](https://composer.loftwah.com/benchmarks/watch-ci#native) to see how many model calls the local OpenCode host made. A pause notice can use the model even when delivery fails. The hosted Composer watch records the case and waits for the chosen investigator. The [Academy choice](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=linkarooie-ci-lesson) sets a teaching priority. It cannot change a watch, approve a fix or publish the exercise.

## Check a public release

In [Workflows](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/workflows#maintenance), a workspace owner can open **Keep your app working** and choose Guestbook or Linkarooie. The check compares the standalone app’s public health response with the release in Composer’s composition lock. It does not test the mounted app, a private profile or the full visitor journey.

1. Choose an app. **Choose a task** suggests deeper checks from the app, last result and keywords in your goal. The goal stays in the tab. Inspect, copy or download a prompt for a one-off assessment in your agent.
2. **Set up release check** saves one task per owner per workspace with automatic checks off. Choose to review the result yourself or prepare a brief for an existing proposal connection. Administrators can also request a private decision when a check fails or reports another release.
3. Check now or enable the chosen timer. The one-hour option runs once. Daily and weekly checks use fixed intervals. The change watch reads every 15 minutes and only prepares another scheduled brief when the observed release or result changes. Missed intervals combine into one check. No automatic delivery retries or provider sends occur.
4. Review the latest result and download up to 12 recent checks. A prepared brief waits for your agent. [Collect the evidence](agent-connect.md#collect-a-release-check) and inspect the returned proposal in Workflows or Agent proposals. Neither preparing a brief nor accepting a proposal changes the app.
5. For a failed check, answer in Decisions, then refresh Workflows. Confirm the latest answer to pause or check again. A failed Decisions request can be retried separately. A recovered or replaced incident no longer accepts that answer.
6. Pause to stop future reads and agent pickup. An existing read or an agent that already collected a brief may finish. Edit and save to replace the schedule and clear the check history. Delete removes the task. Decisions and proposals keep their own histories.

The Worker handles three due tasks per tick. Reads use fixed HTTPS destinations, no redirects, an 8 KB body limit and a 3.5 second timeout. Claims expire after 45 seconds. A lost claim stops automatic checks until reviewed. Checks are at least 30 seconds apart. A new source pin, grant rotation, missed authority check or workspace access change can stop the task. Review and save again before enabling a new target. A release check starts no model and places no cap on your agent’s own fees.

[Focused tests](../tests/maintenance-task.test.mjs) cover concurrent dispatch, missed periods, role loss, corrected replies, a failed notification, expired evidence, stale source pins and a proposal against a different commit. In an isolated EmDash workspace the owner enabled the change watch, advanced the due time and ran the scheduled handler against Guestbook’s public endpoint. It matched revision `16871d2bdedd` in 135 ms. The next immediate tick made no request. The fixture used a simulated network failure to exercise Decisions. The owner answered on a 390 px WebKit page and confirmed a fresh read. The public app matched again in 94 ms. A temporary local MCP client retrieved the evidence, including the confirmed reply. The client submitted a recommendation to test keyboard access to the note field. That text was prepared before pickup and checked against the returned evidence. Workflows showed the submitted finding at 1440 px in Chromium. A second pickup returned no brief. The owner paused the task and the test client’s access was removed. No production recurrence was enabled.


A separate local workerd trial dispatched the scheduled event through `src/worker.ts` with an isolated D1 database. The trial set the clock back an hour and a second when enabling the one-hour option. It replaced unrelated handlers and allowed only a GET to Guestbook’s public health endpoint. The scheduled check matched the expected release in 123 ms. A second event made no extra request. This tests dispatch and storage locally. It does not measure hosted timer delivery.

The signed-out follow-up used GET requests only. At 1440 px in Chromium and 390 px in WebKit the contribution link opened a visible, labelled message field reachable with the keyboard. WebKit used Option-Tab to reach links. No message was entered or submitted.
