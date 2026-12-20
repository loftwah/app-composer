# What changes when someone adds “by Loftwah”?

20 December 2026 · [Previous baseline](maestro-discovery-baseline-20261203.md) · [Public search results](discovery-20261220.json) · [Try the evidence](https://composer.loftwah.com/benchmarks/source-check) · [#1776](https://github.com/loftwah/app-composer/issues/1776)

A search for Maestro gave us a film and dictionary definitions. Adding two words brought back the repository, documentation, release record, tour and team guide. We put **Maestro by Loftwah** and the Cloudflare ownership promise in the [homepage title](https://github.com/loftwah/app-composer/commit/ed014b4c). Both the HTML title and the Open Graph title returned that wording after release. The visible brand and the installed package names stay the same.

## Search outside the site

One English web search per query before changing the title. The table uses the first five returned links in the recorded order. Positions describe that sample only. The search provider can select, group or reorder results. Location was uncontrolled.

| Input | First owned result | What else was prominent |
| --- | --- | --- |
| Maestro | None in five | [Netflix](https://www.netflix.com/title/81171868) |
| Maestro by Loftwah | 1, [repository](https://github.com/loftwah/app-composer) | All five were relevant |
| App Composer | 4, an older Woodhouse project page | [Joget](https://kb.joget.org/jw/web/userview/jdocs/docs/DX9/app-composer) |
| deploy owned Cloudflare app | None in five | [Appflare](https://appflare.dev/) |
| build an app with my own AI coding agent Cloudflare Workers GitHub keep source | None in five | [VibeSDK](https://github.com/cloudflare/vibesdk) alongside general news |

The unqualified name also collides with [mobile testing](https://maestro.dev/) and [orchestration](https://www.uipath.com/product/maestro). These observations support a more descriptive title under [Google's title guidance](https://developers.google.com/search/docs/appearance/title-link). No trademark conclusion. No Search Console data, click-through, measured recall, independent customer uptake or post-change ranking claim.

## Search inside the site

After the hostname change the public guide identified Maestro and GET, text QUERY and JSON QUERY worked. The homepage supplied HTML discovery. Markdown homepage discovery wasn't observed. On 3 December the fixed four-query sample found same-host citations for one query. On 20 December before the search correction it found three. After adding the deployment and ownership terms it found four. The host and index both changed. Only the final comparison isolates that keyword fix.

All seven Maestro sitemap pages returned HTML with a single main heading and matching canonical URL. The deliberately empty Academy export triggered three social metadata warnings. Keep that upstream shell intact until it has a real lesson to describe. [Release boundary](https://github.com/loftwah/app-composer/pull/2319)

## Can an agent finish the job?

The [earlier 72-session study](https://composer.loftwah.com/articles/cloudflare-search-for-agents) measured retrieval and answers separately. On eight supported discovery tasks per harness, Codex answered five with observed citations and OpenCode seven. Median discovery times were 20.3 and 21.4 seconds respectively. Even with the right excerpt, the [graded follow-up](../../benchmarks/agent-search/grader-lab.md) found answers that reversed the initial preview setting. Keep that check in the handoff.

This time the [website query](https://maestro.loftwah.com/.well-known/search?q=publish+astro+website) led to [the actual publishing instructions](https://composer.loftwah.com/init/website#workers-builds). A fresh fictional community garden project produced 23 files. Offline install failed on a missing local package. Keeping the frozen lock and permitting registry access recovered in 910 ms. Five pages built in 681 ms. The generated post contained the original seed-swap instructions. No new cloud account, deployment, customer data or model API call was needed for the build. This was a guided product trial. Only the previous sessions test independent agent discovery.

## Repeat after changing a public name, domain or setup path

Use a fresh destination and the locked tools. Start at the domain before handing an agent a deep link. Record a missed result separately from an incorrect citation. Rerun web queries after recrawl, and compare the top five before changing the title again. Reserve the [paired agent protocol](../../benchmarks/agent-search/README.md) for material changes because it spends provider capacity.

```sh
node scripts/seo-pilot.mjs --maestro --json
node benchmarks/agent-search/probe.mjs output/maestro-discovery --origin=https://maestro.loftwah.com
node scripts/init-astro-website.mjs --spec docs/evaluations/discovery-garden.json --destination "$PWD/output/garden-example" --worker-name seed-swap-trial
cd output/garden-example
pnpm install --frozen-lockfile
pnpm build
grep -l 'spare basil seeds' dist/posts/first-post/index.html
```
