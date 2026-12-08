# Create from existing material

Reviewed 8 December 2026. Start with the public [creation tutorial](https://composer.loftwah.com/create). This page is the portable operator and agent reference.

## What the person asks for

Ordinary requests should work without naming the corpus, a provider or a format:

- “Give me an opener for this lesson.”
- “Make something from my recent posts.”
- “Demonstrate this tool.”
- “Turn this correction into a game question.”
- “Surprise me.”

The receiving product supplies its workspace, audience, destination and permitted tools. The agent finds the material, checks the source context, chooses a treatment and uses the destination’s existing renderer, editor, exporter or publication path.

## Source record

The shared record is in [`src/lib/creation-workflow.ts`](../src/lib/creation-workflow.ts). Every source carries:

| Field | Why it exists |
| --- | --- |
| `workspace` | Prevents a source from being attached to another creator or team. |
| `author` and `role` | Separates the creator, a collaborator, another author, assistant text and mixed material. |
| `origin` and `url` | Resolves the original post, conversation, project document, transcript or synthetic fixture. |
| `text` | The exact span. Used only when visibility and use permit it. |
| `distillation` | A reviewed, permission-safe description for private or mixed material. |
| `use` | `exact`, `adapt` or `context`. New writing never becomes an exact quote because it sits nearby. |
| `visibility` | `private`, `internal` or `public`. Private exact text is withheld from the portable brief. |
| `correctionOf` | Keeps a later correction attached to the idea it changed. |

A project also records the request, audience, destination, revision history, edit notes, outputs, recorded judgement and placements.

## Ordinary agent path

The existing `composer-writing` MCP plugin exposes owner-scoped creation tools:

| Tool | Use |
| --- | --- |
| `creationList` | List owned records without source text. |
| `creationRead` | Read one owned record and its labelled ledger. |
| `creationBrief` | Build the portable production brief. Private exact text is withheld. |
| `creationSave` | Import a project or append one complete revision. |
| `creationRetime` | Append a child revision with a changed reveal time. |

The same handlers are available as REST routes on the plugin. All of them require an administrator session; agent routes also require an unexpired grant scoped to `mcp:tools:composer-writing`. The agent cannot publish, spend or record owner/viewer judgement.

The public example uses a synthetic workspace (`mara-quinn`) with its own release note and correction. The schema refuses a source from another workspace, and the tests check that the second workspace cannot read the first.

## Revision and placement

A revision keeps its parent. Change one named field, such as `revealAt`, then append a child. Do not rewrite the retained cut. Record:

- what actually ran or rendered;
- exact model/tool, provider and version where exposed;
- prompts, settings, input rights and source hashes;
- attempts, failures, elapsed time and known cost;
- whose judgement is recorded: agent, owner, viewer or none;
- the destination, direct link, release identity and verification state.

Use `preview`, `verified`, `blocked`, `queued` and `exception` as different states. A catalogue entry, generated file or merged PR is not a verified placement.

## First placements

| Destination | What is there | State |
| --- | --- | --- |
| [Maestro tutorial](/create) | Playable stronger/weaker cuts, still, original cue and sting, captions, copy drafts, matched tool comparison, editable reveal and production recipe. | Verified at Composer `9a541a9`. |
| [Depot Academy](https://composer.loftwah.com/depot-academy/linkarooie#dispatch) | Two matched eight-second openings, transcript, dispatch-versus-capacity exercise and vertical CTA asset. | Academy source `5279f02`, served from Composer `9a541a9`; signed-out desktop and 390px runs completed both cases. |
| [LDraw](https://ldraw.loftwah.com/) | Portfolio → Blocks → App Composer → **Where a creator’s source stops**. Editable native block from the synthetic Mara Quinn workspace. | Verified at release `93943b8`. |
| [LoftwahFM Radio](https://fm.loftwah.com/radio#perfect-uptime) | **Perfect Uptime** twelve-second station ident, cover and liner note. | Verified at release `47194f8`; audio returns 200 `audio/mp4`. |

The [portfolio rollout ledger](../src/data/creation-rollout.json) records the other maintained destinations, their owner and whether the state is queued, preview, verified, blocked or a justified exception.

## Limits

- The current public pilot uses agent visual inspection. It does not claim an owner preference, viewer comprehension or universal model ranking.
- The image comparison is one fal.ai Flux attempt against one deterministic local illustration on the same brief. The first model attempt failed the recognition question and is retained.
- Social copy is prepared, not posted. Existing approval and publication lanes still apply.
- Media Studio’s native project import is not claimed; the public recipe and editable source are the current handoff.
- LDraw proves a second workspace and an editable diagram. Depot Academy proves a teaching surface and a second content inventory row. Neither closes the whole portfolio rollout.
