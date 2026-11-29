---
layout: "../../layouts/Article.astro"
title: "Depot and the feedback loop for coding agents"
description: "Two films and a practical guide to using Depot CI before a pull request, then taking a change from customer evidence to a measured rollout."
cover: "/articles/depot-agent-feedback-loop/cover-20261129.jpg"
coverAlt: "Depot wordmark on purple artwork reading AI writes fast. Can CI keep up?"
coverCaption: "Cover artwork from the accompanying film."
published: "2026-11-29"
---

*By Dean Lofts*

[Part one · Run CI before the commit](#part-one) · [Part two · From customer behaviour to deployed code](#part-two) · [Films and downloads](#series-resources) · [Interview lab](#interview-lab)

<h2 id="interview-lab">The developer education proposal</h2>

**Dean Lofts — Melbourne, Australia. Australia is not listed among the advertised hiring regions; eligibility and working overlap need confirmation.** [Depot careers](https://depot.dev/careers)

These were my first two videos in this style. My background is primarily hands-on engineering, alongside music production and social media. I bring engineering judgement and production instincts to the work, and I'm developing my technical-video craft. I want to make Depot the easiest place for developers and agents to get evidence they can trust before they ship.

I built the [independent interview lab](https://github.com/loftwah/depot-educator-lab) to show how I'd approach that work. [Start here](https://github.com/loftwah/depot-educator-lab/blob/main/docs/START_HERE.md) for the proposal, see where [my existing work fits](https://github.com/loftwah/depot-educator-lab/blob/main/docs/EXISTING_WORK_FIT.md), or read the [success horizons](https://github.com/loftwah/depot-educator-lab/blob/main/docs/SUCCESS_HORIZONS.md) for the milestones and decisions I'd agree with Depot. The lab's new uncut human recording and independent human replay are pending. Remote Depot execution remains unverified.

[Watch the films](#part-one) · [Run the local proof](https://github.com/loftwah/depot-educator-lab/blob/main/docs/P0_PROOF.md). If we're discussing the proposal, I'd start with one real customer problem and what a developer should be able to do after the lesson.

<h2 id="part-one">Part one · Built for the way we build now</h2>

An agent finishes a patch while the previous change is still waiting for CI. Another one fixes a bug. A third is reviewing code. You now have three changes in flight, and the answer you need is a fairly ordinary one. **Which of them actually works?**

In the film I use 30 seconds to write a feature and 20 minutes to check it as an illustration. The useful question is what happens when producing a candidate change gets cheaper than evaluating it. Depot started by making container builds faster. Its most interesting move since then is giving the person or agent holding a working tree direct access to the next useful test result.

<figure>
  <video controls playsinline preload="metadata" width="1920" height="1080" poster="/articles/depot-agent-feedback-loop/film-poster-20261129.jpg" aria-label="Depot, built for the way we build now. A 3-minute 35-second captioned film by Dean Lofts.">
    <source src="/media-studio/watch/depot-built-for-the-way-we-build-now-20261129.mp4" type="video/mp4">
  </video>
  <figcaption>Depot — Built for the way we build now. 3 min 35 sec. <a href="/articles/depot-agent-feedback-loop/depot-transcript.txt">Read the transcript</a> · <a href="/articles/depot-agent-feedback-loop/depot-english.vtt">English captions (VTT)</a> · <a href="/media-studio/watch/depot-built-for-the-way-we-build-now-20261129.mp4" download>Download the video</a>.</figcaption>
</figure>

## Run the check while the change is still in front of you

In a familiar GitHub Actions workflow, a push triggers CI. The result comes back after the patch has left the working tree, sometimes after the person or agent has started something else. Depot CI gives you another entry point. Once a repo and compatible workflow are configured, `depot ci run` can submit the check from the current working directory. Depot’s CLI describes the mechanism precisely. It uploads a patch to Depot Cache and applies it after checkout in the selected jobs. A local run errors if a reusable workflow in another repository checks out this code. Depot recommends pushing the change and testing that commit in that case. [Depot CI quickstart](https://depot.dev/docs/ci/quickstart) · [Working-tree and checkout behaviour](https://depot.dev/docs/cli/reference/depot-ci#depot-ci-run)

<pre tabindex="0" aria-label="Depot CI command"><code>depot ci run \
  --workflow .depot/workflows/ci.yml \
  --job test</code></pre>

That changes what a coding agent can do with a failure. Give it one job, let it read the failing assertion, and ask it to make the smallest repair. Run the same job again and carry the run ID and relevant log lines into the review. A reviewer can inspect the change and the check together. The project’s usual required checks and release approval still apply. [Depot’s coding agent loop guide](https://depot.dev/docs/ci/how-to-guides/coding-agents)

<figure>
  <a href="/articles/depot-agent-feedback-loop/depot-ci-runs.webp"><img src="/articles/depot-agent-feedback-loop/depot-ci-runs.webp" width="3600" height="2100" alt="Depot CI shows the depot/api repository on main with ci.yml selected, a list of recent runs and a workflow duration chart." loading="lazy" decoding="async"></a>
  <figcaption>Depot’s November Runs view keeps recent results next to the timing history for the selected workflow. Open the screenshot for the full-size view. <a href="https://depot.dev/changelog/2026-11-05-depot-ci-dashboard">Depot’s announcement of the Runs view</a>.</figcaption>
</figure>

There’s a small example you can try here. Unzip [Hello Depot](/articles/depot-agent-feedback-loop/hello-depot.zip), enter its directory and run `npm test`. Apply `git apply failing-health.patch` and run the test again. The expected state is `ok` and the patch returns `warming`. Reverse it with `git apply -R failing-health.patch` and rerun. I checked the pass, failure and recovery locally. The archive includes the Node test, Dockerfile and two CI workflows. Running the Depot version requires a configured demo repository and account.

<figure>
  <img src="/articles/depot-agent-feedback-loop/hello-depot-local-replay.webp" width="1440" height="630" alt="Side-by-side excerpts from the local Hello Depot test. The patched working tree returns warming and fails. With the patch reversed, the same test passes." loading="lazy" decoding="async">
  <figcaption>Actual output from the local fixture, excerpted for comparison.</figcaption>
</figure>

## Pick the layer where the wait happens

**Container build.** If you’re waiting on image builds, Depot sends the build context to remote BuildKit, preserves the project’s layer cache between builds and supports native x86 and Arm builds. You can keep the Dockerfile and start by changing the build command. Measure cold and warm runs separately. [Container Builds docs](https://depot.dev/docs/container-builds/overview)

**GitHub Actions runner.** If the workflow itself is fine and jobs spend too long starting or executing, try changing one job’s runner label after connecting Depot. GitHub continues to schedule the workflow, and Depot supplies the runner. [Depot’s runner and CI comparison](https://depot.dev/resources/guides/depot-ci-vs-github-actions-runners)

**CI orchestration.** If the workflow needs to run from an unpushed working tree, Depot CI gives you the workflow engine, Linux sandbox and run controls. It accepts GitHub Actions YAML with documented differences. Start by migrating one simple job and leave required checks in place while you compare the results. [Depot CI and compatibility](https://depot.dev/docs/ci/overview)

<figure>
  <a href="/articles/depot-agent-feedback-loop/depot-ci-job-logs.webp"><img src="/articles/depot-agent-feedback-loop/depot-ci-job-logs.webp" width="2145" height="1172" alt="Depot CI job log viewer with a step expanded to show its output and timing." loading="lazy" decoding="async"></a>
  <figcaption>In Depot’s log viewer, opening a step shows its output alongside the time it took. The CLI can fetch the same job log for an agent. <a href="https://depot.dev/docs/ci/observability/depot-ci-logs">Depot CI logs documentation</a>.</figcaption>
</figure>

The infrastructure underneath matters for short jobs and parallel sessions. Depot says CI and Sandboxes run on Depot Metal, which uses microVMs on bare-metal AWS EC2 with a separate storage tier backed by local NVMe SSDs and S3. Managed Agents connects supported providers to that sandbox infrastructure. The Sandbox SDK gives custom tools direct access to isolated Linux environments. Depot Code, Registry and Cache can cover more of the path, from Git to images to reusable build outputs, as each becomes useful. [Depot Metal architecture](https://depot.dev/blog/announcing-depot-metal) · [Managed Agents](https://depot.dev/docs/managed-agents/overview) · [Sandbox SDK](https://depot.dev/docs/api/sandbox-sdk-reference) · [Product directory](https://depot.dev/products)

## What the PostHog number tells us

Depot’s PostHog case study reports a Docker build falling from **193 minutes to 3 minutes 26 seconds**, which Depot describes as **55× faster**. That’s a named customer result. Depot also publishes a side-by-side PostHog benchmark with Docker build caching enabled and results for individual commits. It gives you a chance to see how the gap varies between runs. [PostHog case study](https://depot.dev/customers/posthog) · [Live benchmark and method](https://depot.dev/benchmark/posthog)

<figure>
  <img src="/articles/depot-agent-feedback-loop/posthog-build-comparison.jpg" width="1200" height="675" alt="Depot’s reported PostHog Docker build result went from 193 minutes to 3 minutes and 26 seconds, labelled 55 times faster." loading="lazy" decoding="async">
  <figcaption>A comparison from the film, using the figures Depot pairs with 55× in the case study’s results section.</figcaption>
</figure>

I’d measure time until the first useful result for one representative workflow. Record queue time, image or dependency setup, and execution time for the same commit and hardware class. Keep cold and warm results separate, then track review time, deployment failures and rework after the change. A quicker check matters when it helps people decide earlier with the same confidence. [Depot observability docs](https://depot.dev/docs/observability) · [DORA’s delivery metrics](https://dora.dev/guides/dora-metrics/)

The evidence on AI productivity is a reason to measure locally. DORA’s 2025 research describes AI as amplifying the strengths and weaknesses of an organisation’s delivery system. METR’s early-2025 experiment found experienced open-source developers took 19% longer with the tools tested on their own repositories. Its 2026 follow-up explains why selection effects made the later experiment a weak estimate of the current speedup. Those studies answer different questions. Neither gives a conversion rate from more generated code to more reliable releases. [DORA’s 2025 report](https://dora.dev/research/2025/dora-report/) · [METR’s original study](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/) · [METR’s follow-up](https://metr.org/blog/2026-02-24-uplift-update/)

## What I’d want this to look like in App Composer

In our [Cloudflare app rehearsal](/articles/cloudflare-app-rehearsal), the useful question was whether somebody could start with the example, make a change, and take the result far enough to check it from the outside. App Composer’s job is to help someone get from an idea to software they can inspect and run in accounts they control. Independent apps keep their own source, data, permissions and release decisions. [App Composer’s product direction](https://github.com/loftwah/app-composer/blob/main/PRODUCT.md) · [Verified App Composer releases](/release)

Imagine someone adapting the [Creator Hub example](/demo/examples/creator-hub). Their agent changes a validation rule. A check runs against that exact patch in an environment with the project’s dependencies. Composer shows what ran, the result, and the links to the diff and logs. The person can see what changed, replay the check, and decide when to ship. Depot CI is one possible execution backend for that workflow. This is a design I’d like to test, and the article’s runnable example uses a local fixture.

The seam I care about is the evidence that survives the session. Keep the source revision or working-tree patch, the workflow and job, the result, and the link to the logs. Treat an isolated sandbox, its role, its repository access and its MCP tools as separate choices. Depot documents read-only API settings and scoped provider connections for Managed Agents. A workflow that needs to read a failed assertion can use a much narrower grant than the one that promotes a release. [Managed Agents permissions](https://depot.dev/docs/managed-agents/overview) · [Shared MCP configuration](https://depot.dev/blog/mcp-in-managed-agents)

Start with one repo and one check people already wait for. See how quickly someone can make a change, get an answer they trust, and explain that answer to the next person. If the evidence is clear, the agent that wrote the patch can keep working and the person who owns the release can make the call.

<h2 id="part-two">Part two · From customer behaviour to deployed code</h2>

In the second film I follow a change from a customer’s first tap to a measured rollout. Imagine someone opens [App Composer Share](/share) on a phone, taps something they want to try, gets asked to sign in, and never gets back to it. That’s the scenario for the film. The Share footage is real. The drop-off and proposed fix are illustrative.

<figure>
  <video controls playsinline preload="none" width="1920" height="1080" poster="/articles/depot-agent-feedback-loop/part-two/thumbnail-primary.jpg" aria-label="Depot Part Two. From customer behaviour to deployed code. A 4-minute 9-second film by Dean Lofts.">
    <source src="/media-studio/watch/depot-part-two-20261129.mp4" type="video/mp4">
    <track kind="captions" src="/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.vtt" srclang="en" label="English" default>
    <a href="/media-studio/watch/depot-part-two-20261129.mp4">Open the film</a>
  </video>
  <figcaption>Depot Part Two · 4 min 9 sec. <a href="/articles/depot-agent-feedback-loop/part-two/transcript.txt">Read the transcript</a> · <a href="/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.vtt" download>Download English captions</a>.</figcaption>
</figure>

### Give the agent a problem it can reproduce

I’d start with three events for the mobile cohort: open Share, start sign-in, and complete the original action. The funnel tells me where the sequence breaks. An eligible, masked [session replay](https://posthog.com/docs/session-replay/how-to-watch-recordings) can help reconstruct the steps, and [error tracking](https://posthog.com/docs/error-tracking/managing-issues) can show whether a matching exception occurred. A drop in a funnel is a place to investigate. It takes a reproducible test to pin down the cause. [PostHog’s funnel guide](https://posthog.com/docs/product-analytics/funnels)

<figure>
  <a href="/articles/depot-agent-feedback-loop/part-two/share-and-posthog.webp"><img src="/articles/depot-agent-feedback-loop/part-two/share-and-posthog.webp" width="1200" height="760" loading="lazy" decoding="async" alt="The live App Composer Share gallery on a phone next to an official PostHog funnel configuration. The funnel is a separate example."></a>
  <figcaption>Left, the public App Composer Share gallery on a phone. Right, a PostHog documentation example using its own funnel events. Neither image measures the sign-in scenario.</figcaption>
</figure>

In [T3 Code](https://github.com/pingdotgg/t3code), I’d give one agent the reproduction, one the smallest repair, and one a regression test. The test should start signed out, complete sign-in, then verify that the original action resumes once. A supported [PostHog MCP](https://posthog.com/docs/model-context-protocol) client such as Claude Code or Codex can read relevant evidence with the appropriate project access. Start with the least access that can answer the question. The regression agent needs a reproducible path and a test user. It does not need production recordings or a deploy credential.

<figure>
  <a href="/articles/depot-agent-feedback-loop/part-two/t3-code.webp"><img src="/articles/depot-agent-feedback-loop/part-two/t3-code.webp" width="1200" height="820" loading="lazy" decoding="async" alt="T3 Code’s official desktop application beside its companion phone interface."></a>
  <figcaption>T3 Code’s official product image. The three work assignments in the film illustrate how I would use the tool. <a href="https://github.com/pingdotgg/t3code">T3 Code source and product reference</a>.</figcaption>
</figure>

### Run the same job on the change in front of you

Depot is the hinge in this workflow. When an agent has a patch, run the smallest job that can disprove the fix. For the included Hello Depot fixture that job is `test`. From a configured checkout:

<pre tabindex="0" aria-label="Run and follow the selected Depot CI job"><code>depot ci run --workflow .depot/workflows/ci.yml --job test --follow</code></pre>

Depot sends the patch to Depot Cache and applies it after checkout in the selected jobs. Use the result and the failed assertion to decide whether the agent should revise the patch. After it does, run the same job again and carry the run ID, workflow, job, and relevant log into the pull request. A [custom job image](https://depot.dev/docs/ci/how-to-guides/custom-images) can keep slow-to-install tools ready, and compatible caches can remove repeated setup reads. The preceding [Hello Depot download](/articles/depot-agent-feedback-loop/hello-depot.zip) gives you a local pass–fail–pass sequence to reproduce. The film pairs that local replay with separate, official Depot screens. [Working-tree and log streaming documentation](https://depot.dev/docs/cli/reference/depot-ci#depot-ci-run)

<figure>
  <a href="/articles/depot-agent-feedback-loop/part-two/depot-working-tree.webp"><img src="/articles/depot-agent-feedback-loop/part-two/depot-working-tree.webp" width="1280" height="720" loading="lazy" decoding="async" alt="Working-tree changes become a patch in Depot Cache. The selected remote CI job checks out the repository and then applies the patch."></a>
  <figcaption>The working-tree path from the second film. A pre-push result informs the review. The final merge still follows the repository’s normal required checks.</figcaption>
</figure>

The same pattern works when the agent is remote. [Managed Agents](https://depot.dev/docs/managed-agents/overview) connects supported providers to Depot Sandboxes. The [Sandbox SDK](https://depot.dev/docs/api/sandbox-sdk-reference) provides a route for custom clients. Give each agent an isolated workspace and explicit repository and tool access. Keep the release credential with the release process.

### Review, deploy and measure the same customer journey

For an approved App Composer change, I’d keep three pieces of evidence together: the reviewed revision, the Cloudflare deployment identity, and the result of a signed-out check on the live URL. The film shows [published Cloudflare rehearsal notes](/articles/cloudflare-app-rehearsal) and [App Composer release evidence](/release) as examples of how to record it. [Cloudflare’s Wrangler deployment commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/#deployments)

Put the revised behaviour behind a [PostHog feature flag](https://posthog.com/docs/feature-flags/creating-feature-flags) and start with a limited cohort. Compare completion and error rates for the same signed-out mobile journey. Keep a baseline, track which sessions saw the flag, and decide in advance when to widen exposure or switch it off. A flag only controls code that evaluates it. Where the old behaviour remains available, turning the flag off gives the team a way to return to it between deploys.

A useful handoff takes five lines:

- **Evidence.** Link to the funnel, the reproduction and the expected behaviour.
- **Change.** Link to the diff or exact working-tree revision.
- **Validation.** Record the Depot workflow, job, run ID and result.
- **Release.** Record the reviewed commit, Cloudflare deployment and live check.
- **Outcome.** Record flag exposure, completion and error rates, then decide whether to expand.

This is where App Composer could help. I’d want a project to show that handoff alongside the change, with links into the systems that own the evidence. The person reviewing could follow a failed check back to the patch, or trace a rollout decision to the deployed revision and the funnel. The first experiment I’d run is one mobile journey, one regression test, and one release that someone else can verify.

### Read the PostHog result in context

Depot reports **55× faster Docker builds** for PostHog. Part Two’s narration follows the timing example in the case study’s introduction. The results section gives a different pair, **193 minutes and 3 minutes 26 seconds**, which Part One’s graphic uses. The Part Two graphic shows the reported 55× figure alone. The case study measures PostHog’s Docker builds, a different question from how quickly an agent can validate a particular change. [Depot’s published case study](https://depot.dev/customers/posthog)

<h2 id="series-resources">Films and downloads</h2>

- **Part one** · [Captioned film](/media-studio/watch/depot-built-for-the-way-we-build-now-20261129.mp4) · [Transcript](/articles/depot-agent-feedback-loop/depot-transcript.txt) · [Hello Depot fixture](/articles/depot-agent-feedback-loop/hello-depot.zip)
- **Part two** · [Clean master](/media-studio/watch/depot-part-two-20261129.mp4) · [Burned-in captions](/media-studio/watch/depot-part-two-captioned-20261129.mp4) · [45-second vertical cut](/media-studio/watch/depot-part-two-vertical-20261129.mp4) · [SRT](/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.srt) · [VTT](/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.vtt)
- **Thumbnail set** · [Primary](/articles/depot-agent-feedback-loop/part-two/thumbnail-primary.jpg) · [Before the commit](/articles/depot-agent-feedback-loop/part-two/thumbnail-alt-ci.jpg) · [Can your agent prove it works?](/articles/depot-agent-feedback-loop/part-two/thumbnail-alt-agents.jpg) · [Close the loop](/articles/depot-agent-feedback-loop/part-two/thumbnail-alt-loop.jpg)

<h2 id="portfolio-fit">What my existing work can teach</h2>

Hands-on engineering gives me problems I can reproduce and explain, from a check failing on an uncommitted change to a reviewer needing to know which revision passed. Music production informs my pacing and sound. Social-media work informs how I frame a short and give viewers a useful next step. These films were my first two in this style, and I want to develop the video craft against a clear editorial bar.

- [App Composer](https://github.com/loftwah/app-composer) uses Astro, React and Cloudflare Workers. Its feedback and Decisions work gives me a lesson about retaining the original note, rejecting a stale revision and making the reviewed work inspectable. Composer keeps its guarded Cloudflare release.
- [Media Studio](https://github.com/loftwah/composer-media-studio) uses Vite, React and Workers to organise production and export media. Its source, plan and export receipts give me a lesson about linking a deliverable to its reviewed inputs. It has its own Cloudflare release.
- [Prints Desktop](https://github.com/loftwah/prints-desktop) is a Rust and Rune workspace for reviewing and exporting artwork. It gives me a lesson about scoped agent access and what a native package check can establish. It keeps its own desktop release and platform checks.
- [Foilbury](https://github.com/loftwah/card-collector-bot) uses Astro, React and Workers for its collectible-card app and scoped agent commands. It gives me a lesson about access and retries. It keeps its own Cloudflare release and access boundaries.

These projects stay with their current owners in their own `loftwah` repositories. The [portfolio-fit map](https://github.com/loftwah/depot-educator-lab/blob/main/docs/EXISTING_WORK_FIT.md) links the relevant code, receipts and owning issues.

### First project lesson after P0

After the uncut P0 proof and its independent replay, I'd use one Composer feedback behaviour. Show the original note surviving a retry, then show a stale update being refused. The direct local command is `node --test tests/owner-feedback.test.mjs`. At [the checked source revision](https://github.com/loftwah/app-composer/blob/b5392b6a414d5c31077b7c16d80312e52119e46b/tests/owner-feedback.test.mjs), all five tests passed on macOS with the pinned Node 26.13.1 and the existing dependencies, including Zod 4.6.7. Use the repository’s pnpm 12.19.0 lockfile for setup. The synthetic fixture uses Node's TypeScript support, in-memory SQLite and the checked-in migration. It ran with an empty environment. Keep the complete P0 master in the editor and use ordinary timecoded notes. Composer’s current film-feedback path accepts one film and positions up to 35 seconds.

[Lab issue #2](https://github.com/loftwah/depot-educator-lab/issues/2) owns the lesson and replay. Any product changes go through the existing [feedback](https://github.com/loftwah/app-composer/issues/1432) and [Decisions](https://github.com/loftwah/app-composer/issues/1463) issues. Qualify a clean Linux replay and retain one real failure and repair before proposing one scoped Depot CI job with approved access and budget. Depot CI supports personal GitHub repositories such as these with approved repository access. Depot's GitHub Actions runner product requires organisation-owned repositories. Keep the repositories where they are and keep deployment secrets in their current release systems. Remote execution remains unverified until there is an authorised run and a receipt. [Depot product comparison](https://depot.dev/resources/guides/depot-ci-vs-github-actions-runners)

### What I'd agree with Depot first

- Which public personal project, if any, would serve the first customer problem? Who approves the example, access and public claims?
- Which code, media and tools count as pre-existing IP, and what reuse would we agree to? Which new deliverables would Depot own and maintain?
- Who funds demo compute, equipment and production tools? How would we handle overlapping work and time on outside projects?
- Which company-produced work could I later show in my portfolio, and who would review it before publication? [Working agreement](https://github.com/loftwah/depot-educator-lab/blob/main/docs/WORKING_AGREEMENT.md)

[Explore Depot](https://depot.dev/) · [Explore App Composer](/learn) · [Follow @loftwah on X](https://x.com/loftwah)
