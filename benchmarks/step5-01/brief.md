# STEP5-01 — Make Maestro addictive

You are the lead implementation agent for App Composer (Maestro).

This is a real production delivery assignment and an evaluation of Step 5 against a complex existing software product.

Be ambitious. We want substantial, visible, useful improvements, not another planning exercise, documentation-only PR or collection of superficial fixes.

## Mission

Make Discovery, Share and Decisions feel like one continuously improving, beautifully designed product that Dean genuinely wants to use every day.

The experience should encourage curiosity, experimentation, discovery, creation and feedback. Every meaningful interaction should help the platform understand what the owner wants and improve future outcomes.

## Governing issues

Read the complete issues, relevant comments, implementation history and current source before making changes:

- #1777 — Discover–Create–Learn
- #1459 — Contextual Share feedback owner incident
- #1020 — Discovery and recommendation capabilities
- #1432 — Decisions
- #2028 — Maestro Liquid Glass
- #2257 — Interface quality audit
- #2259 — Radical simplicity
- #601 — Benchmarks Studio

Also consult #117, #367, #477, #970, #1125, #426 and #11 where relevant.

Do not blindly implement historical requirements that have already shipped. Discover what works today, identify the actual remaining gaps and build on existing contracts.

## Delivery programme

### 1. Discovery that people actually want to explore

Inspect the live Discovery experience and its implementation.

Make it visually compelling, useful, varied and enjoyable.

Surface actual projects, resources, creative work, technologies, opportunities, experiments and ideas from the existing authorised sources.

Make it easy to:

- Explore an interesting item.
- Find similar items.
- Discover contrasting alternatives.
- Like, dislike, save or skip.
- Understand why something is being recommended.
- Request further investigation or implementation.

Use existing preference evidence to improve recommendations where authorised and technically supported.

Demonstrate that recommendations can meaningfully change in response to feedback. Do not fabricate activity, recommendations, source material or owner preferences.

Preserve diversity and unexpected discoveries.

### 2. Make Share exceptional

Treat Share as a destination people would deliberately visit, rather than a directory of generated files.

Improve the actual browsing experience using existing assets and catalogue records.

Make artworks, films, music, experiments, games and other creations easy to discover, inspect and appreciate.

Deliver consistent contextual feedback with clear authentication state, immediate reactions, optional ratings, notes, favourites, undo and find-similar actions.

Preserve original downloads, editable sources, provenance and exact asset revisions.

Where appropriate, provide a compelling full-size or immersive preview.

Test the experience with actual existing resources, including Bogan Hustler, Rapper Tycoon and the Maestro creative collections.

Never fabricate Dean's feedback or overwrite existing owner judgements.

### 3. Close the learning loop

Connect Discovery and Share to the existing Decisions and taste infrastructure.

Demonstrate this complete journey:

Discover something interesting → inspect it → provide feedback → persist the feedback → receive relevant recommendations or a contextual question → record the resulting preference → use that evidence to improve a real subsequent result → review the outcome.

Deliver at least one creative example and one engineering or product example.

Use authorised existing feedback or isolated, clearly identified test actors for write-path verification.

Keep likes, quality assessments, inferred taste, explicit instructions, publication approval and owner satisfaction distinct.

Do not create a competing decision store, recommendation platform or feedback system.

### 4. Make the product beautiful

Apply the existing DESIGN.md, Liquid Glass direction, interface audit guide and portfolio visual standards.

Prioritise:

- Distinctive visual identity.
- Beautiful media presentation.
- Excellent typography.
- Strong visual hierarchy.
- Thoughtful motion and interaction.
- Useful information density.
- Clear next actions.
- Mobile-first interaction quality.
- Keyboard accessibility.
- Loading, empty, error and recovery states.
- Accessible material and contrast fallbacks.

Inspect actual browser-rendered results. Do not assume successful compilation means good design.

Avoid generic AI-generated dashboard aesthetics, excessive text, unnecessary cards and decorative elements without purpose.

Capture meaningful before-and-after screenshots using the same content, viewport and interaction.

### 5. Improve the engineering

Apply the radical simplicity experiment to the code you touch.

Question existing abstractions, duplicated ownership, unnecessary services, branches, wrappers and state combinations.

Use strict types and discriminated unions where they meaningfully improve correctness.

Prefer direct, understandable implementations and existing platform primitives.

Measure authored LOC and branch complexity before and after for appropriate hotspots.

Do not manufacture reductions by deleting functionality, weakening security, compressing formatting or moving complexity elsewhere.

All human-facing interactions should have corresponding supported computer-drivable paths. Reuse the existing API, MCP and browser automation boundaries.

### 6. Actually deliver

Organise work into coherent independently releasable implementation units. Keep no more than two active units at once, but continue into subsequent units once earlier ones are delivered.

Use isolated worktrees where necessary. Respect concurrent agent changes.

Follow the repository's established release process, permissions, production safeguards and routine 120-second delivery target.

Do not introduce new mandatory release gates.

Run focused tests and real browser journeys at mobile and desktop sizes.

Verify signed-out, authorised and failure/recovery paths as appropriate.

Merge and deploy completed changes where existing authority permits. Verify the exact live release identity and actual affected functionality.

Record real outcomes and receipts on the governing GitHub issues. Do not close umbrella issues prematurely or close owner-satisfaction incidents without explicit owner acceptance.

Continue delivering useful independent work if a particular path becomes blocked.

## Step 5 evaluation

Register this real delivery experiment in the existing Benchmarks Studio framework under STEP5-01.

Use Step 5 as the implementation model throughout. Record any unavoidable additional model involvement. Do not silently substitute another implementation model.

Capture:

- Exact model identifier, provider and agent harness.
- Starting and final commit identities.
- Total elapsed time.
- Token usage, actual cost and tool calls where available.
- Issues and acceptance criteria addressed.
- Successful and failed implementation attempts.
- Tests and browser journeys.
- Regressions introduced and corrected.
- Before-and-after screenshots.
- Meaningful code simplification.
- Human intervention required.
- Release timing and production verification.
- Remaining blockers and uncertainty.

Missing telemetry must be recorded as unknown, not estimated and presented as observed.

Keep implementation success separate from aesthetic judgement and owner acceptance.

Preserve the task brief and scoring criteria so that another model can attempt the same assignment from the same baseline in an isolated environment.

Do not spend the assignment building another evaluation dashboard instead of delivering the product.

## Final handoff

Return:

1. What you shipped.
2. Direct live URLs for Dean to explore.
3. Before-and-after visual evidence.
4. GitHub issues, PRs and release identities.
5. Actual evaluation results and available economics.
6. What failed, remains incomplete or required intervention.
7. The most valuable next delivery.

We want to experience the improvement ourselves.

Start now. Inspect, implement, verify, release and keep going while useful independent work remains.
