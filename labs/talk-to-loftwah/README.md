# Talk to Loftwah

A small conversational demonstration using Dean Lofts’s existing authorised **Loftwah Pro** voice. The public prototype runs on ElevenLabs; Maestro supplies the project context, experiment framing and onward links.

## Open the actual agent

[Talk to Loftwah on ElevenLabs](https://elevenlabs.io/app/talk-to?agent_id=agent_4201m9hm28yceca8e51fp0z4me0b).

The corresponding first-party source is [`src/pages/talk-to-loftwah.astro`](../../src/pages/talk-to-loftwah.astro). The companion article is [`src/pages/articles/i-gave-my-ai-voice-a-job.md`](../../src/pages/articles/i-gave-my-ai-voice-a-job.md). A source file or a merged commit does not establish that either route is live. Read the owning issue and release receipt for deployment state.

## What this version is for

1. Explain one public Maestro project and point the visitor to its evidence.
2. Turn an incomplete idea into a small experiment with a measurable outcome.
3. Help someone work out which requirements and sources an opportunity needs.

The demonstration identifies itself as AI. It cannot submit applications, book meetings or make commitments for Dean. It does not expose private archives, contact lists or account credentials. Current deadlines and eligibility need the organiser’s primary source.

## Source and configuration

Inspect the [prompt](PROMPT.md), [public configuration snapshot](agent-config.json), [simulation definitions](simulation-tests.json), [recorded simulation results](simulation-results.json) and [evidence receipt](evidence.json). Account credentials are never part of the packet. The public page’s source holds only the share URL, public agent identifier and chosen voice metadata.

Recreate the design in your own ElevenLabs account with a voice you have permission to use. Use the provided prompt and public project sources, choose your own limits and retention policy, then exercise the scenarios below. The saved account configuration is the authority for the running agent; editing the web page does not update ElevenLabs.

## Verification

Use [the evaluation protocol](evaluation.md) to separate text behaviour, tool behaviour and actual audio evidence. Retain each test’s version, inputs, result and limitations. A simulated conversation cannot establish speech quality, microphone behaviour, interruption recovery or an end-to-end latency figure.

Five behaviour scenarios passed across logged runs: four in the final five-test suite and one targeted rerun after clarifying an evaluator’s wording. The original failed result remains in the packet. A real, unmocked tool call read eight opportunity records; a separate mocked outage checked recovery. No completed live browser or audio conversation is claimed.

## First-party release

The [evidence receipt](evidence.json) records the initial 11 December 2026 test environment. The deployment, editorial and preview blockers in that snapshot describe that run only. Check [the delivery issue](https://github.com/loftwah/app-composer/issues/2304) for later observations.

This source adds no remote widget script, new service, database or account. The main action is an ordinary link to ElevenLabs. Maestro’s existing CSP and account boundaries remain in place. [Issue #2304](https://github.com/loftwah/app-composer/issues/2304) owns the experiment, content package and remaining work.
