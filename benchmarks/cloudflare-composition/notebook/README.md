# A private notebook that survives a schema change

**Keep the existing Composer handoff.** A second RPC transport would still need a current workspace check, an accepted source digest and a live grant on each change. For two draft edits, another capability layer saves no operations in the local path.

## Rehearse the change

Run `node benchmarks/cloudflare-composition/notebook/check.mjs` from the frozen checkout. [The brief](brief.json) fixes the fields, sample entries and later optional field. The test never opens a provider connection. Node 26.14.0 and the repository's EmDash 1.7.0 ran locally at `b1318330` on 20 December 2026 UTC. No runtime feature flags or hosted credentials were used.

1. Generate two projects from the same model. Seed each in a separate SQLite database. Save a draft in each and reopen by ID.
2. Give Bell's owner a viewer role on Lantern. Confirm that the viewer can read the note and cannot change it. Lantern's owner has no access to Bell. Each agent's proposal must also fail in the other workspace.
3. Save the owner's extra sentence. A stale edit using the original revision must fail. Check the scoped connection and approved source before applying the proposed Place field with the local owner's privileges. Verify that the saved note and revision survive.
4. Set the place, revoke the grant and try to use the same connection again. Require a denial. Export source and data. Import into an empty database and check the draft independently.

The fixture scripts both people and the scoped agent. The test applies Composer's membership checks around native EmDash operations in process. It exercises neither remote login nor a shipped notebook bridge. The local schema change follows the approved handoff, which stays marked `not-performed`. No proposed action becomes a provider receipt.

## Results

| Project | First saved draft read | Export bytes | Restored data SHA-256 prefix |
| ------- | ---------------------: | -----------: | ---------------------------- |
| Lantern |                  76 ms |      979,827 | 6639135c615b                 |
| Bell    |                  53 ms |      979,826 | 1309b4ecbfc2                 |

One timed run, from source generation through first readback, excludes grant setup. Zero manual interventions during the run. No model was requested, called or retried. No hosted cost. Both projects used source fingerprints `5b09a1ed74a4` then `596d6f8df87f`. Each export contains all generated project files plus the draft's field values. The import checks each file byte for byte. A naive JSON round trip converted Node buffers into plain objects and broke seed decoding. Encoding the files as base64 fixed that failure.

Restoring source alone would leave the note behind. Reimporting these fields creates a fresh draft ID. The test covers neither revision history, configuration secrets, accounts nor media. All four in-memory databases and the grant fixture close on exit.

## Comparison boundaries for #995

- [Cloudflare OS at f224c8c](https://github.com/cloudflare/cloudflare-os/blob/f224c8cbc1f9f45c9d3e4b6d7b46c99bf144b6d4/README.md) has a local workshop. Its [Workers AI switch](https://github.com/cloudflare/cloudflare-os/blob/f224c8cbc1f9f45c9d3e4b6d7b46c99bf144b6d4/scripts/run-dev-server.ts) requires Cloudflare login. Leave it off. Cap'n Web can express a narrow notebook capability across a remote boundary. Here the model and draft handlers already serve the test directly. Gatekeeper simulations would be useful before review only. An approved edit still needs the current revision and a separate readback.
- [VibeSDK at 32c9e42](https://github.com/cloudflare/vibesdk/blob/32c9e429cd2712ea5959a89f65ae434162b89229/README.md) requires account and token setup even for local development. Gateway credentials and production preview entitlements were outside this run. A source restore point cannot establish draft recovery.

Both provider comparisons are source reviews. The same-model runs and an approved side-by-side walkthrough remain open. No performance comparison or adoption claim depends on those missing runs.
