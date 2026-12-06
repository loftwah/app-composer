---
layout: "../../layouts/Article.astro"
title: "A tiny film you can rebuild"
description: "We made a 15-second App Composer film from real product captures, compared two cuts, and found why identical picture frames can still produce different audio."
cover: "/benchmarks/animate-01/cover.jpg"
coverAlt: "Frame from Dispatch showing the real Get Ready handoff with Cursor selected and a three-step progress rail."
coverCaption: "Dispatch puts the existing coding agent and the handoff action at the centre of its first shot."
published: "2026-12-01"
chapters:
  - label: Dispatch
    href: "#start-with-something-the-viewer-can-verify"
  - label: Remotion
    href: "#the-same-brief-in-a-second-engine"
  - label: Paperwork
    href: "#the-same-method-on-a-real-pdf"
  - label: Rebuild the cut
    href: "#rebuild-or-revise-the-cut"
---

## Start with something the viewer can verify

Open [Get Ready](/ready?agent=cursor#agent-start), choose your coding agent, then follow the setup guide for your own environment. The film uses the maintained [public Hello reference](https://ready.loftwah.com/) and its [served build record](https://ready.loftwah.com/build.json). It shows how to check a released build against its Git source. It shows Cursor being selected in the handoff. The automated setup reference was verified with Codex on the supported Mac path.

<figure>
  <video controls playsinline preload="none" width="1920" height="1080" poster="/benchmarks/animate-01/dispatch.jpg" aria-label="Dispatch cut of A live address">
    <source src="/benchmarks/animate-01/dispatch.mp4" type="video/mp4">
    <track kind="captions" src="/benchmarks/animate-01/captions.vtt" srclang="en" label="English">
  </video>
  <figcaption><strong>Dispatch.</strong> Three beats in 15 seconds. Bring your coding agent, open the public Hello example, and compare the released and served build records.</figcaption>
</figure>

We checked Hello’s full deployed SHA against the [Git commit for that release](https://github.com/loftwah/app-composer-hello/commit/b09cb883b15bea812e50cb82d8a31e3eae321b7e) and display its first 12 characters in the film. Two later commits on main changed the delivery tooling and contributor guidance. The footage represents the same deployed product.

## Same brief, different shots

We held the product captures, length, text and soundtrack fixed. Dispatch puts each action on a paper-like record with the next step visible. Signal uses a dark field, a continuous orange line and the radio artwork from the public Hello page. The [landscape Signal cut](/benchmarks/animate-01/signal.mp4) and its [portrait reframe](/benchmarks/animate-01/portrait.mp4) show how the same evidence reads in a different layout.

One independent reviewer compared three frames per cut with neutral labels. They chose Dispatch for the technical article because the chosen agent and Copy action were easier to read at 540 pixels wide. They also found that a single hash left the final claim unproven. We revised the ending to reveal the public HTTPS address, Git release and served build in sequence. This was a visual review from stills. Motion and audio were outside its scope.

## What actually repeated

Two local exports of the [pinned Animate isometric demo](https://github.com/cth9191/animate/tree/7e5eb56feb2dd573f890e1b7b34748af43d58263/plugins/animate/skills/animate/styles/isometric/demo) each produced 144 frames at 1080 × 1920. All decoded picture hashes matched. The pre-encode audio differed in 77 of 288,000 sample frames, each by one 16-bit step. Re-encoding the same WAV twice gave identical AAC. Encoding the two different WAVs reproduced the difference between the actual exports. Audibility was outside the test.

We froze one locally synthesized PCM score for the original cuts. All three finished files decoded to the same audio hash and measured −16.1 LUFS. A title-only revision changed all 150 frames of the opening beat and zero of the remaining 300 source frames. Each full 15-second picture render and encode took roughly 4.6 seconds on this Mac with two browser workers. Screen capture, score generation, authoring and final audio muxing are outside that timing. The experiment made zero paid service or inference calls.

## The same brief in a second engine

We rendered the same 15-second brief, source screenshots, wording, font and soundtrack in the existing Remotion 4.0.506 toolchain. Its full-width receipt puts both hashes next to one another. Dispatch remains the lead because its first shot makes the agent selection and Copy action larger.

<figure>
  <video controls playsinline preload="none" width="1920" height="1080" poster="/benchmarks/animate-01/remotion.jpg" aria-label="Remotion cut of A live address">
    <source src="/benchmarks/animate-01/remotion.mp4" type="video/mp4">
    <track kind="captions" src="/benchmarks/animate-01/captions.vtt" srclang="en" label="English">
  </video>
  <figcaption><strong>Remotion comparison.</strong> The same source captures and timing in an editable React timeline.</figcaption>
</figure>

The two independent Remotion CLI runs took **20.42 and 17.82 seconds**, including their bundle and encode. All 450 decoded picture frames matched. The authored Animate exports took about 4.6 seconds. These runs compare the two builds on this Mac. Their layouts and bundling paths differ, so the timings do not establish a universal engine ranking.

The first Remotion picture export contained a silent AAC stream. An automatic mux kept that stream, producing a 15-second clip that silently passed a stream-presence check. We encoded the approved score by itself and explicitly mapped it into both picture files. Their decoded audio now matches exactly at −16.1 LUFS. For repeatable audio across renderers, retain the mastered track and select it explicitly during muxing.

## The same method on a real PDF

For the next brief, we opened [Paperwork’s public sample](https://paperwork.loftwah.com/), wrote “Count me in.” on the actual form, and downloaded the PDF. An independent PDF reader found that sentence in the chosen red ink. The browser recorded no document upload or other write request during the flow.

<figure class="portrait-film">
  <video controls playsinline preload="none" width="1080" height="1920" poster="/benchmarks/animate-01/count-me-in.jpg" aria-label="Count me in, a 15-second Paperwork demonstration">
    <source src="/benchmarks/animate-01/count-me-in.mp4" type="video/mp4">
    <track kind="captions" src="/benchmarks/animate-01/count-me-in.vtt" srclang="en" label="English">
  </video>
  <figcaption><strong>Count me in.</strong> Open the sample, choose Text and write on the page, then save a PDF copy. The final shot crops the exported page to show the finished note.</figcaption>
</figure>

Animate exported the 450 portrait frames in 6.65 and 6.58 seconds on the same Mac. Both exports had identical decoded pictures. A new original score was synthesized and mastered locally. The film used no paid calls. [Get the editable source](https://github.com/loftwah/app-composer/tree/main/benchmarks/animate-01/paperwork) or [download the measurements](/benchmarks/animate-01/paperwork.json).

## Rebuild or revise the cut

Use the [editable scene, capture and score sources](https://github.com/loftwah/app-composer/tree/main/benchmarks/animate-01) and the [machine-readable results](/benchmarks/animate-01/results.json). The same-timing portrait render uses its own composition. The title edit and the fixed audio can be checked independently.

The result qualifies a local renderer for deterministic pictures and source-led drafts. Further trials, broader portability and human creative review remain open. The current Mac FFmpeg lacks the text rendering filters used by Animate’s review utility, so the contact strips were extracted directly from the MP4s.
