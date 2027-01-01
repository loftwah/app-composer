# Fungi compatibility checks

Run `pnpm intelligence:fungi` in the repository. It reads the 17 public URLs in
[the registry](../config/fungi-upstream.json) and writes a local
`output/fungi-intelligence/state.json`. Exit 2 means at least one source
needs attention. Read its reason and last success before comparing versions.
The hosted [watch](https://github.com/loftwah/app-composer/issues/1386)
retains its schedule and owns issue updates. The command never writes to
GitHub, calls a model, changes a pin or starts a build.

Each invocation allows one GET per due URL, ten seconds and two million bytes
per request. A successful observation waits an hour. Failed reads retain the
previous observation, back off exponentially to a day and respect numeric or
dated Retry-After up to seven days. Coverage becomes stale after a day.
Concurrent runs fail at the exclusive lock. After an interruption confirm
the process has stopped before removing the abandoned local lock.

The local projection uses `composer.fungi-upkeep-watch/1` so
[Prints #39](https://github.com/loftwah/prints-desktop/issues/39) can compare
the three source revisions directly. Keep the hosted checkpoint separate.

```sh
python3.13 ../prints-desktop/scripts/compare-upstream.py --watch output/fungi-intelligence/state.json
node --test tests/{fungi-intelligence,stack-status,media-capability,media-workspace-authority,benchmark-media}.test.mjs
```

## Reading a change

The compatibility row records Fungi, Oyster, Spore, Prints, Darkroom and
Tourtois in that order. Registry versions describe npm latest. The Git tracks
follow the default branch except Rune dev. Compare the linked range before
acting. The headline classification is a triage hint and can miss intermediate
commits. Document checks hash normalised text. An initial read without a
baseline establishes one. A validated 304 refreshes the success time only.

Each finding uses source, revision, capability and consumer as its key.
It carries the previous and current references, owner, benefit, cost, decision,
reason and next proof. Lag measures commit time to observation where known.
Treat security and breaking changes immediately. At the next review record
adopt, experiment, defer or reject on the existing owner with the key, UTC
decision time, reason, next trigger, release proof and any regression.
Re-read before updating, including after an uncertain write. Keep at most two
implementation upgrades active. Recheck the benchmark evidence before
changing the reviewed Stack status record. Publication requires its own proof.

## Review on 1 January 2027 UTC

* Fungi 0.195.0 documents Oyster 0.109.1, Spore 0.38.7, Prints 0.36.10,
  Darkroom 0.17.15 and Tourtois 0.60.3. The four named media and CLI packages
  matched npm. The Team workflow adopted isolated Spore 0.38.7 after 0.34.12
  failed certificate validation on Debian 13. See [#2394](https://github.com/loftwah/app-composer/issues/2394)
  and [#2395](https://github.com/loftwah/app-composer/issues/2395).
  The old CLI remains available. No global runtime changed. Exact adoption lag
  is unknown because the initial release time was not captured.
* Rune dev 7b80028 reached the collector in 202 seconds. Same-round triage
  deferred that revision. The desktop comparison flagged Rune, Oyster and
  Prints. Keep [0.7.4](https://github.com/loftwah/prints-desktop/releases/tag/v0.7.4)
  on Apple Silicon with Rune 45e2375 and its eight patches. Revisit with
  #39 when clipboard, renderer, power or accessibility changes warrant replay.
  Retain the release archive and checksum for rollback.
* Oyster 28cc265 reached the collector after 98 minutes. Defer host changes
  until [#422](https://github.com/loftwah/app-composer/issues/422)
  confirms the installed host and App revisions independently. An isolated
  Oyster 0.102.1 result cannot establish either production version. Fixture
  checks cover catalogue validation, MCP, job identity, uncertain outcomes
  and importing one original. Require a scoped browser call and a byte
  comparison against the installed App before claiming live compatibility.
  The [Mycelium scope regression](https://github.com/loftwah/mycelium/issues/16)
  is a reason to retain matching browser and backend pins.
