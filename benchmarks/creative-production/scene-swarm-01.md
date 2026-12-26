# Can two builders make the same five objects faster?

[Studio scene trial](https://github.com/loftwah/composer-media-studio/issues/502) · [Recorded measurements](scene-swarm-01.json) · [Recheck the evidence](https://maestro.loftwah.com/benchmarks/suites#scene-swarm-01)

Five groups went through Blender 4.3.2 once in sequence and once with at most two builders. Both runs started from the same task descriptions. Each task used a new local container. The timings include container startup and exclude image installation, assembly, review and filming.

| Elapsed time | Serial | Two at once |
| --- | ---: | ---: |
| Whole batch | 5.790 s | 3.579 s |
| Sum of task times | 5.777 s | 6.173 s |
| Median task | 1.155 s | 1.242 s |
| Slowest task | 1.407 s | 1.522 s |

Waiting fell by 2.211 seconds. Combined task time rose by 396 ms. One pair of runs in a fixed order cannot separate the scheduling benefit from warm caches. Summed elapsed time measures worker occupancy, not CPU consumption.

## Boundaries

- Original procedural geometry and materials. The local Debian Blender package records GPL-2+ for Blender with separate component licences. Neither Blender nor the private scene files ship in this benchmark.
- Each job had two logical CPUs, 2 GiB memory, a read-only root filesystem, a dedicated output directory and [loopback-only networking](https://docs.docker.com/engine/network/drivers/none/). An unrelated test file outside the input mount was inaccessible. This checks the particular job configuration. It cannot certify a hostile multi-tenant service.
- No bridge executed model-supplied scripts in an owner session. The [community bridge](https://github.com/ahujasid/mcp-for-blender/tree/a5a8acf2c6ae44a73670e0caf34663f16456d645) and [Blender Lab bridge](https://projects.blender.org/lab/blender_mcp) remain unqualified for that purpose. The Studio project supplies the plan.
- On 26 December 2026 [Patch](https://patch.gg/blender) advertised 500 starter credits, US$0.01 per credit and a starting rate of 50 credits per hour. We bought no credits and tested no hosted session. The local run incurred no incremental provider charge. Electricity, equipment and assistant usage were unmetered.

Run `node benchmarks/runner.mjs --suite SCENE-SWARM-01` from the repository root. The replay compares recorded identities, geometry counts, file and revision checks and timing bounds. It includes deliberately broken copies. It cannot reconstruct the private film or decide whether it looks good.

## What to keep

Use two local jobs for a bounded review when waiting time matters. Stop at five objects. The single scene gave us no evidence of useful throughput at twenty or seventy, and the two-job run already occupied workers for longer in total.

[Studio](https://github.com/loftwah/composer-media-studio/tree/f1480b636a75e5aba4463a3b30f3a24c723484dd) recorded a colour change to one object and a position change to another. Use Create → Blender layout to download the example. Save a plan, change one property, then download the revision. An authorised project client can apply the next change with the expected revision. Editing a plan requires a fresh local render. Keep the native source for lighting, camera and material changes. The portable model supports inspection in a second viewer.

In the first render, grain in the water and backdrop competed with the small windows. On a 16-frame sample the chosen filter reduced measured variation in a flat region from 11.85 to 5.28 while the window contrast measurement moved from 40.27 to 40.04. The outline of each object remained readable across the move. Fine surface detail still shimmers. Keep the unfiltered frames for a higher-sample comparison before a larger production.
