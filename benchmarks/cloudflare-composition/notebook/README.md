# A private notebook that survives a schema change

**Keep the existing Composer handoff.** A second RPC transport would still need a current workspace check, an accepted source digest and a live grant on each change. For two draft edits, another capability layer saves no operations in the local path.

## Rehearse the change

Run `node benchmarks/cloudflare-composition/notebook/check.mjs` from the frozen checkout. [The brief](brief.json) fixes the fields, sample entries and later optional field. The test never opens a provider connection. Node 26.14.0 and the repository's EmDash 1.7.0 ran locally at `b1318330` on 20 December 2026 UTC. No runtime feature flags or hosted credentials were used.

1. Generate two projects from the same model. Seed each in a separate SQLite database. Save a draft in each and reopen by ID.
2. Give Bell's owner a viewer role on Lantern. Confirm that the viewer can read the note and cannot change it. Lantern's owner has no access to Bell. Each agent's proposal must also fail in the other workspace.
3. Save the owner's extra sentence. A stale edit using the original revision must fail. Check the scoped connection and approved source before applying the proposed Place field with the local owner's privileges. Verify that the saved note and revision survive.
4. Set the place, revoke the grant and try to use the same connection again. Require a denial. Export source and data. Import into an empty database and check the draft independently.

The fixture scripts both people and the scoped agent. The test applies Composer's membership checks around native EmDash operations in process. It exercises neither remote login nor a shipped notebook bridge. The local schema change follows the approved handoff, which stays marked `not-performed`. No proposed action becomes a provider receipt.

## Check exactly what changed

The proposal carries the complete field definition. Change Place to a required field after review and the rehearsal refuses the write. Try the old note revision and the schema stays unchanged. The approved edit adds one optional string with a 240 character limit. The test reads every proposed property back from EmDash, checks that a repeat sees the changed schema and tries the operation again after revocation.

Each result includes the accepted digest and the local steps. The approval belongs to the fictional owner in the test. Only the separate EmDash read confirms the local edit. Nothing here authorises an external change or reports a hosted deployment.

## Results

| Project | First saved draft read | Export bytes | Restored data SHA-256 prefix |
| ------- | ---------------------: | -----------: | ---------------------------- |
| Lantern |                  76 ms |      979,827 | 6639135c615b                 |
| Bell    |                  53 ms |      979,826 | 1309b4ecbfc2                 |

One timed run, from source generation through first readback, excludes grant setup. Zero manual interventions during the run. No model was requested, called or retried. No hosted cost. Both projects used source fingerprints `5b09a1ed74a4` then `596d6f8df87f`. Each export contains all generated project files plus the draft's field values. The import checks each file byte for byte. A naive JSON round trip converted Node buffers into plain objects and broke seed decoding. Encoding the files as base64 fixed that failure.

Restoring source alone would leave the note behind. Reimporting these fields creates a fresh draft ID. The test covers neither revision history, configuration secrets, accounts nor media. All four in-memory databases and the grant fixture close on exit.

## What a viewer can change

The [local comparison](comparison.md) used the two notes in Cloudflare OS and the checkpoint layer of VibeSDK. Bell's viewer could change a snapshot of Lantern in Workshop. Lantern's original stayed intact. In Composer, the viewer's save failed. Use different labels for a private copy someone can edit and a read-only view of an original. Keep Composer's current authority checks. The source blueprint restored without the note, which required a separate data import.

The scripted comparison covers neither a hosted model nor a full VibeSDK app. Approval for a public walkthrough remains open.
