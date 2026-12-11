---
layout: "../../layouts/Article.astro"
title: "I gave my AI voice a job"
description: "Talk to an AI version of Loftwah, ask it about Maestro and leave with a small experiment to try. Here is what the first prototype can do, and what still needs proving."
cover: "/brand/campaign/maestro-make-an-app-20261203.png"
coverAlt: "Maestro. Make an app you own. Large black type on signature orange."
coverCaption: "Maestro’s existing campaign artwork. The voice demonstration opens separately on ElevenLabs."
published: "2026-12-11"
publishedLabel: "Prepared 2026/12/11 AEDT (UTC+11) / 2026/12/11 UTC"
chapters:
  - label: Try it
    href: "#bring-a-question"
  - label: The job
    href: "#a-voice-with-a-specific-job"
  - label: The test
    href: "#what-would-count-as-a-good-result"
  - label: Build yours
    href: "#make-the-next-version-useful"
---

## Bring a question

Open [Talk to Loftwah](/talk-to-loftwah) and ask: “I have an idea. What would we need to prove?” The prototype uses Dean Lofts’s authorised **Loftwah Pro** voice. It has a selected briefing about public Maestro projects and a narrow job: help someone understand the work, shape an experiment and decide what to check next.

The voice is synthetic. Dean is not on the other end of the call. The conversation runs on ElevenLabs, whose terms apply when you open the demo. The Maestro page waits for you to follow that link; it does not start a microphone session in the background.

This article and the agent instructions were prepared with AI assistance. The configuration can be inspected in the [source packet](https://github.com/loftwah/app-composer/tree/main/labs/talk-to-loftwah).

## A voice with a specific job

A familiar voice gives someone a reason to press play. A useful answer gives them a reason to stay. We chose three tasks that connect the agent to work people can inspect.

Ask it to show you something Maestro has made. It can point you towards the [DOOM experiment](/doom-edge) or the [authorship research](/share/authorship-research), then explain what the linked demonstration establishes. Those projects have their own evidence. They do not establish that this new conversational agent works well.

Bring it an idea for your own voice agent. It should ask about the user and the task, then propose a small demonstration with an observable result. “The agent sounds convincing” leaves too much open. “The caller leaves with the correct source and one next action” gives us something to examine.

Ask what a voice-agent opportunity would require. It can help organise a brief, a working demonstration, source code, a recorded walkthrough and the rules still to check. It can read the [Australian opportunities directory’s public feed](/opportunities/data.json), including the source-check dates. A listing can lag the organiser. Current eligibility and deadlines need the organiser’s own source; this prototype has no live web search.

## What we actually ran

Five behaviour scenarios passed across the recorded text-simulation runs. The final suite passed four of five. Its remaining failure treated a truthful reference to an earlier narrated film as a claim about a tested live call. We kept that failed result, clarified the evaluation wording and reran that scenario; the targeted run passed. The [complete results](https://github.com/loftwah/app-composer/blob/main/labs/talk-to-loftwah/simulation-results.json) preserve that sequence rather than reporting a clean five-out-of-five suite.

An unmocked tool call inside a simulation returned eight records from Maestro’s actual opportunity feed. A separate, deliberately mocked 503 response tested the outage path. The agent said the lookup had failed instead of inventing fresh listings. An earlier review also caught an overstatement about who could read transcripts; the prompt was corrected to describe possible retention and review.

The hosted page opens while signed out and offers text mode. We stopped at the provider’s terms-consent step. There is no completed live browser conversation or microphone-to-speaker test in these results. The [evidence receipt](https://github.com/loftwah/app-composer/blob/main/labs/talk-to-loftwah/evidence.json) keeps the settings, simulation results and open audio work separate.

## What would count as a good result?

The first test is comprehension. Give the agent an incomplete idea and see whether its follow-up question changes the quality of the brief. Keep the original request and the final brief so another person can judge the difference.

The next test is accuracy. Ask about an unfamiliar project, a deadline it cannot verify, or a feature that has only been proposed. It should make the gap clear. A fluent answer with an invented detail is a failed result.

Voice needs its own trial. Use the same questions across the existing authorised Loftwah voices. Listen for pronunciation, natural pauses, interruption recovery and whether the personality helps the conversation. Compare the audio without revealing which voice produced each take, and retain “neither” as an answer. Do not call an automated text test a listening test.

Measure the complete interaction when testing latency: the end of the caller’s turn to the first audible response. Keep the browser, connection and model with that measurement. A provider’s model figure does not describe the whole call.

Finally, test the handoff. Can someone copy the brief, open the source and continue with their own coding agent? The useful outcome is a next step they understand. Counting a page view or a started call cannot establish that.

## Make the next version useful

The current prototype discusses projects and drafts text. It cannot submit applications, book meetings or make commitments for Dean. It is a hosted browser demonstration, not a telephone integration. A Twilio entry would need its own working telephone path and checks against that competition’s current rules.

The next implementation should keep the same small loop: a question, the relevant evidence, a brief and a visible next action. Checking organiser pages directly would make opportunity answers fresher. Saving a brief would require a clear destination and an explicit action. Each addition needs to show what succeeded and what the caller can do after a failure.

For a video, record one complete attempt. Show the question, the answer, an interruption and the brief you actually received. Leave a mistake in if it explains the next change. Use the voice as part of the demonstration and keep the output on screen long enough to read.

Start with [one of the three questions](/talk-to-loftwah#try). If the agent leaves you with a vague answer, that is useful feedback for the next version.
