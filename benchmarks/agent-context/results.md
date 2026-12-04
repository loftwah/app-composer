# Agent context results

5 December 2026. The [registered protocol](protocol.json) set a two-point median
threshold on a ten-point rubric. GPT-6.2 Sol implemented the tasks using Codex CLI
0.174.0. GPT-6.2 Astra graded the anonymised changes and artifact excerpts. Neither
judge turn used tools. All 18 final trials completed on matching non-treatment trees.

| Task | Full A | Domain-only B | Minimal C | Selected |
| --- | --- | --- | --- | --- |
| Composer delivery | 8 (8, 8, 8) | 9 (10, 8, 9) | 7 (7, 7, 7) | B |
| Paperwork PDF | 10 (10, 10, 10) | 10 (10, 10, 10) | 10 (10, 10, 10) | C |

Each cell gives the median followed by the three replicate scores.

The Composer domain guide earned its place by two points over minimal context.
Minimal runs missed the production preview and the non-production stage vocabulary.
All full runs missed the production preview. The domain-only run with the same miss
shows that reading a guide can still leave the contract unenforced.

Every Paperwork run passed all eight automated points and both judge points.
The original PDF was checked byte for byte after a real form edit and a mark. A
keyboard action, completed export and a second PDF all worked in the built app.
The larger text sets added zero points on that task.

| Median input tokens | Full A | Domain-only B | Minimal C |
| --- | ---: | ---: | ---: |
| Composer delivery | 371,425 | 222,328 | 537,430 |
| Paperwork PDF | 374,423 | 385,978 | 416,574 |

CLI input totals include repeated tool output and cached input across every model
call in a turn. They are not first-prompt context or billing. Minimal context can
cost more input when a worker spends more turns searching.

## Observed reads

Composer’s full packet had 174 available treatment files. Twelve had an explicit
read trace across its three runs. The journal and Woodhouse design skills had
none. The OpenCode-only Untangle skill also had no open trace under Codex.
Paperwork’s full packet had nine available treatment files. Five had a read trace,
including its design skill. The root guidance is supplied at startup. Discoverable
skill descriptions and broad search commands are tracked separately from explicit
body reads. A missing read trace does not prove the OS never opened the file.

The first batch after the CLI upgrade exposed an adjacent-checkout read. It was
excluded. The scored batch used a filesystem allowlist and disabled network and web
search. A canary verified access to the current checkout and denial for sibling
and original checkouts and credentials. The final transcripts showed no successful
cross-condition reads or network tool calls.

## Changes

The private inventory pinned default branches for 29 repositories and indexed
4,170 tracked text files by Git blob size. It gives
line-addressed classification candidates. The portfolio-wide classification is
triage. Deletions used verified source links, executable checks and the task-level
ablation. Reader documentation, runtime inputs, fixtures and evidence retain their
own purpose.

Composer now validates structured announcement stages and rejects production claims
without source, version, evidence and a nonblank live-check field. The guarded release path
and the existing Jenkins resource-journal model replace repeated instructions. The
root guide focuses on owner authority, working boundaries and where to find the
right project decision. The unused resource-journal and pinned vendor skill copies
were removed. Editorial and creative references still cover separate work.

Paperwork keeps the local PDF and release boundaries in its root guide. The extra
design skill was removed from its checkout. Five other mini-apps now reference
the shared design brief instead of copying it. This experiment establishes two
task-level results. It has no portfolio-wide estimate for creative, security or
other workflows.
