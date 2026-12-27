---
layout: "../../layouts/Article.astro"
title: "Why databases write the same data twice"
description: "How B-trees and LSM trees trade reads, writes and disk space, and what that means for choosing D1, Durable Objects, Queues or R2."
cover: "/articles/storage-pages-and-runs-20261127.png"
coverAlt: "A B-tree follows an index to an ordered leaf. An LSM tree flushes a memory table into sorted runs, then compacts overlapping runs and their delete markers."
coverCaption: "An original diagram of two storage layouts. The arrows show how data moves, without implying measured cost."
published: "2026-11-27"
---

A job has finished, its result file is in object storage, and your Worker has to record the outcome. If the Worker is interrupted after saving the receipt, the same completion may arrive again. That one small record gives you two questions to answer. Can you recognise the retry? How much work does your database do to store each change?

## Pages and sorted runs

[Open the full-size diagram](/articles/storage-pages-and-runs-20261127.png) or [get the PNG with a caption and alt text](/share/storage-pages-and-runs).

A **B-tree** keeps keys ordered in pages. A lookup follows branches to a leaf page. A range scan seeks to the start of the range and then walks keys in order. An insert or update can dirty a page, and a full page can split. SQLite uses B-trees for its tables and indexes. Its optional write-ahead log (WAL) saves changed pages before a checkpoint copies them back into the main database. WAL changes the write sequence while the database keeps its B-tree layout. [SQLite file format and WAL](https://www.sqlite.org/fileformat.html#b_tree_pages)

A **log-structured merge tree**, or LSM tree, buffers writes in a sorted in-memory table. Many implementations also record the writes in a WAL so that a crash does not discard data that has been acknowledged under the engine’s durability settings. The engine flushes the table into an immutable sorted run. A point lookup may consult several runs to find the newest value. Filters can skip some runs for point lookups. A range scan may still have to merge overlapping runs. Deletes create tombstones, which hide earlier values until compaction can discard both safely. [RocksDB write path and compaction](https://github.com/meta/rocksdb/wiki/RocksDB-Overview)

| Trade-off | What to measure |
| --- | --- |
| Write amplification | Bytes written per byte of logical change. Page writes, index updates, checkpoints and compaction can all add work. |
| Read amplification | Pages, bytes or runs inspected to serve a query. Measure point lookups and range scans separately. |
| Space amplification | Physical storage relative to live data. Track old versions, tombstones and temporary space needed during maintenance. |

A write-heavy workload may benefit from buffering. Compaction can later compete with readers and temporarily retain multiple copies of the same key. Either layout can also give up durability through configuration. When comparing engines, decide what must survive a crash and count latency, storage and recovery under equivalent guarantees.

## Match the storage to the job

| Job | Cloudflare starting point |
| --- | --- |
| Query receipts across projects with transactions and indexes | **D1** for shared relational records. Read its consistency contract before enabling read replicas. |
| Coordinate a single job or room | **SQLite-backed Durable Object** for state scoped to one object. Pick an ID that matches the entity that must coordinate. |
| Retry and batch background events | **Queues** delivers at least once. Use a stable event ID and let the consumer recognise duplicates. |
| Retain large originals and generated files | **R2** for object bytes. Keep keys, digests, ownership and visibility in the application’s authoritative records. |
| Serve read-heavy configuration | **Workers KV** where delayed updates are acceptable. Keep immediate permission decisions on the authoritative path. |
| Investigate telemetry | **Analytics Engine or Pipelines** where available, with a retention policy that fits the data. Keep operational receipts queryable in their owning application. |

App Composer’s [Worker configuration](https://github.com/loftwah/app-composer/blob/fc87f128fd12a274db662e32a150b7aab3c73a0b/cloudflare.config.ts#L53-L55) declares D1 for its application data, R2 for media and KV for sessions. Its [workflow migration](https://github.com/loftwah/app-composer/blob/fc87f128fd12a274db662e32a150b7aab3c73a0b/migrations/0012_workflows.sql) stores durable run records. The [consumer](https://github.com/loftwah/app-composer/blob/fc87f128fd12a274db662e32a150b7aab3c73a0b/src/lib/workflows.ts#L364-L400) checks for an existing run by workspace, recipe, event, account and environment. Queues, Durable Objects and telemetry services in the table are design options. [Cloudflare storage selection](https://developers.cloudflare.com/workers/platform/storage-options/) · [D1 read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/) · [Queue delivery guarantees](https://developers.cloudflare.com/queues/reference/delivery-guarantees/)

## Try an interrupted delivery twice

Here is a local SQLite example. Copy it into a shell with `sqlite3` installed. The two inserts model delivery of the same event after an interruption.

<pre><code>sqlite3 :memory: &lt;&lt;'SQL'
CREATE TABLE receipts (
  job_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  artifact_key TEXT NOT NULL,
  PRIMARY KEY (job_id, event_id)
);
INSERT INTO receipts VALUES ('job-42', 'completed-1', 'job-42/result.webp')
  ON CONFLICT (job_id, event_id) DO NOTHING;
INSERT INTO receipts VALUES ('job-42', 'completed-1', 'job-42/result.webp')
  ON CONFLICT (job_id, event_id) DO NOTHING;
SELECT job_id, count(*) FROM receipts GROUP BY job_id;
SQL
</code></pre>

The result is `job-42|1`. In a real consumer, derive IDs from the authorised project and job, compare the artifact key and digest on a duplicate, and acknowledge delivery after committing the receipt. An R2 upload and a SQL transaction can fail independently. Use an immutable object key, then reconcile unreferenced objects after the retry window. Retain deduplication records for as long as the event can be replayed and apply the source’s deletion and visibility policy before serving the file.

## What if the same ID turns up with a different file?

<a href="/articles/receipt-replay.sql" download="receipt-replay.sql">Download the four-delivery SQLite example</a>. Save it as `receipt-replay.sql`, then run this command from the same folder.

<pre><code>sqlite3 :memory: &lt; receipt-replay.sql</code></pre>

The first delivery saves a receipt for North. The second repeats it. The third claims the file has changed. The fourth uses the same job and event IDs in South, a different project.

<pre><code>1|north|job-42|saved|A
2|north|job-42|retry|A
3|north|job-42|conflict|A
4|south|job-42|saved|C</code></pre>

The last column shows the retained file digest, shortened to a letter for this exercise. Change the third delivery’s digest from `B` to `A` and run it again. The conflict becomes a retry. Change only its file path and you have a conflict again.

## Where would an agent resume?

Suppose an agent renders a preview, then exports a full-size image. This is a design example. Record each verified output’s R2 key and digest with its receipt and advance the job checkpoint in the same database transaction. On restart, check the project’s current permissions and resume at the first unfinished step. A late preview must never move a completed export backwards. Hold conflicting deliveries for review.

Batch progress events such as frame counts separately for analytics. For example, discard raw counts after 24 hours and keep a minimal receipt for a seven-day retry window. Reject older events. Apply the source’s deletion rules to files, references and reports, even when that shortens the window.

Would batching make the export faster? The [optional comparison plan](https://github.com/loftwah/app-composer/blob/main/docs/evaluations/storage-receipts.md) measures the time to a confirmed receipt across D1, SQLite-backed Durable Objects and queue delivery. The local replay only checks correctness.
