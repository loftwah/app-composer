# Questions

[Try a fictional room](/questions) or [manage a room in EmDash](/_emdash/admin/plugins/composer-stacks/questions). In EmDash choose an owner workspace, set a topic and rules, then save. Making a room public and accepting questions are separate choices. Copy the public link to invite readers. Each owner has their own room in each eligible workspace.

A question starts in private review. Approve it, save an answer and publish when ready. Feature adds a published answer to the connected page linked from the room controls. Editing the answer takes it out of public view until you publish again. Closing intake leaves existing answers visible. Making the room private withdraws all of them. Reports hide the affected answer immediately for review.

Keep your removal code private. Anyone with it can delete that submission, even after the room closes. A saved screenshot or copy can outlast withdrawal. Each room holds up to 40 items and accepts up to 20 new questions and 12 reports per UTC day. Unpublished items expire after 30 days without a change. The scheduled cleanup checks up to 20 overdue rooms each midnight UTC. Published answers stay until withdrawn or removed. Video is unavailable.

## Connections

The [standalone app](https://github.com/loftwah/app-composer-questions) owns the interface, model, manifest and local SQLite host. Its hosted audience view reads and submits to the same public Composer API without account credentials. Composer stores rooms in D1 using migration 0068. Owner writes require the signed-in actor, current workspace ownership, matching membership and queue revisions, and an explicit action. A conflict requires reviewing the current queue.

Use `GET /api/questions/:room` for the public projection. The connected page reads `/demo/connected-apps?room=<room>#room-features` on open, return or refresh. It checks the source, room, feature flag, visibility and versioned permalink. An unavailable source leaves the placement empty. A separate `?note=<note-id>` link reads a public Guestbook note through the current invitation. Sharing a note implies no endorsement.

To remix, export the room settings and import them into a fresh room. The file contains the public-facing configuration including the topic and rules. Check the wording before sharing. Questions, answers, identities, codes and publication state stay behind.

## Verification

Run `node --test tests/questions.test.mjs`. The suite checks the source hashes in `src/miniapps/questions/source.json`, owner isolation, review, expiry, placement and removal against local SQLite. For a source update copy the standalone licence, manifest and public files together, record the commit and update the checksums. Run the standalone browser suite and replay the owner workflow with two browser contexts on a disposable local workspace. After withdrawal the old answer link and the connected page must both lose the answer.
