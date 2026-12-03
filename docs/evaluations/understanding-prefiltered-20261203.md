# Project Understanding versus prefiltered evidence

The earlier [two-file handoff](understanding-bounded-handoff-20261203.md)
replaced an unfiltered 46-comment release log. This follow-up gave the raw
source readers the exact release receipt up front. Four fresh agent sessions
each read one file, with one run per format for Maestro and one separate managed
project, Composer Media Studio.

## Method

At `2026-12-03T04:43:11.236Z`, the Project Understanding adapter read both
projects. The capture separately checked the primary public build, GitHub
main revision and exact owner-authored receipt for each. Both formats included
the same issue record. The map contained the adapter's project projection. The
prefiltered packet contained the original build response, main revision and
only the exact live-build receipt. This gave the prefiltered readers the benefit
of matching the release record in advance.

Agents received the same eight questions and were told to read one packet
offline. The questions covered exact live and main revisions, their
relationship, the release stage and source, a concrete observed check, a
material limit, the issue state, a next action and primary links. The
[captured inputs and answers](understanding-prefiltered-inputs-20261203.json)
preserve the packet bytes and the agents' responses. There were no repeat runs
or token measurements.

## Results

All four agents recovered the exact live revision, default-branch revision and
release receipt for their case. They distinguished Maestro's verified release
from Studio's deployed release, kept the output linked to project-specific
authorities, and correctly reported both issue states.

| Project | Packet | Bytes | Observed check returned | Important context returned |
| --- | --- | ---: | --- | --- |
| Maestro | Map | 9,227 | Both former tour URLs preserved queries through 308 redirects. | Main was two commits ahead of live. Existing public URLs remain pending the compatibility plan. |
| Maestro | Prefiltered | 4,664 | The same redirect observation. | Main differed from live. The browser check used an anonymous session. |
| Media Studio | Map | 6,363 | The live build matched the default-branch revision. | An authenticated client call was unobserved in the packet. |
| Media Studio | Prefiltered | 6,881 | The deployed consent route required sign-in. | Signed-in production consent replay remained open. |

The Maestro map cost 4,563 more supplied bytes and made the exact branch
relationship available. For Studio, the map cost 518 fewer bytes but omitted
the observed route protection and the specific remaining replay. Its agent
proposed rechecking the public build. The prefiltered reader instead proposed
testing the consent screen with an already authorised owner session and
stopping at approval. The [Studio receipt][studio-receipt] contains the detail
that made that next action possible. The [Maestro receipt][maestro-receipt]
likewise explains the original browser session and verification scope.

Retain the receipt link and its original stage in both views. For a matched
Studio receipt, the next product improvement is to carry the recorded
verification scope and its limits into the map without upgrading a deployment
to a signed-in success. Keep the original receipt available when exact test
details matter. This trial compares what the supplied packets let four agents
recover. Owner comprehension, other model behaviour and signed-in MCP
acceptance were outside this trial.

[studio-receipt]: https://github.com/loftwah/composer-media-studio/issues/11#issuecomment-7343295445
[maestro-receipt]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7367462543
