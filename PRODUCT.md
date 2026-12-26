# Product
<!-- impeccable:product-schema 1 -->
Reviewed 17 November 2026. Sources include the owner’s creation and operations brief and [GitHub epic #1](https://github.com/loftwah/app-composer/issues/1).

## Platform
web

## Can App Composer build App Composer?

Our long-term goal is for a creator to rebuild and operate App Composer and its supported apps in their own account, then repeat the process from that installation. That would show creators how to take their own projects with them. The [public challenge](https://composer.loftwah.com/benchmarks/suites#self-rebuild) separates the local editor test from the planned independent builds. Neither build has been verified.

## Stack
EmDash, Astro, TypeScript, Cloudflare Workers, D1/R2, Access, GitHub and external Codex. App Composer owns current creator, project/portfolio, agent-orchestration and delivery/SRE product direction. Independent applications retain their own runtime and release authority. Woodhouse is a preserved predecessor, not an implementation dependency.

## Users
Creators, developers and teams who want to make and run something they own. Beginners should be able to start with an idea and references. Developers and operators should be able to inspect and control the underlying source, services and releases. Agents are also users of the platform’s structured interfaces. The human is MP from the beginning, including before they have an idea.

## Woodhouse lineage and succession

App Composer was born from [Woodhouse](https://github.com/loftwah/woodhouse-new) and has succeeded it as the active product and engineering operations platform. Woodhouse's factory, portfolio and agent-delivery work remains an important reference and public record, but new shared capabilities and necessary migrations belong in App Composer or their independently owned project. Carry forward the smallest useful, tested contracts instead of copying whole systems, maintaining dual authority or requiring Woodhouse for runtime, CI/CD or project management. Woodhouse can remain online without continuing as the coordinating platform.

## Product Purpose

App Composer is the reusable platform. Maestro is the main experience built and operated with it. A mini app can share the Maestro deployment, as Spin does, or have its own repository and release, as Paperwork does. See [Project Map](docs/project-map.md#choose-the-work) for the current boundaries.

Maestro is an open-source, AI-native creation and operations platform. Its purpose is to let people express an outcome and shape it to their taste while agents coordinate the tools and work needed to bring it to life. The person directs the outcome, approves consequential actions and retains control of their work, source, data and accounts.

### Personal software is a starting point, not a distribution ceiling

Owner direction, 2026/11/27 AEDT (UTC+11) / 2026/11/27 UTC.

**Bring your own agent. Build something for yourself, your team, a community or the world. Own it and run it on Cloudflare.** App Composer is not another mandatory agent runtime or a personal-app silo. Its advantage is the path from a useful small creation to an independently operated, publicly accessible product, using the same underlying project, source and infrastructure where supported. An app can remain personal forever; publication is a choice, not a milestone every project must reach.

- **Start with your own agent:** A user can give their agent the public Maestro URL and ask to use it. The homepage keeps the prompt library and a ready-to-copy starter above the fold. Shared public navigation keeps the prompt library within reach. The public agent guide and prompt library must be readable without signing in.
- **Personal and team use:** support genuinely private applications, scoped collaboration, reusable authorised account connections and discoverable agent-facing capabilities. Hide routine infrastructure setup behind the existing supported recipes; keep account, repository, resource, cost and permission details inspectable.
- **Public distribution:** enable deliberately published applications, websites, games, widgets, media and APIs on their own Cloudflare-backed destinations as appropriate. Public visitors should not need a Composer account merely to use an intentionally public experience. Public app use, public source/package publication and creative-asset sharing are distinct choices. Preserve private source material, credentials, data and administrative or agent actions; an unlisted URL is not access control.
- **Ownership and continuity:** retain independent source, release, data and account boundaries; allow the same authorised owner and chosen agent to update, operate, share, withdraw or recover supported outcomes. Avoid unnecessary Composer-runtime dependencies and don't require a new repository or platform migration just to change audience where the app's architecture permits it.
- **Cloudflare-first:** choose existing Workers, D1, R2, Access, caching, routing and other capabilities for the actual requirement. Growth from one user to a wider audience requires proportionate security, resource limits, abuse controls, cost review and testing; platform scalability alone is not proof of application scalability. Drive useful recurring Workers AI consumption where it improves the outcome, not artificial inference or token spend.

Executor is a useful competitive reference, not a production dependency or a reason to change direction. Its documented [organisation-level sharing](https://executor.sh/docs/apps/share-and-copy) and [public source publishing](https://executor.sh/docs/apps/publish) illustrate why copying an installable app and operating an anonymously accessible public application are different distribution models. Learn from its account connections, agent discovery and personal-software ergonomics; evaluate against current documented and measured behaviour, not permanent competitor limitations. [#412](https://github.com/loftwah/app-composer/issues/412) already addressed agent-discoverable mini-app contracts. Reuse the existing owners: [#1](https://github.com/loftwah/app-composer/issues/1) product alignment, [#360](https://github.com/loftwah/app-composer/issues/360) public explanation, [#425](https://github.com/loftwah/app-composer/issues/425) independent creator proof, [#600](https://github.com/loftwah/app-composer/issues/600) reusable blocks, [#477](https://github.com/loftwah/app-composer/issues/477) creative sharing, [#601](https://github.com/loftwah/app-composer/issues/601) comparative evaluation and [#936](https://github.com/loftwah/app-composer/issues/936) useful native inference. This is a clarification of the existing product contract, not a new roadmap, blanket public-access policy, release gate or claim of completed feature parity.

### Outcome Intelligence: quality by design

**For any legitimate creative, technical or practical outcome, the creator should be able to describe what they want without first learning how to produce it or even knowing which specialist skills, tools and standards are required.** App Composer and the creator's chosen agents should work out *what good looks like for that outcome*, discover a credible route to it, make the work, evaluate the real result and improve it. This is a platform-wide creation principle, not a music-only workflow, a prompt library, or a new standalone scoring service.

The same principle applies to a song or complete album, a playable game or collectible world, a film, illustration or book, an app or website, a campaign, a scientific analysis, a document and other useful creations. Each domain has different standards and must have an appropriate method of judgement; a generic numerical score is not a substitute for expertise, actual use or the creator's taste.

**Shared outcome-to-excellence contract, progressively delivered through existing product owners:**

1. **Describe the desired result, not the implementation.** Capture the creator's goal, intended audience and usage, references, brand/taste, constraints, rights, safety and budget. Infer ordinary choices and ask only for genuine ambiguities, important trade-offs and necessary permission.
2. **Research the domain and define excellence.** Discover relevant standards, high-quality exemplars, specialist knowledge, available capabilities and current techniques. Cite or preserve provenance for external references. Translate findings into a revisable, project-specific quality brief with explicit *objective/technical checks*, *subjective creator or expert judgement*, and *observed audience/use outcomes* where applicable. Say which criteria can genuinely be measured and which cannot.
3. **Plan and assemble the work.** Let the chosen bring-your-own agent, supported specialist agents and existing Composer/Studio/Cloudflare capabilities plan the minimum viable path, reuse appropriate LEGO blocks and obtain missing capabilities through authorised means. Show real availability, permissions, dependencies, costs and risks; an unavailable tool or unsupported domain must not be fictionalised as an implemented feature.
4. **Create, critique and iterate.** Make inspectable alternatives where useful; independently check the actual work against the quality brief and credible comparators; surface specific defects, weak points and trade-offs; preserve accepted material and preferences while correcting the rest. Use suitable automated tests, domain-specific reviewers, actual users and human taste decisions, rather than a self-awarded "masterpiece" label. Track improvement and diminishing returns.
5. **Verify the outcome and hand over ownership.** Record criterion-level pass/fail/blocked/not-run/inconclusive, the precise artefact and revisions tested, sources, reviewer decisions, time/cost and unresolved uncertainty. Stop when the creator accepts the result, meaningful criteria are met, or budget/authority/value limits require a decision. Provide editable originals, source, rights, packaging, deployment/publication when authorised, and a path to return and improve the *same* project.

**Illustrative requests:** "Make me an exceptional album; research composition and production, then prove what you can and let me judge the artistic choices." "Make a genuinely fun mobile game; study the genre, build it, playtest it and improve the weak mechanics." "Build a usable community app; work out the requirements, deliver it on my accounts and verify real users can complete the intended task." The output is the **creation and evidence of its quality**, not merely a lengthy research report, generated checklist or prompt.

Never claim that artistic greatness is objectively provable, that all subjective criteria can be collapsed into one score, or that a planning document proves an autonomous quality loop is shipped. Keep evidence and criteria honest, including competing priorities and failure states. The product should help someone who knows only their desired outcome; experts retain complete control and inspectability.

**Reuse existing ownership:** [#21](https://github.com/loftwah/app-composer/issues/21) owns outcome/quality brief and portable criteria; [#590](https://github.com/loftwah/app-composer/issues/590) the integrated creation/iteration experience; [#311](https://github.com/loftwah/app-composer/issues/311) chosen-agent handoff and permissions; [#601](https://github.com/loftwah/app-composer/issues/601) reproducible evaluation and evidence; [#425](https://github.com/loftwah/app-composer/issues/425) and domain benchmarks prove real journeys; [#360](https://github.com/loftwah/app-composer/issues/360) owns truthful public explanation. Extend those contracts; do not invent a second task runner, evaluation backend, agent platform or universal studio.

### Delivery target and roadmap

**Build it. Keep it running.** The first flagship is an independent newcomer launching a useful app on their own accounts, managing it and returning for a meaningful functional change while retaining their source, data and control. [#971](https://github.com/loftwah/app-composer/issues/971) owns the first Git-connected Astro release rehearsal. [#425](https://github.com/loftwah/app-composer/issues/425) owns the full native app journey on a separate creator account. The [profile and guestbook release record](https://composer.loftwah.com/release/profile-and-guestbook) preserves the earlier Loftwah example.

The [living roadmap](docs/roadmap.md) sets the ordered outcome gates, acceptance criteria, recommended decisions and pilot/adoption targets. Creators come first, agencies next, with broader games, media, reusable capabilities and bounded operations earned through working projects. Those targets are planning goals; [release evidence #11](https://github.com/loftwah/app-composer/issues/11) and the owning issues establish actual delivery.

### What we are building towards

- **A continuous project lifecycle.** Understand the goal and references, design, build, provision, test the actual experience, deploy, operate and improve the same project. Production evidence should show what works and inform what to change next.
- **Reusable building blocks.** Make components, apps, integrations, agent skills and deployment recipes discoverable and composable in the browser and through structured APIs such as MCP. Record who owns each block, its interfaces, versions, dependencies and permissions. Independently maintained tools keep their own release boundaries.
- **Creative work inside the workflow.** Media Studio and the shared asset ecosystem should help people and agents find, make, edit and reuse artwork, audio, video and other assets within a project. Carry forward selected references, iterations, provenance and rights. Only eligible, rights-cleared work belongs in public libraries. Private projects and source materials stay protected.
- **Production operations and governed agent work.** Cloudflare is the first infrastructure focus. Agents should work within explicit permissions and leave inspectable records of actions and results. Deployment, health, recovery, security and costs are part of operating a product. Team and enterprise support requires scoped access, tenant isolation and auditability.

The goal spans applications and websites, games, media and creative tools, documents and other artefacts, automations and agent workflows, and the infrastructure behind them. Evaluate quality through the work itself, including design, accessibility, reliability and evidence from actual use. Treat this scope as product direction. Describe availability with working examples and current release evidence.

### Where the supported path starts

The supported application path uses EmDash and Cloudflare. It carries forward lessons from WordPress, including approachable content models, editable fields and forms, reusable features, white-label customisation and source ownership. [Creator Hub](https://composer.loftwah.com/creator-hub) demonstrates composition and a follow-up change. [Media Studio](https://composer.loftwah.com/media-studio) shows the creative workflows. [Release evidence](https://composer.loftwah.com/release) records the verified scope.

Get Ready is the independent agent getting-started capability: a reusable library/programmatic API, CLI and optional local MCP that prepare a supported environment and prove HTTPS before an app idea. Init is the structured brief/content/field/form workflow inspired by MetaBox/ACF, with versioned app contracts and portable specifications. Composition joins independently maintained applications through data and actions.

WordPress-to-EmDash migration and carefully selected plugin equivalents are legitimate product directions, evaluated against actual user needs, EmDash capabilities and licences. Do not recreate WordPress-only machinery that Astro/EmDash already replaces. A plugin name or successful import is not feature parity. Current Composer uses EmDash for its managed catalogue; wider application CMS authoring and arbitrary plugin/form generation remain work to deliver.

Cloudflare's US$5/month Workers Paid minimum is an entry price, not a total-project bill or hard cap. Storage, request/CPU usage, domains, external agents/providers and applicable services can cost more. No guaranteed savings, universal migration compatibility, Cloudflare endorsement or acquisition is implied. Potential commercial value and employment opportunity must be earned through useful working software and verified public presentation; no outbound pitch or deal is authorised by product positioning.

## The AI-era one-click creation workshop

Reviewed 16 November 2026. See the [federated project architecture](ARCHITECTURE.md#federated-project-architecture) for project context, service ownership and integration boundaries.

Owner product mental model: one-click open-source installers made existing software accessible without server expertise; Portainer makes deployed services operable. **App Composer extends that idea to things that do not exist yet.** A person chooses what they want to make, supplies intent and examples of their taste, and works with their chosen agents to create, test, run, own, remix and evolve the result. This is the creator-facing promise, not a claim that every type of creation or unattended deployment is already implemented.

**The catalogue is made of possibilities and reusable LEGO blocks, not only installed apps.** Valid outcomes include applications, websites, games, music, film, artwork, characters, design elements, media assets, documents, diagrams, artefacts, workflows and automations. A block may be an independently deployed service, callable capability, UI component, content model, theme, agent skill/recipe, connector, approved source-media reference, finished asset, identity kit or reproducible project blueprint. Represent each kind truthfully: an image is not an executable action; a prompt is not a deployed application; a preview is not a production release. Use existing capability contracts and original owner systems instead of creating a second universal registry, media library or orchestration service.

**Creator-first flow:** choose an outcome or remixable example → progressively express intent, style, references, accepted/rejected examples or an optional guided form/conversation → inspect an appropriate proposal, dependencies and real preview → reuse verified blocks and commission original agent work where needed → make, review and verify the actual result using the creator's supported agent/accounts → retain editable originals where available, versioned artefacts, source, rights, history, ownership, operations and a path to improve the same creation. Provide a meaningful first step before exposing Cloudflare, providers, credentials or advanced project controls. Experts can inspect underlying contracts and skip guidance; beginners should not need to understand servers.

**Taste is project-specific, revisable and owner-controlled.** Keep explicit choices, inferred suggestions, reference provenance, rejections, licence and privacy boundaries distinct. Approved preferences and brand identity carry across later revisions and supported agent handoffs without leaking between projects or turning private source files into public exports.

**Everything we have or build is a candidate source of reusable LEGO.** Reuse is earned by a real second use and an exercised versioned contract, not by indiscriminately publishing generated files. Existing apps and Studio remain independently owned with their own repositories, D1/R2, rights, grants and release histories. Composer is the coherent front door and control plane, not the mandatory runtime for every creation. Name installed/connected/planned/unsupported status accurately, and show actual provider capability, authorisation, possible cost and proof before claiming creation or operation succeeded.

**Delivery ownership:** [#590](https://github.com/loftwah/app-composer/issues/590) owns the integrated creator journey, [#600](https://github.com/loftwah/app-composer/issues/600) the cross-project LEGO catalogue and portable blueprints, [#476](https://github.com/loftwah/app-composer/issues/476) typed executable composition, [#21](https://github.com/loftwah/app-composer/issues/21) structured briefs, [#446](https://github.com/loftwah/app-composer/issues/446) creative preference continuity, and the owning Media Studio and app repos their respective production implementations. Actual delivery and remaining gaps are tracked in those issues and release receipts.

## Capabilities and Constraints
First pair: moderated Photo Guestbook and Linkarooie. Source independence, current visibility, configuration preservation, exact versions and safe code rollback are requirements. Public browsing requires no account. Public visitors have no deployment authority. No GitHub Actions, new paid commitment or real sensitive assistant data. Carry / forward uses fictional fixtures until its security gate is demonstrated. Optional extension is third-party, never represented as a Cloudflare feature.

## Brand Commitments
Public discovery leads with the Maestro brand, the working apps and Media Studio. Linkarooie opens the published profile and Share opens the artwork collection. Fictional exercises belong in Demos. Other portfolio projects belong in the project directory and in credited examples. Maestro is the public product name. The platform began as App Composer, then used Composer. Loftwah attribution is secondary. Original graphics and distinct mini-app identities. Agent chooses routine design decisions under MP's explicit delegation.

## Evidence on Hand
Initial repository contained README and MIT licence only. GitHub issues 1–36 are implementation requirements, not evidence of shipped features. Live proof must record source and Worker identity. Review dates accompany claims.

## Product Principles
Agent executes and verifies; MP supplies human capabilities. Configuration is data, not authority. Explorer never executes. Source updates cannot override customisations or revive deleted data. Unsupported paths remain explicit.

## Reference-led creation and operation

Reviewed 2026/11/12 AEDT (Australia/Melbourne, UTC+11) / 2026/11/12 UTC.

App Composer supports an ongoing collaboration: describe a useful application,
inspect the proposed behaviour and appearance, build it, operate it and return to
improve the same owned application. Help a newcomer obtain and connect a
supported agent as part of Get Ready; an existing development setup is not assumed.

Each project keeps its own curated references alongside its intent and
implementation guidance. Record what a reference contributes, its source and
applicable usage terms, and whether it is selected, exploratory or rejected.
Retrieve a relevant subset for the task. Keep private collections in their
established private locations and public guidance appropriate to its audience.
Asset Hunter is retired; its reference-curation idea continues per project.
Existing approved identities and app-specific creative direction remain
authoritative.

For substantial new work, a stronger suitable model turns intent, references and
behaviour requirements into an actionable GitHub issue with acceptance outcomes.
Use a visualisation, prototype or preview to make consequential product choices
inspectable before committing to the implementation direction. The human supplies
meaningful judgement; routine technical decisions and already authorised work
continue without repeated approval.

An economical capable model normally implements the bounded issue. A stronger
review pass examines the actual changes, checks relevant behaviour and resolves
concrete defects against the intended result. Choose models and handoffs by
demonstrated capability, task risk and available capacity; escalate when
implementation uncertainty warrants it. Small routine fixes keep the existing
proportionate review and delivery path without an extra model cycle. Retain useful
decisions and truthful evidence in the existing issue and release records.

Use the person's existing supported agent and account through browser, app, API,
CLI or MCP integrations. State which account and entitlement performs the work.
A chat subscription is not evidence of API entitlement; an unavailable
integration remains explicit. Show incremental cost before requesting the
corresponding commitment, and never silently substitute hosted inference or
require token resale.

Keep ordinary user actions discoverable in the browser, native EmDash
administration and familiar applications or channels such as Discord, Slack or
RSS where appropriate. Technical detail remains available when useful. Roles,
teams, app resources and enterprise connections extend the existing scoped
contracts. The optional third-party Chrome extension brings the same experience
into Cloudflare Dashboard. Independent mini-apps retain their source, data,
identity and release ownership.

Keep App Composer MIT and open source, with useful ownership and continued
operation independent of a Composer licence callback. Product value and
Cloudflare/Workers adoption are demonstrated by people creating, managing and
improving working applications.
[#425](https://github.com/loftwah/app-composer/issues/425) owns the flagship proof
and [#11](https://github.com/loftwah/app-composer/issues/11) its release evidence;
existing implementation issues retain their scopes.

## Accessibility & Inclusion
Meaningful HTML, keyboard operation, visible focus, reduced motion, mobile and desktop layouts.

## Positioning sources — reviewed 14 October 2026

MP clarified the EmDash/WordPress/agent studio positioning during active implementation. Official sources checked: https://blog.cloudflare.com/emdash-wordpress/ , https://docs.emdashcms.com/migration/from-wordpress/ , https://docs.emdashcms.com/migration/porting-plugins/ , https://developers.cloudflare.com/workers/platform/pricing/ . Current design reference: Cloudflare Kumo's accessible semantic component approach and agent-readable registry at https://github.com/cloudflare/kumo and https://kumo-ui.com/registry/ . These are references; Composer retains its original identity and native Astro behaviour, without claiming those packages are installed.

## Follow-along learning — reviewed 14 October 2026

`/learn` is the newcomer route from agent inspection and Get Ready to an owned Hello change, composition, content authoring, quality and maintenance. Use existing maintained setup instructions, handoffs, readiness reports and Init; no second setup engine. Each lesson supplies a task, expected result, recovery help and optional understanding check. Self-reported observations save on the device and never certify setup, grant execution authority or enter readiness evidence. Keep the guide readable without JavaScript and each stage reachable directly. Browsing a public composition and exporting a model remain distinct from authorised writes and a deployed customer app.

Reviewed 14 October 2026: the learning journey must explain what each choice gives people, when it helps and its responsibilities inline. Direct agent-built Workers/Astro applications, optional EmDash content authoring, standalone mini-apps and composed apps are valid distinct choices; mini-app contracts are optional. Useful project guidance and scoped, exercised skills accompany any path. Before valuable data is accepted, teach proportional recovery: acceptable loss/downtime, code/configuration, database, media, account/key access, retention and tested isolated restoration. Backup, redundancy and code rollback remain separate claims. The tutorial recommends and explains these choices without pretending to provision or verify them for a customer.

## Service choices and administration — 14 October 2026

MP clarified that App Composer connects the ACF/MetaBox content-model lesson, Koji-inspired configurable mini-apps, EmDash administration, Cloudflare app-owned resources, Get Ready and Init. The main page and public /guide explain that responsibility model, practical usage, WordPress/Cloudflare/AWS differences, commerce, email and operational ownership. Shopify and Stripe should both be future selectable connections; Printful supplies future fulfilment. These are documentation and roadmap requirements, not authority to provision merchants, charge, fulfil orders or build commerce adapters now. Retained WooCommerce is a legitimate option. Each order has one checkout owner.

The first administration slice connects the existing Guestbook/Linkarooie through EmDash's native extension APIs, preserving their own D1/R2 and reviewed source pins. Invited admin access does not grant public customer login. Screenshots must capture verified working interfaces, carry source/date provenance and expose no credentials or private records. Broader customer authoring/admin and catalogue media models retain their actual remaining gates.

## Loftwah reference creator —16 October 2026

MP directs Loftwah to become the first complete creator stack built with reusable Composer capabilities. Linkarooie is the personal entry point, Guestbook the moderated participation surface, and independent music/games/projects the useful content. Composer remains a generic platform. The canonical direction, explicit publication exclusions, guest/owner boundary and console/CLI intent are recorded in [the reference creator brief](docs/creator-stacks/loftwah.md); existing #24/#25/#112/#116 own delivery and #11 owns release proof.

## Device targets — 24 October 2026

Composer discovery stays usable across devices. Independent apps may target
desktop only, mobile only or both. Creator intent is separate from demonstrated
phone/tablet/desktop support for viewing, editing, playing and file operations.
Unknown support stays unknown. See [device declarations](docs/device-support.md).
