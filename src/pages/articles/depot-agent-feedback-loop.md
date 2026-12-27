---
layout: "../../layouts/Article.astro"
title: "Before I push the patch"
description: "Why shouldn’t I just use GitHub Actions?"
cover: "/articles/depot-agent-feedback-loop/cover-20261129.jpg"
coverAlt: "Depot wordmark on purple artwork reading AI writes fast. Can CI keep up?"
coverCaption: "Depot videos."
published: "2026-11-29"
chapters:
  - label: Missing click
    href: "#four-deliveries"
  - label: Films
    href: "#part-one"
  - label: Downloads
    href: "#series-resources"
---

Using Depot or something like it should be something I can turn on or off, right? Same with GitHub Actions and local, or yolo mode with nothing. I want all of that seamless and well thought out and integrated.

[When should I use Depot?](/articles/depot-field-guide)

<span id="try-the-fixture"></span>

The local example came back with twelve instead of twenty. The example gives the job eight seconds of queue time. [Archived patch lab source](https://github.com/loftwah/depot-educator-lab/tree/2ad96bb/academy/workbench). Same commit, same test, passed. The [little example](https://github.com/loftwah/depot-educator-lab/blob/main/docs/P0_PROOF.md#non-agent-quickstart)'s there if you want to run it.

<figure id="queue-time-diagram">
  <img src="/diagrams/event-trays/depot-queue-v1.png" width="1056" height="696" loading="lazy" alt="The teaching fixture adds 8 seconds waiting to 12 seconds running for 20 seconds elapsed.">
  <figcaption><a href="/diagrams/event-trays/depot-queue-v1.excalidraw" download>Download the editable queue diagram</a></figcaption>
</figure>

<h2 id="four-deliveries">Who stole Moss’s click?</h2>

<figure>
  <img src="/diagrams/event-trays/linkarooie-trays-v1.png" width="1175" height="696" loading="lazy" alt="Four deliveries numbered in arrival order sit in two labelled trays.">
  <figcaption>Fern receives A, A and B. Moss receives A.</figcaption>
</figure>

<div class="lesson-actions">
  <a class="button" href="https://github.com/loftwah/depot-educator-lab/releases/download/academy-release-20261208/linkarooie-academy-20261208.html#ci">Download the archived exercise</a>
  <a href="https://github.com/loftwah/depot-educator-lab/tree/2ad96bb/academy/linkarooie">Archived Linkarooie exercise source</a>
  <a href="/ldraw?scene=linkarooie-trays-v1">Edit in LDraw</a>
  <a href="/diagrams/event-trays/linkarooie-trays-v1.excalidraw" download>Download the editable diagram</a>
  <a href="/demo/examples/event-trays">Compare both diagrams</a>
</div>

I want to think of some way more realistic use cases and what their actual customers might be dealing with rather than just the hello world. What are the roles of the people who use Depot? What do they care about?

There's [Maestro's build in the Depot run log](https://github.com/loftwah/depot-educator-lab/blob/main/evidence/depot-trial-20261204.json). Eighty-four seconds. Now here's the [little Media Studio check on the Mac](https://github.com/loftwah/depot-educator-lab/blob/main/docs/MEDIA_STUDIO_RELEASE_CHECK.md). Less than a second. Different jobs. I'd keep that one local.

I want to document how it fits in with Maestro and all of the projects inside it, what we could do and how we could do it, and then how we'd optimise it and drive it down. We had a seven-day free trial to try that out.

<details id="article-agent-prompt">
  <summary>Run it with an agent</summary>
  <pre id="depot-agent-instructions" tabindex="0">Replay the local proof in https://github.com/loftwah/depot-educator-lab. Follow docs/P0_PROOF.md in a disposable checkout. Check that Python 3.11 or later and Git are available, then run python3 scripts/proof.py run and verify its receipt. Report the three exit codes and the assertion that failed. Confirm that the example restored the original line. Keep the replay local and do not start a Depot job.</pre>
  <button type="button" class="secondary" data-copy-article="depot-agent-instructions" hidden>Copy instructions</button>
  <span role="status" data-copy-article-status></span>
</details>

<h2 id="part-one">Part One</h2>

<figure>
  <video controls playsinline preload="metadata" width="1920" height="1080" poster="/articles/depot-agent-feedback-loop/film-poster-20261129.jpg" aria-label="Depot, built for the way we build now. A 3-minute 35-second captioned video by Dean Lofts.">
    <source src="/media-studio/watch/depot-built-for-the-way-we-build-now-20261129.mp4" type="video/mp4">
    <track kind="captions" src="/articles/depot-agent-feedback-loop/depot-english.vtt" srclang="en" label="English" default>
  </video>
</figure>

[Part One transcript](/articles/depot-agent-feedback-loop/depot-transcript.txt) · [Captions](/articles/depot-agent-feedback-loop/depot-english.vtt) · [Hello Depot ZIP](/articles/depot-agent-feedback-loop/hello-depot.zip)

<h2 id="part-two">Part Two</h2>

<figure>
  <video controls playsinline preload="none" width="1920" height="1080" poster="/articles/depot-agent-feedback-loop/part-two/thumbnail-primary.jpg" aria-label="Depot Part Two. From customer behaviour to deployed code. A 4-minute 9-second video by Dean Lofts.">
    <source src="/media-studio/watch/depot-part-two-20261129.mp4" type="video/mp4">
    <track kind="captions" src="/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.vtt" srclang="en" label="English" default>
    <a href="/media-studio/watch/depot-part-two-20261129.mp4">Watch the video</a>
  </video>
</figure>

[Part Two transcript](/articles/depot-agent-feedback-loop/part-two/transcript.txt) · [Captions](/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.vtt)

<h2 id="series-resources">Downloads</h2>

[Pre-push script](/articles/depot-agent-feedback-loop/pre-push-script.txt) · [Choosing a check script](/articles/depot-agent-feedback-loop/where-to-run-the-check-script.txt) · [Original notes](https://github.com/loftwah/app-composer/blob/0b89a8f5/src/pages/articles/depot-agent-feedback-loop.md)

By Dean Lofts. AI helped edit this page.
