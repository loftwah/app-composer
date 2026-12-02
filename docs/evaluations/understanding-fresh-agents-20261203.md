# Project understanding with four fresh agents

Four independent agent sessions answered a project-support question for two
real issues. Each issue had one session with frozen public source files and one
with the same files plus the project map. All four answered the eight factual
and follow-through checks correctly. Both map sessions still opened every raw
source, and the elapsed time changed in opposite directions across the two
issues.

| Issue | Files supplied | Correct checks | Files opened | Seconds between first and last tool timestamps |
| --- | --- | ---: | ---: | ---: |
| [#1575][pub-test] | Public source files | 8/8 | 4 | 27.217 |
| [#1575][pub-test] | Public source files and map | 8/8 | 5 | 16.092 |
| [#1596][understanding] | Public source files | 8/8 | 4 | 12.554 |
| [#1596][understanding] | Public source files and map | 8/8 | 5 | 16.145 |

On [#1575][pub-test], both sessions distinguished the verified browser handoff
from a physical iPhone test with a configured agent and authorised remote
target. On [#1596][understanding], both distinguished the public catalogue's
five recorded fixture checks from a signed-in owner replay. The two exact
release receipts describe those different verification scopes.
[Hello handoff receipt][hello-release] · [Benchmark catalogue receipt][benchmark-release]

## What the agents received

The [frozen inputs and observations](understanding-fresh-agent-inputs-20261203.json)
contain the 44 public comments captured across the release-index reads, the two
issue records, GitHub `main`, the production build identity and the real
Command centre projection, reproduced locally from the public sources. Capture started at `2026-12-02T20:25:16.539Z`.
Production and `main` both reported [`28e89068`][capture-revision]. The map
contains that comparison and the five recent qualified receipt references
returned by the existing projection code. The raw files were byte-identical
between conditions for the same issue. The map added 2,804 bytes of input.

Each fresh session had only its assigned files, with file reads restricted to
the packet. Sessions used the same instructions and inherited model settings.
Each answered one case. They received no answer key, no browser or additional
network access, and no owner or private records. The sessions reported their
first and last tool timestamps and the files opened. Three sessions overlapped.
The fourth started when a slot became available. These are descriptive elapsed
times and file counts. Provider token use, actual bytes read and invoice data
were unavailable.

The eight checks were exact production revision, exact `main` revision and its
relationship to production, newest qualifying receipt with its exact revision
and stage, scope of the observed check, issue state, one material remaining
acceptance gap, a next action within existing authority, and primary citations.

## What the comparison changes

The map identifies the right receipt and its stage. To explain what was checked,
both map sessions still had to open the receipt text. The receipt contains the
actual affected flow and whether owner, device or scoped-agent verification
remains open. That distinguishes the map’s next product question from general
speed: can it surface a short, source-linked verification scope that an agent
can use accurately with fewer lookups? A larger comparison can test that
explicitly. Owner comprehension, live external MCP and a second managed project
remain open.

To reconstruct a packet, write each `files[*].content` as UTF-8 JSON with
two-space indentation and a terminal newline. Check the recorded SHA-256 for
each file. Use the issue-specific record as `issue.json`. Give every session
`github-main.json`, `production.json`, `release-index.json` and `issue.json`.
Add `project-map.json` to the map condition. Ask for the eight items above and
limit access to the assigned packet.

[pub-test]: https://github.com/loftwah/app-composer/issues/1575
[understanding]: https://github.com/loftwah/app-composer/issues/1596
[hello-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7357254227
[benchmark-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7357644021
[capture-revision]: https://github.com/loftwah/app-composer/commit/28e89068cb210f0cc9c63e34d7fbffd1ecaa378d
