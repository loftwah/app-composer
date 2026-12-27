# Personal Creation Wishlist

[Tracking issue #2387](https://github.com/loftwah/app-composer/issues/2387)

## The outcome

Maestro should make it easy to create, operate and keep improving things you own: useful apps, websites, lessons, media, campaigns and games. Start from an outcome, a working example or something you already have. Let the person choose a few meaningful details, see a result quickly and keep shaping that same project.

The owner's description is a **personal, headless-capable Spawn for more than games**, with templates that supply momentum. A virtual world is an optional way to experience the work. A person should also be able to start from an ordinary web or mobile interface, their chosen agent, a script or an existing workflow.

**Recommendation:** use Maestro for the creation experience and project continuity; qualify Fungi/Oyster and its Apps for execution and tools; use Cloudflare for our hosted infrastructure and owned production destinations. Evaluate VibeSDK as an app-building component. Reuse the existing product and domain owners below.

**Status:** researched wishlist and proposed experiments. Upstream documentation and repository source were inspected; this review did not execute a new integrated creation workflow. A documented capability is not confirmation that it is installed, connected or qualified in our deployment.

**Reviewed:** 2026/12/15, Australia/Melbourne (AEDT, UTC+11) / 2026/12/15 UTC. Maestro source baseline: [`2c724a6082bc68d1666bd4cf2db60a5daff493a8`](https://github.com/loftwah/app-composer/tree/2c724a6082bc68d1666bd4cf2db60a5daff493a8). This is an AI-assisted technical planning document prepared from the owner's request and the primary sources linked below. GitHub publication is the requested deliverable; the proposed integrations and experiments remain future work.

## 1. What the person experiences

The opening screen should offer useful starting points:

- **Make something useful:** choose a small app and customise its purpose.
- **Make something from this:** supply an interview, track, article, image, project or collection.
- **Continue something:** resume a project, make the next episode or improve an existing result.
- **Choose for me:** suggest a small number of relevant outcomes using the material and preferences the person has already supplied.

A template should show a convincing example before asking for configuration. It supplies a default treatment, example content and a reasonable next step. Ask for missing details when they change the result; use editable defaults for ordinary choices. Keep free-form instructions available.

The experience to prove is:

1. Pick an outcome and, where useful, an existing source.
2. Choose from a few examples or accept the recommendation.
3. See a useful draft or working preview.
4. Ask for a specific change while keeping the parts already accepted.
5. Use, export or publish the result through its actual destination.
6. Return later to continue the same project.

**Headless capability** means those supported actions are available through the same underlying operations to agents and software. People still receive clear screens, progress and previews. Interactive sign-in and consequential decisions must be represented honestly wherever a provider or the user's chosen policy requires them.

**Personal ownership** means control of source, assets, application data, accounts, configuration, ongoing access and recovery. Spawn itself already documents external-agent APIs and Git projects; the distinction here is the breadth and operation of the personal system, rather than a claim that Spawn has no agent support or source access. [Spawn agent guide](https://www.spawn.co/llms.txt)

## 2. What already exists

| Foundation | Evidence reviewed | Implication for this wishlist |
| --- | --- | --- |
| Maestro's product direction | [Product definition](../PRODUCT.md), [roadmap](roadmap.md), [architecture](../ARCHITECTURE.md) | Guided creation, chosen agents and independently owned apps already belong to the product. Concentrate on completing the journey. |
| Existing creation records | [Creation workflow](creation-workflow.md), [source and revision schema](../src/lib/creation-workflow.ts) | Sources, corrections, revisions, outputs and placements already have a shared representation and scoped creation tools. Extend it for series and additional output types. |
| Existing agent and media interfaces | [Agent connection](agent-connect.md), [media runtime](../src/lib/media-capability-runtime.mjs), [Oyster follow-through](https://github.com/loftwah/app-composer/issues/422#issuecomment-7704547744) | Some tools already read and write real records. The generic proposal flow still does not execute a creation. Qualify the concrete installation and each supported action. |
| Oyster and Agar | [Fungi ecosystem](https://docs.fungi.computer/ecosystem), [Oyster suitability](https://docs.fungi.computer/is-oyster-for-you) | Oyster hosts Apps in the owner's Cloudflare account; Agar supplies typed App contracts. Named keys and MCP already connect external agents. |
| Trellis | [Workflow guide](https://docs.fungi.computer/apps/trellis) | Typed workflows, published versions, schedules, App events and starter templates exist. Reuse its graph contract where it owns execution. |
| Prints and Darkroom | [Prints](https://docs.fungi.computer/apps/prints) | Media generation and recovery already exist. Shared request identity and retained outputs are foundations for our adapter. |
| Cloudflare VibeSDK | [Repository](https://github.com/cloudflare/vibesdk), [SDK](https://github.com/cloudflare/vibesdk/blob/main/sdk/README.md), [setup](https://github.com/cloudflare/vibesdk/blob/main/docs/setup.md) | Programmatic app building, template selection, reconnect, follow-up, preview and deployment are documented. Evaluate a focused integration. |
| Independent creative applications | [Media Studio](https://github.com/loftwah/composer-media-studio), [Prints Desktop](https://github.com/loftwah/prints-desktop), [Share owner](https://github.com/loftwah/app-composer/issues/477) | Preserve editable originals and each application's lifecycle. A shared experience can link their actual records. |

The creation guide records existing placements but also identifies prepared social copy and an unproven native Studio import. Its narrow successes should inform the first template; they do not establish a complete portfolio-wide production loop. Source pins in [the blueprint guide](portfolio/blueprints.md) also need independent reuse evidence.

## 3. How the pieces fit

```mermaid
flowchart TD
  Person["Maestro templates and previews"] --> Actions["Shared creation actions"]
  Agent["Chosen agent or script"] --> Actions
  Actions <--> Context["Project sources, taste and history"]
  Actions --> Fungi["Fungi Apps and optional Trellis"]
  Actions --> Builder["Qualified app or media builder"]
  Fungi --> Builder
  Builder --> Owned["Owned apps, data and media"]
  Owned --> Share["Use, publish and gather feedback"]
  Share --> Context
```

This is a proposed responsibility map. It does not represent an already deployed integration.

**[Guestbook preview decision](guestbook-preview-decision.md)** [#772](https://github.com/loftwah/app-composer/issues/772) retains the agreed Guestbook private preview on one Computer through Oyster/Shed, and a hold on Trellis during its redesign. Newer Trellis documentation is a reason to requalify that choice under #772/#422; it does not itself clear the hold. The template experience can progress using existing qualified operations while this integration is resolved.

| Responsibility | Preferred route | Qualification needed |
| --- | --- | --- |
| Intent, suggestions, template choices, history and user feedback | Existing Maestro records, Init, Decisions and Inbox | One project must survive creation, revision and later continuation. |
| Agent intelligence | The user's chosen agent; Shiitake is a documented candidate to qualify | Confirm actual client, environment, tools and entitlements. A subscription does not automatically provide a hosted API allowance. |
| App methods and tool access | Existing Maestro operations plus Oyster/Agar through a narrow adapter | Discover the installed catalogue and map supported actions and results. |
| Repeatable steps | Existing Maestro workflow ownership first; Trellis on Cloudflare Workflows is a candidate for Fungi recipes after requalification | Reconcile the existing #772 Trellis hold, then choose one coordinator per run and retain its run ID. Maestro can display its state without creating another scheduler. |
| Software generation | Existing chosen-agent route first; compare VibeSDK through its SDK for the app-building portion | Preserve the upstream session ID and verify preview, update, retained data and export. |
| Media production | Prints/Darkroom and independent Media Studio or qualified provider tools | Keep originals, generation identity, editable project references and output revisions. |
| Production hosting | Ordinary Workers and resources in the creator's Cloudflare account for the first owned-app recipes | Follow the existing roadmap. Workers for Platforms is a separately qualified managed-hosting option. |
| Verification and delivery assets | Existing checks and browser/computer tools; Cloudflare Browser Run where appropriate | Inspect the actual output and capture useful screenshots or media. |
| Published output | Existing Share, app destinations and social publication integrations | Record the exact revision, destination and actual result; a prepared draft remains a draft. |

Cloudflare already supplies [durable agent infrastructure](https://developers.cloudflare.com/agents/runtime/), [retryable workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/), [isolated hosted user Workers](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/), [sandboxes](https://developers.cloudflare.com/sandbox/) and [browser execution](https://developers.cloudflare.com/browser-run/). Use only the services a recipe needs.

Building and serving are separate responsibilities. An agent on a person's computer can produce an app served on Cloudflare. A Linux build or render job can create media for durable storage. VibeSDK's current Dynamic Worker preview route does not require a persistent Linux preview server. Check the chosen version and plan before installing optional infrastructure. [VibeSDK setup](https://github.com/cloudflare/vibesdk/blob/main/docs/setup.md)

### A template is an executable recipe

Extend existing Init, composition, capability and creation records with the following information. This table is a proposed contract, not an implemented new API.

| Template information | What it makes possible |
| --- | --- |
| Stable ID, version, outcome and example result | Choose confidently and reproduce the same recipe. |
| Required inputs, examples and editable defaults | Start without writing a detailed prompt. |
| Compatible capabilities and executor versions | Explain what will run and what is unavailable. |
| Source, brand, voice and reference selections | Retain the person's material and taste. |
| Steps or existing workflow reference | Execute and continue the actual work. |
| Expected artefacts and acceptance checks | Know what a complete result contains. |
| Required connections, grants and spending limits | Resolve setup at the point it is needed. |
| Estimated time/cost and observed usage | Make a useful choice and assess the result honestly. |
| Project, run, upstream operation and output references | Follow a job across products and interruptions. |
| Revision, recovery, export and destination support | Keep using the result after the first generation. |

If Trellis is selected after that qualification, use its existing `fungi.workflow/v1` validation and compilation rather than defining another graph language. Shared records should reference an independent app's state, not silently take ownership of it.

## 4. Wishlist for Maestro and our projects

Priority here orders this proposed programme. It does not replace the current delivery brief or activate every item at once.

### M01 · P0 · Useful starts without a blank prompt

**Wish:** an outcome catalogue with previews, sample material, reasonable defaults and a small number of recommendations. “Choose for me” should explain its suggestion in one sentence and produce something the user can react to.

**Completion evidence:** a newcomer starts an app and a media project without composing a detailed prompt; record meaningful choices and time to first useful result. Start with a proposed target of no more than four required creative choices, then measure it.

**Owners:** [#590](https://github.com/loftwah/app-composer/issues/590), [#21](https://github.com/loftwah/app-composer/issues/21). **Status:** product integration work.

### M02 · P0 · Templates that run, remix and update

**Wish:** versioned recipes that include the work, dependencies, examples, expected outputs and continuation actions. Support functional starters, visual treatments and complete outcome bundles as complementary template types.

**Completion evidence:** the same pinned recipe works with a second source/project; a recipe update preserves an existing user's accepted changes and identifies incompatible requirements.

**Owners:** [#600](https://github.com/loftwah/app-composer/issues/600), [#476](https://github.com/loftwah/app-composer/issues/476). **Status:** extend existing blueprints and composition.

### M03 · P0 · One qualified creation path through Fungi and BYO agents

**Wish:** connect a real selected Oyster installation and expose supported create, inspect, revise, cancel, continue and collect-output actions through the existing shared handlers. Describe available capability accurately in the UI and to agents.

**Completion evidence:** start one template in Maestro, inspect or continue it from the chosen agent, and see the same project, upstream run and artefacts. Keep an unsupported action visibly unavailable.

**Owners:** [#422](https://github.com/loftwah/app-composer/issues/422), [#597](https://github.com/loftwah/app-composer/issues/597), [#311](https://github.com/loftwah/app-composer/issues/311). **Status:** qualification and adapter work; documentation alone is insufficient.

### M04 · P0 · Creative memory that carries a series forward

**Wish:** a project retains established facts, source material, accepted visual and voice references, recurring people or fictional characters, previous instalments, corrections and unfinished ideas. Sources may be combined across formats with their provenance intact.

**Completion evidence:** create a second episode from new real project progress; preserve accepted identity and earlier facts while clearly incorporating the change. A correction identifies affected derivatives.

**Owners:** [#446](https://github.com/loftwah/app-composer/issues/446), [#2268](https://github.com/loftwah/app-composer/issues/2268), [#2278](https://github.com/loftwah/app-composer/issues/2278). **Status:** extend the existing creation ledger.

### M05 · P0 · Continue after interruption

**Wish:** show actual progress, completed outputs, the next actor and a useful continuation action after closing a tab, losing a connection or encountering a provider failure.

**Completion evidence:** distinguish a disconnected tab from a Computer that sleeps or stops. An existing remote job may continue; a stopped process needs an actual checkpoint/restart path, or an honest non-resumable failure. Recover the same operation without duplicate generation or publication. Cancellation stops new work where supported; uncertain provider outcomes remain visible for reconciliation. [Computer lifecycle boundary](https://github.com/loftwah/app-composer/issues/772)

**Owners:** [#289](https://github.com/loftwah/app-composer/issues/289), [#597](https://github.com/loftwah/app-composer/issues/597), [#220](https://github.com/loftwah/app-composer/issues/220). **Status:** connect existing run/recovery mechanisms. [Workflows retry guidance](https://developers.cloudflare.com/workflows/build/rules-of-workflows/) and [Queues delivery guarantees](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) explain why deduplication belongs in the application.

### M06 · P1 · Change one thing while keeping the good parts

**Wish:** selective revisions to text, a shot, a page, a voice selection or an app feature. Show which dependent outputs need a refresh.

**Completion evidence:** revise one part of a finished package, retain previous versions and accepted elements, and demonstrate that unaffected outputs remain unchanged.

**Owners:** [#2268](https://github.com/loftwah/app-composer/issues/2268) and [#446](https://github.com/loftwah/app-composer/issues/446) for creation/taste, the relevant Studio owner for edits, [#1432](https://github.com/loftwah/app-composer/issues/1432) for feedback and [#477](https://github.com/loftwah/app-composer/issues/477) for placements. Use [#367](https://github.com/loftwah/app-composer/issues/367) when an actual owner-satisfaction incident exists. **Status:** connect feedback and creation history.

### M07 · P0 · Finish, use and publish from the same project

**Wish:** every result has a useful next action: open the app, edit the original, export the package, place it in Share or publish through an authorised destination.

**Completion evidence:** source-to-output-to-placement links resolve to real revisions; revising the original can prepare a changed placement without losing the published history.

**Owners:** [#477](https://github.com/loftwah/app-composer/issues/477), [#586](https://github.com/loftwah/app-composer/issues/586). **Status:** complete the journey across existing destinations.

### M08 · P0 · Ownership you can demonstrate

**Wish:** export a working project with source, originals, mutable data, recipe/asset versions and a configuration manifest. Make connection reauthorisation understandable on a new installation.

**Completion evidence:** restore into an isolated owner-controlled target, reopen the result and make another change without depending on our original creation session. State any Cloudflare-specific dependencies.

**Owners:** [#425](https://github.com/loftwah/app-composer/issues/425), [#600](https://github.com/loftwah/app-composer/issues/600), [#9](https://github.com/loftwah/app-composer/issues/9). **Status:** portability and independent-reuse proof.

### M09 · P1 · Let people choose with their eyes and ears

**Wish:** show style examples, working previews, short audio choices and useful comparisons. Let a person say “more like this” or keep a favourite. Phone and keyboard use should work.

**Completion evidence:** complete a style choice and a targeted correction on phone and desktop; the retained preference changes a later result.

**Owners:** [#446](https://github.com/loftwah/app-composer/issues/446), [#623](https://github.com/loftwah/app-composer/issues/623), [Prints Desktop #25](https://github.com/loftwah/prints-desktop/issues/25). **Status:** product and interaction work.

### M10 · P1 · Always offer a worthwhile next move

**Wish:** suggest continuing a series, repurposing an accepted asset, finishing an abandoned draft or improving something that received useful feedback. Show why it is relevant. An optional playful world or progression layer can call the same actions later.

**Completion evidence:** recommendations use actual project history, can be dismissed or changed, and lead to a completed useful action. Measure return use and accepted outcomes.

**Owners:** [#590](https://github.com/loftwah/app-composer/issues/590), [#1432](https://github.com/loftwah/app-composer/issues/1432). **Status:** recommendation and continuity work.

## 5. Wishlist for Fungi

These are candidate requests recorded in our repository. Their status below reflects the cited documentation; actual installed behaviour needs a version-specific probe before an upstream report.

| ID / priority | Wish and evidence | Smallest useful proof or next step |
| --- | --- | --- |
| **F01 / P0** | **Consistent repository grants through workflow dispatch.** Oyster documents repository restrictions for direct HTTP, MCP and native Git, while workflow-node enforcement remains a follow-up. [Source](https://docs.fungi.computer/guides/run-your-own-oyster) | Exercise a repository-scoped key through the selected Trellis version. The workflow must preserve the same repository boundary as a direct call. Until qualified, avoid using a broader grant as a substitute for that promised boundary. |
| **F02 / P1** | **Incoming webhook triggers in Trellis.** The workflow guide marks these unavailable; manual, scheduled and App-event starts exist. [Source](https://docs.fungi.computer/apps/trellis) | An authenticated external event starts the intended published workflow once, with visible delivery identity and failure state. Use existing App events or manual starts for the initial proof. |
| **F03 / P1** | **Persistent voice identity, sound effects and audio references in Prints.** The documented audio choices lack custom/cloned voices, sound-effect models and audio reference inputs. [Source](https://docs.fungi.computer/apps/prints) | Select a supported, authorised voice/provider identity and reuse it in the next episode. Discover unsupported audio features accurately; qualify them independently. |
| **F04 / P1** | **A complete personal-instance backup and restore recipe.** Fungi's recovery guide distinguishes source, App state, configuration and Computer files; shipped host backups do not cover Computer disks. [Source](https://docs.fungi.computer/guides/back-up-and-restore) | Restore an Oyster project, App data, workflow versions and media to an isolated target, listing which parts the operator must export separately. Scope the recipe to Oyster rather than assuming every Hub service is required. |
| **F05 / P1** | **A clear versioned capability and authorisation matrix for headless clients.** Existing MCP/session guidance is useful, but Trellis describes both a restricted “Ask an Agent” flow and discoverable publishing methods. [Client guide](https://docs.fungi.computer/guides/call-an-app-from-your-own-server), [Trellis](https://docs.fungi.computer/apps/trellis) | Document the relevant host, method, caller role, grants and supported result. Test publishing versus answering a human review separately; differing paths may explain the documentation. Do not assume either blanket permission or blanket prohibition. |
| **F06 / P2** | **Private authenticated Site previews where that publishing target is useful.** Hosted Sites document public/unlisted visibility and a `private_unavailable` response. This is a Sites-specific limitation. [Source](https://docs.fungi.computer/guides/publish-a-site) | Share a preview with an admitted reviewer and deny an unauthorised visitor. Use an existing suitable private app/Worker destination where it already meets the need. |

Track Fungi qualification through [#422](https://github.com/loftwah/app-composer/issues/422). Recheck the current [version compatibility guide](https://docs.fungi.computer/reference/versions-that-work-together) before filing or implementing against a specific release.

## 6. Wishlist for Cloudflare

The existing [Cloudflare wishlist owner #1037](https://github.com/loftwah/app-composer/issues/1037) remains the destination for qualified Cloudflare gaps. These entries are cross-links and evaluation candidates, not a competing CF-GAP registry or an assertion that the underlying services are absent.

| ID / priority | Request or adoption experiment | Existing foundation and acceptance |
| --- | --- | --- |
| **C01 / P1** | **A maintained headless creator reference joining VibeSDK, MCP and an external agent.** First try a small adapter ourselves; contribute the useful result if an example gap remains. | The [VibeSDK SDK](https://github.com/cloudflare/vibesdk/blob/main/sdk/README.md) already offers programmatic operations. Prove one build, reconnect, change, preview and source export through Maestro/Fungi. Reuse [#995](https://github.com/loftwah/app-composer/issues/995). |
| **C02 / P1** | **Optional strict budget reservations and clearer remaining-budget information.** This is a precise improvement candidate for bounded creation jobs. | [AI Gateway policies](https://developers.cloudflare.com/ai-gateway/features/policies/#limitations) already provide spend controls. Documented limitations include estimated costs, unknown-price exclusions, concurrent overshoot, generally allowing traffic when evaluation fails, and no remaining-budget headers. Test the smallest gap; Maestro still owns the full job budget across compute and external providers. |
| **C03 / P1** | **A complete generated-app export/reinstall reference.** Include source, data, media, bindings and connection setup, with an actual recovery rehearsal. | [VibeSDK](https://github.com/cloudflare/vibesdk) provides useful export/restore foundations; an application restore point does not alone establish a coordinated backup of every dependency. Reuse [#995](https://github.com/loftwah/app-composer/issues/995) and M08. |
| **C04 / P2** | **Recipe resource manifests with install, update, health-check and cleanup examples.** Make supported Cloudflare templates easier to turn into owned ongoing applications. | [Workers for Platforms](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/) and existing Worker/binding APIs provide building blocks. Determine whether current tooling already covers each operation before proposing a new abstraction. Reuse [#990](https://github.com/loftwah/app-composer/issues/990) and our composition work. |
| **C05 / P1** | **A run-receipt reference spanning agents, workflows, model calls and final artefacts.** Correlate existing telemetry into a useful creation outcome. | [Agents observability](https://developers.cloudflare.com/agents/runtime/) and existing provider records are the starting points. Link one project/run to its source, real output, deployed revision and measured/unknown costs. Ask upstream only for a reproducible missing correlation or measurement capability. |

C01, C03, C04 and C05 begin as adoption or developer-experience proposals. C02 has documented limitations, but this review has not measured their impact on our workload. Our first delivery can proceed without waiting for any of these upstream changes.

## 7. Starter recipes worth shipping

The following are proposed recipes. The first two should establish the shared contracts before expanding the catalogue.

| Recipe | What the person provides | Useful result |
| --- | --- | --- |
| **Interview → continuing series** | An interview and a chosen audience/treatment | First episode, article or script, visual identity, social assets, source links and a next-episode plan. |
| **Make me a useful private app** | A familiar job and a few choices | A working tool, retained data, a preview, a meaningful second edit and an ownership bundle. |
| **Release → launch kit** | Actual release/change record | Demonstration, concise explanation, screenshots, landing-page update and publishable assets. |
| **Track → music campaign** | A track, title and visual references | Cover, visualiser, short clips, release page and reusable campaign identity. |
| **Teach this → interactive lesson** | A topic, source and audience | Explanation, diagram, worked example, exercise and acceptance criteria. |
| **My work → portfolio page** | Selected projects and evidence | A usable page with accurate claims, examples and a clear next action. |
| **Useful links → personal dashboard** | Destinations and preferences | A dashboard the owner can use and change from another device. |
| **What changed → recurring briefing** | Selected sources and a real decision need | A useful update with changes, evidence and suggested next actions. Scheduling is a deliberate recipe option. |
| **Choose between these → decision tool** | Options and relevant criteria | An interactive comparison with saved reasoning and a revisable answer. |
| **Existing work → next format** | A finished asset and destination | A suitable adaptation retaining its identity and links to the original. |
| **Show this → interactive demo** | A real capability or project | A runnable demonstration plus an explanation and share assets. |
| **Make something fun → mini-app or game** | A preference or accepted default | A playable result with simple controls; the same creation system can supply it without requiring a world interface. |

Mobile-friendly web apps and installable web experiences are a sensible first mobile target. Native store packaging should be a separately qualified recipe with its own build, signing and distribution requirements.

## 8. First experiments and delivery order

### Experiment A — the interview becomes a continuing series

**Purpose:** prove that the system supplies both creative direction and continuity.

Use the owner's cleared interview or an approved public equivalent. Offer three distinct treatments with examples. Produce one complete small package: an article, one short-video script, two useful social assets and a series-page preview. Retain source references and the accepted identity. Add a later real project update and produce episode two.

**Acceptance:**

- The person starts from the source and a few choices.
- The outputs agree on the underlying facts and carry a recognisable identity.
- A correction can be traced into affected drafts.
- Editable originals and the finished outputs are retained in their owning applications.
- One run is started through the UI and the continuation is performed by the chosen agent.
- An actual placement is recorded only after the relevant destination confirms it.

The interesting story comes from real work, constraints, experiments, failures and results. Fictional treatments remain available when that is the chosen brief; factual coverage preserves what actually happened.

### Experiment B — a useful app, then a real second change

**Purpose:** prove general creation outside media and games.

Start with a small private notebook or personal project tracker. Use a functional template with sample data and a few choices. Qualify the existing Fungi/chosen-agent route; compare a VibeSDK adapter only where it answers a specific implementation question under [#995](https://github.com/loftwah/app-composer/issues/995).

**Acceptance:** create and save data, reopen on another supported device, add a field or useful view, retain the original data and export source plus state. Identify the exact runtime/account and deployment revision. Distinguish a source-only export from a working restored app.

### Experiment C — disconnect, recover and keep ownership

**Purpose:** make “personal” and “headless” observable.

Reuse the app or media project from A/B. Test tab disconnection separately from Computer sleep/stop. Record whether execution continued, restarted from a saved checkpoint, retained only completed output or could not resume. Reconnect through another interface and reconcile the original run/request identity. Export the project and restore into an isolated target.

**Acceptance:** accepted outputs survive; recovery avoids duplicate generation/publication; a revoked or missing grant gives an accurate failure; the restored result can be used and changed. Record unknown costs and unsupported restoration boundaries.

### Sequence

1. Inspect one real installation and select a supported route. Reconcile #772's agreed one-Computer Guestbook pilot before expanding its Fungi execution scope; keep Trellis conditional. Resolve the minimum setup needed for A, using an existing qualified route where available.
2. Implement the outcome/template entry and thin adapter, retaining existing source and run records.
3. Complete A and gather the owner's actual judgement.
4. Complete B using the same user-facing lifecycle.
5. Apply C, fix the exposed gaps, then expand the catalogue.

Keep at most two active implementation units: the Maestro experience/template work and the Fungi/executor integration, with one integration owner. Domain work continues in its existing issues. Reuse the present benchmark runner and Share destination.

### What to measure

Record time to first useful preview, time to an accepted result, required user decisions, correction count, output completeness, successful continuation, return use, export/restore outcome and known cost per accepted result. Keep a user's judgement separate from a model's score.

Measure actual Workers AI consumption separately from third-party model use routed through AI Gateway. The mission is retained useful adoption, so a completed, used creation matters more than raw generation count.

## 9. Keep this wishlist current

Each numbered item retains its owner, evidence, last examined version, next experiment and result. Move it through **proposed → qualifying → verified gap or existing solution → implementing → demonstrated → accepted**, with a clear blocked/deferred route.

A passing probe may show that an upstream feature already solves the problem. Update the entry and adopt it. Record qualified Cloudflare requests in #1037 and Fungi integration findings in #422; record actual production deliveries in #11. Posting this wishlist does not mean a vendor received or agreed to an upstream request.

**Next concrete move:** build the interview-to-series template on the existing creation workflow while qualifying Fungi through #772/#422's agreed first pilot. Use that established route for the template's execution and then reuse the same lifecycle for the private-app template.

**Confidence:** 94% in the direction and documented capability map; 82% in the proposed integration route until the first real installation, continuation and recovery experiments are completed.
