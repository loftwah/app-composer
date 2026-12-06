# Public AT Protocol read and reconnect

This read-only proof checks the exact Bluesky experiment cited in Decisions and samples the public `site.standard.document` collection. It uses the public live-tail endpoint and needs no account or credentials. [App Composer #1554](https://github.com/loftwah/app-composer/issues/1554) · [AT stack](https://atproto.com/guides/the-at-stack) · [Jetstream live tail and cursors](https://bsky.network/docs/jetstream/#resuming-where-you-left-off)

Run from the checkout with Node.js 22 or later.

```sh
node benchmarks/atproto/public-read.mjs
```

The script checks that the handle and DID still agree. It reads the announced personal data server for the exact recorded post and compares the returned AT URI and CID with the existing Decisions receipt. A changed post revision or a different host fails the check. The probe supports the documented Bluesky-hosted account used for this receipt.

The first live connection stops after three matching frames or 12 seconds. The reconnect starts at the last observed sequence when one exists and stops after three frames or eight seconds. The script discards record bodies and emits only counts, JSON payload bytes, boundary sequence numbers and timing. Those byte counts exclude TLS and WebSocket frame overhead. A failed connection or unexpected frame returns a failing exit status with the partial sample. An idle window records zero frames and leaves cursor recovery unmeasured.

## Observed on 3 December 2026 AEDT

Node `v26.14.0`, first start at `2026-12-02T15:04:04.591Z`. The public handle resolved to the DID named by the experiment receipt. Its announced PDS returned the unchanged AT URI and CID in 2,074 ms, including identity resolution. [Pinned experiment receipt](../../src/data/composer-priority-evaluation.json) · [Published post](https://bsky.app/profile/loftwah.com/post/2sk6zrigkmikq)

| Connection | Accepted frames | JSON payload bytes | Elapsed | Result |
| --- | ---: | ---: | ---: | --- |
| Initial live tail | 3 | 14,045 | 2,986 ms | Client stopped at the frame count limit |
| Cursor reconnect | 2 | 6,232 | 8,004 ms | First frame repeated the cursor `28917173582`. A later frame arrived before the time limit. |

The observed duplicate shows why a consumer needs to deduplicate the boundary on reconnect. This run leaves cryptographic repository verification, sustained event processing, Worker lifecycle, archive replay and publishing for separate tests. [AT sync specification](https://atproto.com/specs/sync) · [Jetstream cursor semantics](https://bsky.network/docs/jetstream/#resuming-where-you-left-off)

## Verify an upstream Standard.site article

```sh
node benchmarks/atproto/public-read.mjs --standard-site-reference
```

The probe follows the article's document link and the website's publication verification URL. It reads the publisher's public DID and asks the announced PDS for those two records. It checks that the document points to the publication, then resolves the publication URL and document path back to the same article. Five bounded public GETs completed this round trip on 3 December 2026 AEDT. [Reference article](https://standard.site/docs/verification) · [Publication verification](https://standard.site/.well-known/site.standard.publication)

The report contains the PDS-returned identifiers and the checked URLs. Signature verification, aggregator indexing, and update or deletion behavior remain open. The separate Composer fixture still uses synthetic addresses. [Local Composer article mapping](standard-site-article.md)

## Replay a recipe and its remix with two local PDSs

The [event-trays recipe](https://composer.loftwah.com/diagrams/event-trays/recipe.json) supplies a public-safe creative technique. This replay publishes a minimal version through two disposable PDSs and a local PLC. It tests attribution and edit history without sending the owner's data to a network service.

Run with Node 24 or later. Install the pinned tool in a temporary directory so it stays outside the application and its lockfile.

```sh
python3 benchmarks/atproto/run-recipe-roundtrip.py
```

The publisher writes the recipe. A separate unauthenticated process reads it and a second identity on another PDS saves a changed technique with the publisher's exact URI and CID. The stale update and cross-PDS write controls fail. After update, the original record CID is no longer retrievable from this PDS. After delete, a fresh read returns RecordNotFound and the remix still has its original reference. Neither update nor delete can retract a copy that a consumer already downloaded.

The [candidate Lexicon](recipe.lexicon.json) is checked by the producer and reader in this trial. The isolated PDS accepts the custom test records without a published Lexicon. An authorised network-facing PDS and separate publisher/remixer identities are still needed for public interoperability. The code projects fixed public fields and sends no credentials, corpus, preferences or instructions in the record.

[Observed loopback receipt](recipe-roundtrip.observed.json) · [Portable recipe owner](https://github.com/loftwah/app-composer/issues/1554#issuecomment-7448785436).
