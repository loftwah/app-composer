# App Composer writing standard

Version 2 · 5 December 2026

Whether you’re naming a button, writing a game tutorial or recording a founder video, start with the person who will see it and what they need to know or do. Name the real action, result or detail early. A release note earns its space when someone knows what changed for them and where to try it.

## Make a brief before drafting

- Choose the project, audience, destination and intended result. Use the owning project’s names and register. A game cabinet, a setup guide and a record sleeve each have a different job.
- Open the strongest source. Work from the current screen, verified command, recorded action, approved creative reference or author’s firsthand account. Keep exact names, numbers, credits, links and limits tied to evidence.
- Before drafting, keep the facts that help this audience act, support the point or qualify a claim. Leave unrelated details out, even when true. In outreach, use a detail about the recipient only if it gives them a reason to read or reply. Use approved voice examples for phrasing and rhythm. Their facts need independent evidence for the current piece.
- Check first-person motives and timing against the author’s own account. A bill can show what someone paid. It cannot tell you when they noticed, why they looked or what they considered cutting. When that detail is missing, lead with the event. After a correction, check the headline, opening, conclusion and related versions for the same assumption.
- Pick the drafting method. Use **source-led** writing for current instructions and claims. Use a **personal draft** for a piece Dean will review in his own voice. Use **author excerpts** where the words need to come directly from the author. Curating or ordering excerpts with AI is a contribution worth recording.
- Write one question for each material gap. “What did you hand the first person who tried it?” gives the author something to answer. Check dated opinions, relationships, employment, allegations and sensitive details with the author before using them. A profile can inform style. Current facts and permission come from their own sources.

## Fit the medium

| Medium | Start here | Review in context |
| --- | --- | --- |
| Interface, forms and errors | Actual control, state and available next step | Read labels, error and success states within the flow. Give recovery instructions the reader can use. |
| Accessibility | Purpose of the image, control or media | Check accessible names, alt text, captions and transcripts. Include meaningful sound or action when it would otherwise be missed. |
| Docs, tutorials and release notes | Supported workflow, exercised command, release receipt | Show expected output, recovery and verified scope. Link the exact destination or revision. |
| Pages, articles and case studies | One audience need, a useful example and the evidence | Lead with the result or complication. Keep measurements, interpretation and what is still open legible. |
| Video scripts and narration | Actual footage or a shot you can capture | Separate spoken words from cues. Rehearse the full script against the picture. Give people time to see the evidence. |
| Podcasts, interviews and audio | Voices, tape, sources and speaker permissions | Write for listening. Check names, pronunciation, rhythm, pauses and credits. Check the transcript against the performance. |
| Social, titles and captions | One timely point and a destination | Check the post in the feed or card. Connect the words to the actual clip, artwork or linked source. |
| Visual briefs, artwork and cards | Accepted identity, references, sizes and required words | Put final lettering in the composition. Inspect each delivered size and crop for legibility, identity and required credits. |
| Games, interactive and character writing | The player’s current objective, controls and established character | Read it during play. Check timing, readability, how a player acts on it and whether it fits the scene. |
| Music, liner notes and publicity | The actual track, artist role and release record | Verify artist names, track titles, creative roles, sample or asset credits where relevant, and where people can listen. |
| Email, support, meetings and proposals | The recipient’s context, request or actual decision | Make the ask actionable. Separate agreed work from suggestions. Keep account boundaries, ownership and dates clear. |
| Fiction and other formats | The brief, audience and approved constraints | Test the piece in its medium. Invent within the creative brief and use real-world credits and attributions accurately. |

Use Australian English for Loftwah and App Composer where it fits the audience. Preserve official names and literal commands. Put humour where the subject supports it. End on the action, observation or question that belongs there. [The Loftwah Voice](https://github.com/loftwah/woodhouse-new/blob/main/docs/LOFTWAH-VOICE.md)

## Explain unfamiliar work

Give people enough to decide whether a screen, question or task needs their attention. Name the actual choice in the title. Use **Explain this** where the subject is unfamiliar. In one or two sentences, say what it is, why it matters here and what the person can do. For a decision, say what changes depending on their answer. Use **Full context** for the original brief, evidence and technical detail. Use an inline disclosure people can open with touch or a keyboard.

When asking someone to decide, show who needs to act and why. If an agent can handle the next step, leave that work with the agent and keep the evidence available for anyone who wants to check it.

## Check the result

1. Answer one practical reader question using the finished piece. For short copy, check the whole message in its actual interaction. For longer writing, read the whole piece and ask which line makes the reader want to continue.
2. Trace important claims to their sources. Check credits, permissions and names. For a script, verify the picture shows what the words claim and that the spoken timing works.
3. Read it aloud. Cut repeated setup, filler contrasts, hype and details the audience already knows. Keep useful specifics and the writer’s real turns of phrase.
4. Record who contributed and follow the owning project’s publishing process. Read the finished copy in context. Check the claims, replace vague promises with specific examples and cut repetition. Pangram is optional. A missing score or a high estimate does not block publication. If you use it, keep the result separate from the editorial decision and the record of who wrote the piece. [App Composer publishing workflow](../benchmarks/authorship/writing-workflow.md)
5. Read the published revision back at its destination. For a caption, exported image, video or transcript, check the delivered file or page in the context a real audience sees.

## Use this with any agent

Give the agent the [standalone writing handoff](writing-agent.md), the task, and a few current project sources. Paste those instructions into the agent yourself or link the handoff from the owning repo’s agent guide. The handoff works with text alone.

App Composer also provides a local brief generator. It sends nothing to a provider.

```sh
python3 benchmarks/authorship/writing-desk.py --list
python3 benchmarks/authorship/writing-desk.py script \
  --project 'App Composer' \
  --reader 'A developer starting their first application' \
  --outcome 'Show the sample greeting and how to change their own copy' \
  --evidence 'src/pages/ready.astro and the recorded walkthrough' \
  --mode source-led --public
```

When the notes mix useful facts with background, run the same brief with `--select-evidence`.
Give that prompt to your agent and check the note numbers it returns. Keep the order of your
original `--evidence` options and rerun with `--draft-from 1 3` for a draft using just notes 1
and 3. Use the whole brief again when reviewing the finished piece. The `--public` review
instructions are in that whole brief.

Use `--mode personal-draft` when the author will review a first-person draft. Use `--mode author-excerpts` with the [local Voice Engine packet](../benchmarks/authorship/voice-engine-pilot.md#assemble-and-verify-locally) when preserving the author’s exact words. For an unusual medium, use `other` and state how the recipient will experience the piece.

Run `python3 benchmarks/authorship/writing-desk.test.py` to check every profile and the brief output from an unrelated working directory. The [portfolio pilot](../benchmarks/authorship/voice-engine-pilot.md) records the separate checks on provenance and useful copy.
