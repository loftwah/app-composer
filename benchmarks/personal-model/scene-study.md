# How much did scene search find?

Run `scene-20261220` for [#2004](https://github.com/loftwah/app-composer/issues/2004).

Keep keyword search for exact wording and scene FTS for exploratory briefs. Adding local embeddings to both found the complete set of sources just as often as scene FTS. It took about 179 ms at p95, compared with 0.6 ms. The existing writer and indexes are unchanged.

## What the study measured

Before the first search I fixed 30 briefs in six equal groups. Five known passages use the first ten words of a selected source in memory. Twenty new questions cover situations, project precedents, changing preferences and pairs of episodes. Five require abstention, including an ambiguous keyword, a missing subject, an earlier cutoff and two disallowed uses. Each case keeps a grouping, date cutoff, permitted use and required scene and excerpt IDs. One person can feature in several episodes. The private labels are selections from a curated index, with no independent judgement of how well each brief describes its target.

I used the 21 work and creative scenes with 39 source spans. The other 47 scenes could never enter a result. SQLite read the existing indexes in read-only mode. Each retrieved scene links to all its dated source spans. The packet records access and attribution status, preserves earlier evidence and carries forward only explicit supersession links visible by the cutoff. The dated conflict test uses fictional records. No personal judgement was promoted to current policy.

| Method | Recall@5 | All evidence | New questions | Exact | Correct refusals | Total refusals | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Keyword | 56% | 12/25 | 45% | 5/5 | 3/5 | 3 | 1.418 |
| Scene FTS | 78% | 18/25 | 77.5% | 4/5 | 3/5 | 3 | 0.594 |
| Hybrid | 80% | 18/25 | 80% | 4/5 | 3/5 | 3 | 178.996 |
| Reranked | 62% | 14/25 | 62.5% | 3/5 | 4/5 | 9 | 218.960 |

Recall averages the fraction of required scenes found in the first five for each answerable case. Finding one scene of a pair earns half credit. All evidence requires both and every associated source link. The **hand-selected** arm recovered all 25 sets and abstained on all five negatives by construction. It checks the labels and dates. Its 0.007 ms p95 excludes human selection. No draft was evaluated.

The keyword comparison applies the installed OR rule to excerpt FTS within the scene snapshot. Scene search reproduces the context branch of the installed scene query. Neither is a measurement of the full archive. Hybrid adds reciprocal rank fusion over the two searches and local all-MiniLM. Reranking uses term coverage and cosine similarity on up to ten candidates. It cut the total number of returned scenes from 132 to 43 but refused five answerable cases. After all methods missed some pairs, a separate one-hop traversal among eligible scene groups still completed just one pair out of five, matching scene FTS.

The predeclared minimum was ten percentage points over scene FTS on the 20 new questions, no exact lookup or refusal regressions and p95 below one second. Hybrid gained 2.5 points, equivalent to finding one more member of a pair. Five cases per group are too few to infer a general improvement. Both embedding arms start a fresh local CPU process per query. Latency includes that start and excludes index construction. The 384-dimensional float32 matrix took 32,256 bytes in RAM and 1.092 seconds to build. Incremental persistent index bytes were zero across all methods. One initial pass produced numerical warnings during matrix multiplication. Two further passes used checked elementwise products with warnings treated as errors. All three produced identical rankings.

## Speaker and date controls

No future or disallowed scene reached any result. Every source in this slice is pending author review. Unknown speaker counts were 131, 130, 132 and 43 returned scenes respectively, counting repeats across cases. All five arms refused attribution on **30 of 30** private packets when asked for a verified speaker. The actual private wrong-speaker rate remains unknown.

The [public control](scene_controls.py) uses paraphrases of four inaugural speeches with documented speakers, dates and links to the archives. Seven questions name a speaker and one leaves the name ambiguous. Before checking the speaker, wrong-speaker candidates for the seven named requests were 2/6 keyword, 2/6 scene, 12/21 hybrid, 2/6 reranked and 0/4 hand-selected. No candidate exceeded its cutoff. Requiring a matching speaker and all the requested topic words gave each method four correct selections, zero wrong speakers and four refusals. The negatives cover two speaker swaps, a future speech and ambiguous attribution. This small metadata check cannot identify the author of a mixed transcript.

## Replay

Use Python 3 with SQLite FTS5, NumPy and the installed llama-embedding executable. Run `python3 -m unittest scene_retrieval_test` here for nine fictional checks. Run `python3 scene_controls.py "$LOCAL_MINILM_GGUF"` for the public challenge using a compatible 384-dimensional model.

The private catalogue retains the frozen cases, model and snapshot digests, run driver, per-case ranks and storage receipts. Within the programme’s storage admission and lock, call `scene_retrieval.run(snapshot, model, frozen, checkpoint)`, then `scene_controls.follow_up(snapshot, frozen, result)`. Both results contain restricted IDs. Keep those with the private inputs. The only shareable results are the reviewed aggregates above.

This trial followed the [bounded storage plan](https://github.com/loftwah/app-composer/issues/2003#issuecomment-7881785615). The final replay measured 65,324 working bytes before sealing. Cache growth and incremental provider cost were zero. No model download, upload, training, production change or authorised attribution resulted.
