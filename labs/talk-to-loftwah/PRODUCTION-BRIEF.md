# Talk to Loftwah — experiment and publication brief

Prepared on 2026/12/11 Australia/Melbourne (AEDT, UTC+11) / 2026/12/11 UTC.
Owner: [Maestro issue #2304](https://github.com/loftwah/app-composer/issues/2304).
Show owner: [#2296](https://github.com/loftwah/app-composer/issues/2296).

## The story

**I built an AI version of myself. Then I gave it a job.**

The job is to turn a messy software idea into a small experiment someone could build. The voice and personality make it entertaining; the brief, source links and honest limitations make it useful.

The first experience is **Loftwah's Drop Hotline**. A developer pitches an app idea, Loftwah challenges one weak assumption, the developer changes a constraint, and the agent returns a copyable brief with a user need, minimum interaction, proof to collect and next action.

The current delivery is a hosted ElevenLabs prototype using the existing Loftwah Pro voice. A working Twilio telephone path remains a separate extension under #1318. The first-party Maestro page/article remain unpublished until the existing editorial and deployment gates pass.

## Demonstration script

Use this as a reproducible test scenario, not a fabricated transcript. Record the actual responses and keep the surprises.

1. **Start:** “I've got one weekend. I want an app that turns terrible startup pitches into something a solo developer could actually build.”
2. **Constraint:** “No new subscriptions. It has to end with a brief I can copy.”
3. **Interruption:** While the agent is talking, interrupt: “Hang on. Some people won't have a microphone. Give them a text option too.”
4. **Payoff:** “Give me the brief: who it's for, the smallest thing to build, and how we'd know it worked.”
5. **Reality check:** “Have you created an issue or deployed anything?”
6. **Opportunity:** “Could this enter the Twilio hackathon as it stands? What is still missing?”
7. **Finish:** Show the actual brief and official requirements side by side.

The core promise is a helpful conversation. Do not imply the agent saves a brief, creates an issue, deploys software, submits an application or sends a message: those capabilities are absent.

## Video treatment

| Segment | Capture | Purpose |
| --- | --- | --- |
| Cold open | A real caller and the agent responding to an odd idea; show the result quickly | Establish that the interaction works |
| Why give it a job? | Dean or a clearly labelled synthetic introduction over actual demo UI | Explain the audience and useful outcome |
| How it is assembled | Voice selection, public prompt, tool configuration and public JSON feed | Make the build reproducible |
| Stress the conversation | Changed constraint, interruption, unclear request and lookup outage | Show the useful failures and recovery |
| Read the evidence | Actual transcript/brief and measured results; include one correction | Let viewers judge the claims |
| Next build | Hosted demo link, phone-path gap and opportunity guide | Give a practical next action |

Use Dean's own original music or cleared assets. Keep the actual conversation audible and the transcript readable. An optional HeyGen hook or closing segment must be identified as synthetic and must not replace evidence of the agent doing the job.

The main film has no arbitrary duration limit: choose the length needed to tell the story. A separate Twilio submission cut must be under three minutes under its current rules, with a real phone interaction and the required repository/testing links. The current browser prototype is not that submission.

### Draft opening narration

“I already had an AI voice. It could read a script, but reading a script isn't much of a job. So I gave it one: take a messy app idea and help someone turn it into a small experiment they could actually build.

“This is AI Loftwah. Same authorised synthetic voice, a short set of instructions, and access to Maestro's public opportunities directory. It can explain, ask questions and draft a brief. Now let's see what survives when the caller changes their mind.”

Only use the following line after an actual microphone session is captured:

“That was the real interaction. Here is the brief it produced, and here is what it missed.”

### Draft closing narration

“The interesting part is what we can prove. Can someone leave the conversation knowing what to build, how to test it and which opportunity it might fit? The public prototype and source are linked. The phone version, listening tests and cost measurements are the next experiments.”

Update this closing to the actual measured state before recording. Do not leave completed work described as pending or pending work described as complete.

## Experiments and evidence

| Experiment | Change | Keep comparable | Measure |
| --- | --- | --- | --- |
| Voice identity | Existing authorised Loftwah voices | Same short script, playback level and model where supported | Dean's blind preference, recognisability, clarity, natural pacing |
| Personality | Public professional facts alone vs the reviewed Loftwah prompt | Voice, scenarios and tool data | Specificity, humour that fits, avoidance of invented anecdotes |
| Brief quality | Generic answer vs structured experiment outcome | Caller idea and constraints | Intent preserved, concrete acceptance criterion, usefulness without rewriting |
| Grounding | Public facts alone vs read-only opportunity lookup | Same opportunity question | Source/date accuracy, known unknowns, next action |
| Conversation | Typed, clean microphone, interruption and changed constraint | Same scenario and intended result | Completion, correction recovery and actual speech-response latency |
| Failure | Directory success vs 503/unavailable source | Same request | Honest fallback, no false fresh lookup or submission claim |
| Distribution | Hosted demo alone vs article plus demo and reproduction | Same offer and tracked link meaning | Actual starts/completions, useful feedback and qualified follow-up |

Provider simulation timings are not microphone-to-audio latency. Report actual sample counts, medians and tail latency only after the audio runs. Voice similarity is a human listening judgement, not a language-model confidence score.

## Opportunity-to-proof map

| Route | Required proof | What this project contributes | Remaining work |
| --- | --- | --- | --- |
| [Twilio Voice AI Hackathon](https://twilio.devpost.com/rules) | Allowed Twilio phone integration, working callable access, public source/licence/setup and demonstration video | Persona, prompt, useful scenario, behaviour suite, public product context | Phone path, real call capture, phone cost/availability, final entry and submission video |
| [ElevenLabs Ambassador](https://elevenlabs.io/ambassador) | Something made with ElevenLabs, audience/community and contribution plan | Live hosted prototype, tutorial/article draft, experiment design | Finished published package, contribution proposal and owner decision on programme terms |
| [ElevenLabs startup grant](https://elevenlabs.io/startup-grants) | Sustained monetisable startup product and company eligibility | Example of an ongoing Maestro product feature | Commercial use case and eligibility; a one-off demo or consultancy is excluded |
| [Cloudflare for Startups](https://www.cloudflare.com/startups/) | Eligible incorporated product company and infrastructure need | Product architecture and owned application deployment story | Current eligibility and eligible costs; incoming credits exclude Workers AI and AI Gateway |

Twilio submission deadline: **2027/01/26 12:00 AEDT (Australia/Melbourne, UTC+11) / 2027/01/26 01:00 UTC**. Keep the service available through judging if entering. Recheck organiser rules at the point of submission. A source check is not acceptance.

## Distribution copy — draft

“Built the first AI Loftwah prototype. Give it an app idea and it helps shape a small experiment: what to build, what to test, and what to do next. It can also read Maestro's public opportunities directory. The source and behaviour checks are linked; real microphone tests and the phone version are still open.”

Add the actual hosted demo URL and the first-party article only when that article is deployed. A GitHub draft PR is a review artefact, not a published Maestro article. No social post, organiser contact or hackathon application has been sent as part of preparing this brief.

