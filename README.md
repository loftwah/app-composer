# Maestro

Maestro is an open-source platform for creating, shipping and running projects with AI agents. Use the full stack with a WordPress-style editor (EmDash), a backend on Cloudflare Workers, a D1 database and R2 file storage. Or keep your own frontend and connect just the service you need.

For example, [Guestbook](https://github.com/loftwah/app-composer-guestbook) can take postcards, hold them for review and show the approved ones on your site. If you use TanStack or Effect UI, your agent can wire that API into your existing frontend. You can deploy Guestbook from its own repository and moderate it from its own studio, even after you stop using Maestro. [Add it to an existing app](https://maestro.loftwah.com/creator-hub#prompt-add) · [See what you keep](https://maestro.loftwah.com/creator-hub#own)

Try the [browser noticeboard](https://maestro.loftwah.com/jobs/first-app#try) for free. When you deploy to your own Cloudflare account, some apps fit the free tier. Workers Paid starts at US$5 per month per account, with extra charges for usage above the included amounts. [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)

## Origins: from Woodhouse to App Composer

App Composer grew out of [Woodhouse](https://github.com/loftwah/woodhouse-new), the Loftwah Software Factory's earlier engineering, agent-workflow and portfolio project. Woodhouse established much of the thinking behind project-aware agents, evidence-led delivery and operating software as a connected system. App Composer is its **successor**: the active home for creator workflows, project and portfolio intelligence, agent orchestration, delivery, CI/CD and SRE capabilities. Useful Woodhouse ideas move here selectively when they serve a real need; they are not copied into a second parallel platform.

Woodhouse stays accessible as an independent project, public record and part of the origin story. It is not a required App Composer runtime dependency or the authority for new work. Existing apps and repositories retain their own source, data and release boundaries.

**A core product principle is outcome-driven excellence, not just generation.** A creator can describe a desired result without knowing the necessary skills or methods; App Composer's intended workflow helps their chosen agents research domain-specific quality, choose meaningful criteria, create and critique the work, iterate and provide evidence that the result actually serves the goal. This applies across apps, games, music, films, media and other creations, and is an evolving product contract rather than a claim that autonomous creation in every domain is already live. [Read the universal outcome-quality contract](PRODUCT.md#outcome-intelligence-quality-by-design).

The supported application path starts on Cloudflare. Prepare an agent, describe the app, or compose independent apps into a working stack. Each app keeps its own source, records, media and release. EmDash provides the creator interface. Read the [product direction](PRODUCT.md#product-purpose) for the full lifecycle and the [public guide](https://composer.loftwah.com/guide#direction) for how today’s tools fit into it.

[Open Maestro](https://maestro.loftwah.com/) · [Explore the working tools](https://maestro.loftwah.com/discover) · [Your app, your admin](https://composer.loftwah.com/manage) · [Follow the tutorial](https://composer.loftwah.com/learn) · [Why I built it](https://composer.loftwah.com/story) · [Read the build story](https://composer.loftwah.com/building)

Start with [Launch Kit](https://composer.loftwah.com/launch-kit) to make a profile card or app icons, [watch the team application films](https://composer.loftwah.com/platform/demo), or [inspect recorded analytics](https://composer.loftwah.com/activity). Invited members open [My profile / My apps](https://composer.loftwah.com/me).

Try the published fictional examples: [Trail Notes](https://composer.loftwah.com/s/fictional-trail-notes) and [Launch Board](https://composer.loftwah.com/s/fictional-launch-board). They have independent visitor books; Trail Notes also labels an intentional shared view. They were created through the native editor. These demonstrations establish neither new-user admission nor customer adoption.

![App Composer public homepage](docs/images/composer-20261113-desktop.png)

Actual production capture, 13 November 2026, source `ca1604d8ed9340370ee45087619276160138471c`. [Phone view](docs/images/composer-20261113-phone.png) · [Capture provenance](docs/images/capture-20261113.json).

[Can App Composer build App Composer?](https://composer.loftwah.com/benchmarks/suites#self-rebuild) Try the editor’s blueprint test and see what an independent installation still needs.

## Run locally

Use Node 26.14.0 with pnpm 12.25.1. The security-patched compatibility floors are Node 22.23.5+, 24.22.3+ or 26.13.1+ on their respective LTS lines; `.node-version` selects 26.14.0 by default. Install the pinned dependencies, then start the local site:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Local EmDash data is separate from production. A fresh checkout does not contain the owner's records, credentials or Access session. [The operator reference](docs/operator-reference.md) explains native administration, local setup, reference apps, selected accounts and generated projects.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Check generated source and start Astro through Cloudflare CLI (`cf dev`) |
| `pnpm check:types` | Check strict source, emitted distributions and Astro |
| `pnpm lint` | Check changed comments plus semantic and unused-source rules in the maintained content/Creator programs |
| `pnpm format:check` | Check maintained Creator and enquiry files named by the format gate |
| `pnpm check` | Run on-demand source, type and lint checks |
| `pnpm test` | Run the core access, injection, publication and release safety tests |
| `pnpm test:all` | Run the full retained suite on demand |
| `pnpm check:fast -- tests/...` | Run only the named test files |
| `pnpm freshness` | Report installed dependencies against the reviewed supported ranges |
| `pnpm freshness:remote` | Explicitly compare locked versions with the npm registry and refresh the committed Stack status report |
| `pnpm build` | Build with `cf build` and check the Worker and public files in `.cloudflare/output/v1` |
| `pnpm source:write` | Explicitly regenerate checked runtime files |
| `pnpm deploy` | Guarded clean pushed-main production release and live verification with a two-minute routine budget |
| `pnpm ready` | Inspect the explicitly selected workspace and environment |
| `pnpm init:paperwork` | Reproduce the exact reviewed static PDF editor with a portable configuration |
| `pnpm init:site` | Generate an independent content project |
| `pnpm wordpress:lab` | Operate the isolated fictional WordPress publisher fixture |

[Engineering baseline and checker coverage](docs/engineering-baseline.md) · [Source map and generated-asset maintenance](docs/source-maintenance.md). The content-site recipe deliberately retains its separately exercised pnpm 12.9.1 lockfile. The remaining unchecked legacy source and whole-repository command gaps stay explicit in #175.

## Independent apps

| App | What it does | Source | Standalone |
| --- | --- | --- | --- |
| Paperwork | Browser-local PDF form filling, drawing and visual signatures | [Paperwork](https://github.com/loftwah/app-composer-paperwork) | [Open](https://paperwork.loftwah.com/) |
| Here / there | Moderated photographs and visitor postcards | [Guestbook](https://github.com/loftwah/app-composer-guestbook) | [Open](https://guestbook.loftwah.com/) |
| Linkarooie | Curated links and eligible source contributions | [Showcase](https://github.com/loftwah/app-composer-showcase) | [Open](https://showcase.loftwah.com/) |
| Link Check | Inspect a destination and explain its findings | [Link Check](https://github.com/loftwah/app-composer-linkcheck) | [Open](https://share.loftwah.com/) |
| Hello World | Small configurable starter for the Get Ready journey | [Hello](https://github.com/loftwah/app-composer-hello) | [Open](https://ready.loftwah.com/) |
| Carry / forward | Fictional portable assistant state | [State](https://github.com/loftwah/app-composer-state) | [Open](https://ai.loftwah.com/) |

Guestbook and Linkarooie also mount at `/guestbook` and `/showcase` through separately pinned Worker services. Guestbook owns provider/upload APIs and source eligibility; Linkarooie consumes those APIs and owns curation. Updating a standalone app does not silently promote its source into Composer. Carry / forward remains fictional-only until its separate security acceptance.

## Built with App Composer

**[Agent Black Box](https://github.com/robertdevore/agent-black-box)** is an open-source agent-execution replay project by [Robert DeVore](https://github.com/robertdevore), who [shared the project and credited App Composer](https://x.com/deviorobert/status/2117347151525134372). Its three independent Cloudflare Worker apps reuse App Composer's manifest and composition validators and promotion guard to import run evidence, inspect a replay, and share an explicitly approved read-only report.

This is a locally runnable third-party implementation with its own adapter, **not** a hosted deployment or an app registered in Composer's native catalogue. [Robert's README](https://github.com/robertdevore/agent-black-box#readme) explains the exact reuse, reproducible checks and current limits.

## Find the right guide

- [Maestro and Fungi ecosystem](https://composer.loftwah.com/ecosystem)
- [Documentation index](docs/README.md): current guides, source maps and detailed commands.
- [Agent role packs](docs/role-packs.md): six versioned job contracts, a shared fictional bundle and a local brief validator.
- [Product](PRODUCT.md), [architecture](ARCHITECTURE.md), [design](DESIGN.md) and [interface standard](UNSLOP.md).
- [Invited creators: My profile, People and card publication](docs/invited-members.md), with [the shared access contract](docs/invited-member-access.md).
- [Published demo workflow](docs/creator-stacks/demo-stacks.md), [workspace access](docs/workspace-access.md), [private outcomes](docs/private-outcomes.md), [scoped collection](docs/scoped-collection.md), [Guestbook contributions from Linkarooie](docs/guestbook-contributions.md), [private enquiries](docs/private-enquiries.md), [maintenance and approved exports](docs/workspace-maintenance.md) and [WordPress observation ledger](labs/wordpress/weekender/OBSERVATIONS.md).
- [Current delivery status](docs/STATUS.md) and [canonical release evidence](https://github.com/loftwah/app-composer/issues/11). Dated history is linked separately.

Owner administration retains this installation's Cloudflare Access and native EmDash permission boundaries. Specs and exports are data, never credentials or execution authority. Code rollback, configuration rollback and content/media recovery have different coverage. New accounts, permissions, invitations, purchases and public arbitrary builds are separate gates.

Maestro by Loftwah runs on App Composer, the [reusable platform](docs/project-map.md#choose-the-work). Loftwah is its first reference creator; personal material belongs only on the appropriate owner surfaces. Artwork provenance and font licences travel with the assets. Real UI captures demonstrate software; generated artwork never substitutes for a screenshot. The [hostname cutover runbook](docs/maestro-hostname-cutover.md) records which address serves each workflow.

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md) · [MIT licence](LICENSE)

Launch Kit turns local artwork into icons, PWA assets and social graphics. [Open the tool](https://composer.loftwah.com/launch-kit), [review a package](https://composer.loftwah.com/init/launch-kit), or [read the supported application paths](docs/launch-kit.md). Its fictional static reference is a working local listening timer, separate from native CMS deployment.
