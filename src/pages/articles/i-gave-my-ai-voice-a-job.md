---
layout: "../../layouts/Article.astro"
title: "I gave my AI voice a job"
description: "Ask for a voice app. Now tell it your microphone is broken. Does the original idea survive?"
cover: "/brand/campaign/maestro-make-an-app-20261203.png"
coverAlt: "Maestro. Make an app you own. Large black type on signature orange."
coverCaption: "Maestro’s existing campaign artwork. The voice demonstration opens separately on ElevenLabs."
published: "2026-12-27"
chapters:
  - label: Try it
    href: "#bring-a-question"
  - label: The job
    href: "#a-voice-with-a-specific-job"
  - label: Results
    href: "#what-we-actually-ran"
  - label: The test
    href: "#what-would-count-as-a-good-result"
  - label: Build yours
    href: "#make-the-next-version-useful"
---

## Bring a question

A simulated caller had one weekend, no budget and a request for a one-page brief. The agent proposed a text box. The caller wanted to speak.

After a correction, the agent came back with a push-to-talk button. Then the caller asked for a way to use the app without a microphone.

That’s the interesting bit of the [recorded exchange](https://github.com/loftwah/app-composer/blob/main/labs/talk-to-loftwah/simulation-results.json). It kept the button and added a text field underneath. A small detail, but the difference between changing your mind and asking for a fallback matters when someone is about to build the thing.

Try it with [Talk to Loftwah](/talk-to-loftwah). The voice is synthetic. Dean is not on the other end of the call. The conversation runs on ElevenLabs. You can also choose text mode there. Read the provider’s terms before starting and keep personal information out of the example.

## A voice with a specific job

Give it one constraint you care about. Ask for a brief, change a detail and ask for the brief again. Put the two versions next to each other. What disappeared?

For the weekend project, the caller should be able to speak an idea, read the resulting brief and copy it. Turn off microphone access and try again. Someone who can type the same idea should still get a usable brief. The agent proposed a two-minute target. Nobody measured that time in the simulation.

You can also ask about a public project such as the [DOOM experiment](/doom-edge) or check an opportunity against the [public directory](/opportunities/data.json). The agent can read the feed, but it has no live web search. Check dates and eligibility with the organiser before you rely on an answer.

## What we actually ran

On 11 December 2026 the final suite of text simulations passed four of five scenarios. Its remaining failure treated a truthful reference to an earlier narrated film as a claim about a tested live call. We kept that failed result, clarified the evaluation wording and reran that scenario. The targeted run passed. The [complete results](https://github.com/loftwah/app-composer/blob/main/labs/talk-to-loftwah/simulation-results.json) include the original failure.

One simulation retrieved eight records from Maestro’s live opportunity feed. We also simulated a 503 error. The agent said the lookup had failed instead of inventing fresh listings. An earlier review also caught an overstatement about who could read transcripts. The prompt was corrected to describe possible retention and review.

The hosted page opens while signed out and offers text mode. We stopped at the provider’s terms-consent step. There is no completed live browser conversation or microphone-to-speaker test in these results. The [evidence receipt](https://github.com/loftwah/app-composer/blob/main/labs/talk-to-loftwah/evidence.json) keeps the settings, simulation results and open audio work separate.

## What would count as a good result?

Ask somebody unfamiliar with the project to use the brief. Can they tell you what to build first, which constraint to keep and how to check the result?

Audio needs a separate trial. Measure the time from the end of the caller’s turn to the first audible response. Try a correction while the agent is still speaking. Check whether it stops, listens and carries the change into the next brief. The text results tell us none of that.

## Make the next version useful

The [source packet](https://github.com/loftwah/app-composer/tree/main/labs/talk-to-loftwah) includes the prompt, configuration and tests. This browser prototype can help draft text. It cannot submit an application, book a meeting or make a commitment for Dean.

Start with [a question](/talk-to-loftwah#try). When you get an answer, ask for one more way to use the app. Check that the first way still works.
