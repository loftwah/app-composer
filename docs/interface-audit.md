# Audit an interface on a real task

Choose one thing a person came to do. Open the product where they normally use it and follow the task through to a result they can recognise. Ask what each label, status, effect and grouping helps them understand, do or enjoy. Removing a cue can cost a musician their place in a track, a learner their explanation or an operator their warning.

This guide adapts questions raised by [birep’s *LLM UI Smells & How to Avoid Them*](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb). The questions apply equally to generated and hand-built interfaces. Use the owning project’s [visual direction](visual-direction.md), [writing standard](writing-standard.md) and the person’s task to judge the answers.

## Run one pass

1. **Define success before opening the screen.** Write one sentence in the user’s terms. For example, “I want to choose between two proposals on my phone and see my saved choice when I return.” Identify the entry point, role, supported runtime and build. Look up the corresponding row in the [surface inventory](https://github.com/loftwah/app-composer/issues/605).
2. **Do the task with representative content.** Start at the normal entry point. Take the main action, change your mind or encounter a recoverable failure where applicable, then return to the result. For a saved decision, reopen it. For an export, open the output. For playback, listen and operate the transport. Capture the moment where the person has to make a choice.
3. **Question individual elements.** Try hiding or rewording one suspect element locally, or sketch the change over a capture. What information, affordance or character disappears? A brief comparison can reveal a useful cue that a screenshot reviewer would have cut. Record “keep” when you can explain its contribution.
4. **Check the relevant conditions.** Repeat the critical moment on a phone and desktop where supported, or in the installed app, embed or game where the interaction actually happens. Check keyboard focus and names for controls, touch where supported, and the effect of reduced motion or a solid background when styling depends on motion or translucency. Exercise the relevant empty, pending, failed and completed states. Record any state you could not reach.
5. **Act on the strongest evidence.** Prioritise a blocked task, a misleading state or a lost result. Follow with avoidable hesitation, obscured content or weak product identity. If the disagreement is about taste, show the alternatives to the owner. Put the fix with whoever owns the copy, component, template or state. Repeat the same task and capture the outcome at the same size.

## What to look for

| Question at the screen | A practical test |
| --- | --- |
| Does the extra heading identify anything? | Cover the small text above a title. Keep it when it tells a learner which lab they are in or an operator which environment they are about to change. Remove it when it only repeats the title. |
| Whose vocabulary is on the button? | Ask what the person expects to happen before selecting it. Use the name of the action and its object. Keep an implementation detail when it helps the intended audience make a decision, such as checking a command in a CI lesson. |
| Can we substantiate this status? | Trace the badge, count or animation to the record, event or player state it claims to show. Observe a transition, interruption or stale response. Let the UI say when the outcome is unknown and offer the recovery the product actually supports. |
| Does the palette or effect carry meaning? | View the control against the busiest real content and check its focus and selected states. Keep deliberate brand colour, creative atmosphere and material that makes controls easier to locate. Check whether a flat or solid treatment improves reading in that particular place. |
| Can you see which things belong together? | Follow the eye from the main object to the next action and its result. Try spacing, alignment or a small divider where nested panels compete. Retain a boundary that distinguishes tenants, tracks, permissions or a preview from a final result. |
| Does the icon communicate at the size used? | Ask what it signals before reading the adjacent label. Inspect the accessible name of icon-only controls. Keep familiar transport icons, purposeful art and meaningful emoji in user content. Remove decoration that competes with a control or makes headings harder to scan. |
| Would the copy help someone at this moment? | Read the title, hint and button aloud together. Delete repeated instructions. Replace a promise with a concrete result or a recovery step. Keep important cost, privacy, publication and permission consequences at the decision point. |
| Does this belong to this product? | Compare the screen with an owner-approved example and the actual content. If the same styling could be dropped onto a recovery console, a record sleeve and a game without adjustment, identify what the specific audience is missing. Test an original alternative. |

## Worked review decisions

These examples describe how to make the call. A finding about a particular build requires a fresh observation on that build.

| Situation | Decision and proof |
| --- | --- |
| A listener selects track B while track A is playing. | The selection highlight and the playback indicator can legitimately disagree. Keep both if their meanings are clear. Check what is audible, pause, then resume. If selecting B leaves a badge claiming B is playing while A is audible, fix the state binding or label. |
| An Academy learner has to explain why a global deduplication rule loses a valid event. | Keep the two tenant labels and event trays. Ask the learner to predict what happens to Moss’s event when they apply the global fix, then recover with the tenant-scoped fix. Keep browser practice and a real Java run identifiable by their evidence. |
| An owner sees a success message after choosing a proposal. | Try the choice and reopen it. If the write failed while the interface showed success, fix the feedback and give the owner a way to recover. Extra decoration is lower priority than that false confirmation. |
| A translucent toolbar sits over album art or a film frame. | Keep it if the image remains visible and people can locate and operate the controls across light and dark artwork. Try the same styling over a precision edit or dense transcript. Use the solid treatment where it improves legibility. |
| A generated app looks fine in the template preview. | Create an instance from an actual brief and inspect its output with its own content and identity. If boilerplate copy leaks through, trace it to the prompt, template, shared component or project override. Verify the correction on an affected instance and an intentional override. |

## Record a finding

Use the existing project issue or journey row. A short recording can establish that a status changed. A screenshot can establish that two labels compete. Source or a saved record can establish which value drives them. Include only evidence that is suitable for the destination.

```text
Project, surface and component:
Build, entry point, runtime, viewport and role:
Task and expected outcome:
Exact steps and observed result:
Evidence (capture, recording, saved record or output):
Consequence for the person using it:
Decision (keep, improve, combine, move or retire) and reason:
Owning issue, next change and any unverified condition:
After the change, repeat the same steps and record the result:
```

For repeated patterns, attach one finding to the shared owner and list the consumers where you reproduced it. On Maestro use the [journey ledger](https://github.com/loftwah/app-composer/issues/623) for dispositions and the [portfolio design programme](https://github.com/loftwah/app-composer/issues/1125) for coverage. Use the normal design comparison when a change deserves alternatives. The [audit issue](https://github.com/loftwah/app-composer/issues/2257) links the first project passes.

## Copy into an agent

```text
Read the project’s design brief and the interface audit guide. Pick one
reachable journey from the owning issue. State the role, entry point, build
and success condition. Operate the current product with representative
content. Check the critical transition and recovery. For each candidate
finding, name the exact element, what the person experiences, your evidence
and the smallest useful change. Identify a purposeful choice worth keeping.
Distinguish an observed failure, a taste judgement and an untested state.
File confirmed findings with their existing owner. If a fix is in scope,
rerun the same journey and compare the actual result. Return the evidence,
open gaps and issue links.
```

[First-pass findings and owning releases](interface-audit-first-pass.md)
