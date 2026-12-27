# What crosses the boundary?

20 December 2026 · [Original review #1444](https://github.com/loftwah/app-composer/issues/1444) · [24 public responses](entry-checks-20261220.json) · [Working example](https://composer.loftwah.com/share/noticeboard-release)

Give the person making a second edit one place to change it. Give another app the smallest usable result, along with enough information to notice a failure. For a noticeboard, that can be a single HTML file. For a moderated photograph, it has to be a reference that can stop working after revocation.

## How to read this review

The [public Woodhouse record](https://woodhouse.loftwah.com/agents/facts.json) still dated its information to 12 November when checked on 20 December. Its nine active and three paused or retired records agree with the [saved inventory](woodhouse-inventory-20261116.json). The [current projects](../../src/lib/project-family.mjs), [portfolio mapping](../../src/lib/portfolio-projects.ts), [app catalogue](../../src/lib/apps.ts) and [mounted versions](../../composition.lock.json) add work that list misses. All 24 selected public entry requests returned HTTP 200 after redirects. An entry check establishes reachability only. The evidence below names what each owner controls, the exception worth preserving and the next unverified step. This covers the published portfolio and app catalogue. Private checkouts and personal material stay outside the review.

| Owner and evidence | Reuse or keep local | Remaining limit |
| --- | --- | --- |
| [Bubbles](https://woodhouse.loftwah.com/projects/bubbles/) | Let the game replay the submitted moves. Treat the score as its decision. | No fresh tournament replay here. |
| [Fighter](https://woodhouse.loftwah.com/projects/fighter/) | Keep seeded battles and presentation in the game. Share results across surfaces. | No new parity check across devices. |
| [Shoalshot](https://woodhouse.loftwah.com/projects/shoalshot/) | Keep progress local and portable. | Test a restore on another device before promising portability there. |
| [Protocol 11](https://woodhouse.loftwah.com/projects/protocol-11/) | Own game rules and play modes. Report scoped progress only. | No live room join tested. |
| [MAX](https://woodhouse.loftwah.com/projects/max/) | Keep simulator results distinct from physical device reads. | Hardware unverified. |
| [LoftwahFM](https://woodhouse.loftwah.com/projects/loftwahfm/) | Reuse the player and catalogue. Each game controls when audio starts. | Device playback and offline behaviour unverified. |
| [Foilbury](https://woodhouse.loftwah.com/projects/foilbury/) | One collection behind the site and bot. | No cross-client write tested. |
| [Liferaft](https://woodhouse.loftwah.com/projects/liferaft/) | Keep archive access local and read-only. | No personal archive used. |
| [Maestro](../../ARCHITECTURE.md) | Own discovery, release evidence and the selected integration. Leave app permissions with the provider. | The [noticeboard trial](../../benchmarks/operations/responsibility/README.md) checked one local workflow. |
| [Woodhouse](https://woodhouse.loftwah.com/agents/facts.json) | Retain the historical record. Maestro owns current discovery. | Twelve rows cannot establish the present fleet. |
| [Prints Desktop](https://github.com/loftwah/prints-desktop/blob/main/docs/agent-workspace.md) | Compare local originals and exchange scoped workspace revisions. | No native replay or feedback migration here. |
| [Media Studio](https://github.com/loftwah/composer-media-studio) | Own media jobs and export the selected file. Leave publication to the destination. | No provider run or approval implied. |
| [Share](../../src/pages/share) | Own the public presentation. Offer the reusable file beside its source. | Public visibility is a separate choice. |
| [Spin](../../src/pages/api/spin.ts) | Keep the draw experience in Spin. A local file can move between wheel and slots. | A file does not coordinate two concurrent hosts. |
| [Tinnitus Lab](../../src/lib/tinnitus-lab.mjs) | Keep export examples fictional. | Project listing checked only. |
| [Maestro Academy](https://github.com/loftwah/depot-educator-lab/issues/118) | Separate course publication from a public experiment. | No student outcomes inferred. |

[Pirates](https://woodhouse.loftwah.com/projects/pirates/) remains paused in the dated record. Social Club and Asset Hunter are retired there. Retain the original entries without inferring a new release from a surviving URL or a proposed project name. Their product owners would need to establish any lifecycle change.

## Independent apps

These are public source snapshots. Only Guestbook and Linkarooie have mounted commit pins in the reviewed lock. A repository head alone cannot establish a serving version.

| Owner and source | Interface and exception | Next check |
| --- | --- | --- |
| [Guestbook](https://github.com/loftwah/app-composer-guestbook/blob/5021a1a6/app.manifest.json) | Contract 1, app 1.5.0. Keep moderation and media in the provider. | Check denial after withdrawal before caching any asset. |
| [Linkarooie](https://github.com/loftwah/app-composer-showcase/blob/29f3b01f/app.manifest.json) | Contract 1, app 1.10.0. Placement is local. The provider still controls visibility. | Repeat withdrawal across a restored profile. |
| [Hello World](https://github.com/loftwah/app-composer-hello/blob/d2d3e0ee/app.manifest.json) | Contract 1. A first deployment needs configuration and a verifiable result. | A live example cannot prove a new account works. |
| [LDraw](https://github.com/loftwah/app-composer-ldraw/blob/2d7d5ce4/public/app.manifest.json) | Contract 1, app 1.3.0. Keep the editable drawing. An empty capability list grants no remote actions. | Check another editor before claiming interchange. |
| [Launch Kit](https://github.com/loftwah/app-composer-launch-kit/blob/05f6b342/README.md) | A local image becomes a package. The [archive library](../../lib/launch-kit/archive.mjs) used in this trial lives in Composer. | No root app manifest found. Package reuse does not imply a shared runtime. |
| [Link Check](https://github.com/loftwah/app-composer-linkcheck/blob/227e7393/README.md) | A public URL becomes a dated report from raw HTML. | No root app manifest found. Actual social previews remain provider decisions. |
| [Paperwork](https://github.com/loftwah/app-composer-paperwork/blob/03c197b0/app.manifest.json) | Contract 1. Keep document bytes in the browser. | Export fidelity needs a PDF-specific check. |
| [Carry / forward](https://github.com/loftwah/app-composer-state/blob/36b88da9/app.manifest.json) | Contract 1. Only synthetic profiles are in scope. | [#31](https://github.com/loftwah/app-composer/issues/31) still governs any expansion. |

## Follow a release

The [editor](../../src/components/NoticeboardStarter.astro) takes a title, note, items and theme. A `board-v1` fragment can carry them into another editor. The [exporter](../../src/lib/noticeboard.mjs) escapes text into static HTML. The [packager](../../src/lib/noticeboard-deployment.mjs) wraps that same file with a preparation script, instructions and a placeholder Worker configuration. These file layouts have no separate version field. Use [the measured source](https://github.com/loftwah/app-composer/commit/12e1df7f) when replaying them.

Try the [two downloads](https://composer.loftwah.com/share/noticeboard-release). Compare the HTML with index.html in the ZIP. Open it offline and change a checkbox. Only the original list travels. Checked state stays in the current page. The ZIP runs nothing on download. Its preparation command writes a local site directory. A public release separately requires authority over the target account. The [twelve trials](../../benchmarks/operations/responsibility/README.md) used unstyled HTML for byte comparison. They cost zero external fees. A stale file reached final review twice with plain copy and never with the kit or an inventory. All three methods still needed a retry.

## Where the work belongs

Keep export and packaging together in [#600](https://github.com/loftwah/app-composer/issues/600). Check served identity in [#476](https://github.com/loftwah/app-composer/issues/476) and preserve that evidence in the [agent handoff](https://github.com/loftwah/app-composer/issues/426). A status code missed every wrong release in this trial. [#1](https://github.com/loftwah/app-composer/issues/1) owns what a newcomer sees and [#617](https://github.com/loftwah/app-composer/issues/617) owns shared interaction behaviour. Keep creative jobs in [Studio #457](https://github.com/loftwah/app-composer/issues/457), release examples in [Share #477](https://github.com/loftwah/app-composer/issues/477) and usage interpretation in [#613](https://github.com/loftwah/app-composer/issues/613). A download alone cannot tell us someone used the file.
