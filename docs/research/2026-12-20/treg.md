# Why did a proxy change reinstall the gems?

Research brief for [Maestro #2295](https://github.com/loftwah/app-composer/issues/2295) and [source discovery #999](https://github.com/loftwah/app-composer/issues/999), 20 December 2026. [Treg #1001](https://github.com/loftwah/app-composer/issues/1001) decision **defer**. Use direct GitHub search for this question. Keep the optional connector disabled.

## The question worth filming

On 14 February 2020, [Quepid issue 80](https://github.com/o19s/quepid/issues/80) described a developer adjusting a Docker build to work behind proxies. Each change made them wait through Bundler again. The report identifies step 13, where the build copied the whole project into the image. The developer suggested narrowing the copied files.

Test whether changing one line in a Compose file makes Bundler run again despite an unchanged Gemfile and lockfile. Take a warm build, change that line and identify the first uncached step. Repeat with only the dependency manifests copied before installation, then change the lockfile as a control. Keep the build context and builder fixed. Report the layer trace alongside elapsed time. A faster download can disguise a missed layer.

The [Docker cache guide](https://docs.docker.com/build/cache/optimize/#order-your-layers) explains the ordering technique. The developer report motivates the test. It does not establish that every project can install from two files alone. No build or film is claimed here. This question can also inform the [earlier cache lesson](https://github.com/loftwah/depot-educator-lab/issues/8).

## What the comparison ruled out

The source task was to find a public report across repositories by words in the issue body and a creation window. An exploratory GitHub search for `bundle install`, `every time`, `Dockerfile` and `cache` before 2023 located the report. After reading it, I narrowed the replay to February 2020 and included `proxies` to make the result easy to check. That replay returned one matching issue. This is a known-source check, so it cannot measure general search recall.

The [Treg catalogue](https://treg.to/catalog/search?q=github) returned 19 entries for `github`. The issue-list tool, `crawl4ai.github.repo.issues`, requires the repository name before a search can begin. The documented inputs allow labels, state, sorting, page, limit and pull-request inclusion. They provide no body query or creation window. The listing describes issue numbers, titles, authors, labels, states, comment counts and a body prefix. A prefix may omit the key detail at the end of the report.

For a separate control, supply the correct repository to GitHub and request its 30 newest issues and pull requests in all states. The oldest result was from 30 November 2026. The target was absent. This was a direct GitHub listing. No equivalent Treg response was sampled. The broker cannot express the discovery request with this endpoint even if an account is available. No speed, completeness or cost comparison between providers is justified.

## Access and evidence

- The [API](https://treg.to/docs) exposes the catalogue publicly. The selected operation is POST `/call/crawl4ai.github.repo.issues` to Crawl4AI's `/tools/github-issues`. The path has no explicit version. [The recorded input fields](treg.json) pin the observed interface. The catalogue listed 0.99 credit per success, estimated at US$0.00099 on 16 December. This is a listed price only.
- A provider call needs an authorised workspace token and tool access. This trial used no credential, no proxy calls, no retries through the broker and no inference. No provider usage, account entitlement or settled price was tested. No new connector, billing or grant was added.
- The [hosted terms](https://treg.to/terms) leave upstream data restrictions in force. Rate limits, pagination ceilings, upstream retention, deletion and attribution rules still need verification before adopting an endpoint. Keep only public references, the original paraphrase and the [bounded measurement](treg.json). No third-party issue body is stored in the fixture.
- Reopen qualification if a permitted tool supports discovery across repositories with text and date filters, or if a new task needs a specific repository's recent list. Verify scoped access and rights before testing that tool. A broader registry proxy would add access without fixing this query.

From this folder, run `node treg-check.mjs` with Node 26.14.0 to check the saved receipt. Add `--public` for exactly three public GETs, one each for the catalogue, GitHub search and GitHub list. The [script](treg-check.mjs) rejects incomplete search, unexpected source identity and a changed filter set. The newest page will move over time.
