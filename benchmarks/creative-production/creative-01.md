# Two cuts, one brief

Open [Private screening](https://maestro.loftwah.com/benchmarks/suites#screening). Give a second person the two local films to load. Enter the single thing a viewer should understand by the end. For a lesson about saving a draft, ask where the change will be after a reload.

1. Watch both cuts with sound. Rate only what you could judge. Choose the clearer cut, a tie or “Can’t judge”.
2. Reveal the files. Check each fingerprint against the export. Enter elapsed time and cost with units where known. Decide which one you would make again.
3. Download the review. The brief, scores, cost notes and full fingerprints travel in the file. Keep it with the two exports. Use **Inspect a local run result** below the player to open it again. Choose **Keep in this browser** and open a second review of the same pair to compare. Reversing the order preserves the link to each film. Use **Forget saved result** to remove the local copy.
4. For a Studio handoff, save both exports and the stills as private project assets. Keep layered sources and dependencies alongside the portable project. Verify the restored files before continuing. An assembly of exports cannot restore an underlying title layer.

Anyone can see the files they choose. A soundtrack, watermark or familiar design may also give away the origin. A completed review records a choice. Independent acceptance stays open.

## Local pilot v2

Run `node benchmarks/runner.mjs --suite CREATIVE-01` to check the retained measurements offline. This operation reads no private films and spends no credits. The run compares two local editing routes using the same product inputs and the same Studio handoff. It cannot test access to a hosted service or reproduce a viewer's judgement.

Each row below gets two new attempts per route. Keep a first export and one revision, with separate editable sources. Cap each attempt at 20 minutes, six render invocations and three workers. Give the campaign an hour, no external credits and four additional attempts at most for specialist work, repairs and failures. Keep failed attempts. Measure queue and operator time separately where available. Record unpriced costs as unknown.

| Fixture | What to deliver | Intervention and protected work |
| --- | --- | --- |
| AD-PACK | Approved product screen and mark, 15 s portrait ad, landscape hero and square still | Revise headline across formats. Check the product, action, sound and phone legibility. |
| CONTINUITY | 22 s, three shots, one character and an object passed between people | Recolour one object. Check identity, direction, timing, sound and the final action. |
| EDITABLE-MOTION | 12 s portrait lesson with a real form, deliberate save and return | Change the opening title and move a focus cue six frames. Keep later shots and sound. |

Use H.264 and AAC at 24 fps. Allow one frame of duration error. Check every deliverable, readable type, rights, message, opening and ending. Separate full playback from still samples. Require the named human reviewer to confirm suitability, no major fault and at least four out of five on every applicable dimension before counting acceptance. Keep the original on a tie. Replication would need new held-out briefs and a declared margin and sample plan before any parity claim.

## What the references can establish

The [20 November 2026 research record](https://github.com/loftwah/app-composer/issues/1019) dates these observations to 06:41 UTC. Source rows use snapshot 27000402070db19d958789d05b3b52b6f4718d7c, skills 0.14.0. Other client versions, current entitlement, renewal terms and effective per-run prices remain unknown. No third-party output or promotional allowance enters the pilot. The last column names the existing work to test in App Composer (C) or Media Studio (S).

| Reference and evidence | Prerequisite and promised result | Owner and test |
| --- | --- | --- |
| [Catalogue](https://higgsfield.ai/mcp) and [credit rules](https://higgsfield.ai/creator-hub/help-center/integrations/what-is-higgsfield-mcp), documented | Compatible MCP client, account and credits for applicable jobs. Ads, creator and production workflows. | C1017, S495 · retrieve a complete pack and reconcile cost |
| [Desktop motion](https://higgsfield.ai/mcp/use-after-effects?tab=claude), [3D](https://higgsfield.ai/mcp/exploded-view?tab=claude), [sorting](https://higgsfield.ai/mcp/project-sorter?tab=claude), documented | Connected After Effects, Blender or Premiere installation and appropriate licence. Layers, scenes or sequences. | S494, S725, C998 · reopen, edit, check protected layers and sync |
| [Launch film](https://higgsfield.ai/mcp/fable-5-2-torqk-launch-film), showcased | Specialist coordination. Task graph and resource use unknown. | C1016 · compare handoffs and elapsed effort |
| [Brand checks](https://github.com/higgsfield-ai/skills/blob/27000402070db19d958789d05b3b52b6f4718d7c/higgsfield-brandkit/references/qa-and-iteration.md) and [evaluations](https://github.com/higgsfield-ai/skills/blob/27000402070db19d958789d05b3b52b6f4718d7c/evals/README.md), source inspected | Brand pack, inspectable output and fresh sessions. Iteration and scenario checks. | S487, S482 · measure misses and false alarms |
| [Drama](https://higgsfield.ai/blog/how-to-make-ai-short-drama-series), documented | Cast, world and completed shots to export a sequence | S19 · confirm every shot and the handoff |
| [Web](https://github.com/higgsfield-ai/skills/blob/27000402070db19d958789d05b3b52b6f4718d7c/higgsfield-websites/SKILL.md), source inspected | Supported deployment stack and account to release a site | C355, C935, C659 · separate deployment and game exercises |
| [FLORA](https://flora.ai/mcp), documented | Connected account, editable canvas and priced jobs | C597, S65 · resume from the same revision |
| [Runway](https://runway.com/product/agent), [workflows](https://help.runwayml.com/hc/en-us/articles/45763528999699-Introduction-to-Workflows), [selective edits](https://runway.com/news/introducing-aleph-2-and-edit-studio), documented | Access to relevant features, reference kit and permitted footage | S482, S4 · repeat a local change and check the rest |
| [Adobe production](https://business.adobe.com/products/firefly-business/firefly-creative-production.html) and [workflow access](https://helpx.adobe.com/firefly/web/work-with-enterprise-features/creative-production/run-workflow-mcp-overview.html), documented | Enterprise access and an approved workflow with templates and assets | S183, C602 · recover variants and verify copy |
| Local pilot, independently exercised | Local editing and encoding, portable Studio store, approved source files | C1019 · two revisions, archive restoration and blind review support |

Speech, extended captions, music, voxel worlds, directed films and external publishing have separate qualification records under the [case register](https://github.com/loftwah/app-composer/issues/1019). Nothing here signs off those results.

## Did the focus effect dim the logo?

For two local MP4 revisions with the same frame timing, run the following from the repository root with FFmpeg and ffprobe installed.

```sh
node benchmarks/creative-production/protected-region.mjs first.mp4 final.mp4 148 153 0 0 720 100 2
```

This samples zero-based frames 148 through 153 inclusive. The region begins at x 0 and y 0 in the encoded raster and covers 720 by 100 pixels. For each frame, FFmpeg reduces the region to one grey sample. A difference over two levels returns exit code 1. Select the rectangle and tolerance before measuring. Check the indicated frames by eye. Changes that cancel out, shifts elsewhere or colour changes with equal brightness can escape this check. Use a pixel comparison for strict preservation.

In the follow-up, moving the button cue six frames shifted a full-frame shade with it. The top and bottom bands at y 0 and 1150 changed by 20 and 19 levels. Confining the shadow to six pixels around the button reduced both peaks to zero at this resolution. The full-resolution mean still differed by about 0.001 levels. Both revisions kept their decoded audio. This supports the local correction only.
