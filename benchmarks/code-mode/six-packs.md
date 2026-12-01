# Can a tool return just the fields an agent needs?

## Protocol fixed before the four runs

OpenCode Go Beam Free on the same account, CLI binary and frozen seven-file catalogue used for [the two-pack pilot](README.md). Each fresh archived session gets 120 seconds and seven same-origin GETs. The fixed order is direct, native, native, direct. Each mode receives the identical [prompt and hand-transcribed expected answers](six-packs.mjs). The model discovers the six document IDs from the manifest and extracts two Output labels per pack. The direct surface exposes the public page reader. The native surface exposes it through Code Mode and allows execute. Both have the same underlying read-only authority. No separate paid provider calls or retries of sessions.

Report whether each final answer parses as bare JSON and matches the twelve labels, six IDs, sort order and exact keys. Check for a manifest read first and all six distinct packs with the frozen SHA-256 values. With seven requests allowed, this requires one successful read per file. Inspect unexpected outer calls and errors. Report every run, including failures. The processing measurements are CLI elapsed time, model steps and summed uncached input tokens. Separately report cached reads, HTTP body bytes and the sum of UTF-8 byte lengths of outer tool results only when the CLI emits their string values. This last measure covers emitted result text. Provider messages, billing and exact context packing are unobserved.

Compare the two native observations with the two direct observations on this workload, using the original pilot's descriptive thresholds of 20% lower median uncached input or 25% lower median elapsed time. Compare correctness alongside performance. The earlier task selected two documents and its prompt did not ask for intermediate filtering. Cross-pilot differences cannot isolate the effect of filtering alone.

Run with the exact reviewed OpenCode 2.3.2 binary on the previously qualified account:

```sh
node benchmarks/code-mode/run.mjs output/six-pack-replay.json six-packs
```

## Results

Both direct sessions returned the exact six rows. One native session did so. Its code returned the role documents to the model. The native session that shortened the document text inside the tool returned two incorrect labels. [Recorded prompt, generated code, per-call output sizes and answers](six-pack-pilot.json)

| Trial | Mode | Seconds | Model steps | Outer calls | HTTP reads | Outer result bytes | Uncached input | Cached input read | Correct labels |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | Direct | 22.276 | 3 | 7 | 7 | 58,904 | 18,106 | 320 | 12/12 |
| 2 | Native | 80.861 | 6 | 5 | 7 | 8,884 | 19,698 | 6,656 | 10/12 |
| 3 | Native | 21.364 | 3 | 2 | 7 | 55,229 | 18,698 | 576 | 12/12 |
| 4 | Direct | 18.828 | 3 | 7 | 7 | 58,904 | 18,278 | 320 | 12/12 |

Trial 2 fetched the manifest, then all six documents with `Promise.all`. It sent the model an excerpt ending 500 characters after the first occurrence of “Output” in each document. Replaying those character boundaries against the source shows exactly where two excerpts ended. The architect excerpt stopped during **Reversal**, before **Reviewers**. The programmer excerpt stopped during **Known limits**, before **Reviewer**. Those are the two last labels the answer got wrong. Three further execute calls attempted to read documents after the seven successful GETs had exhausted the budget. The model spent the most time and uncached input on this run despite receiving the fewest result bytes.

Trial 3 fetched all six documents in one execute call after reading the manifest. Its code attached each ID to the corresponding document text and returned the array. It produced the exact answer but did not perform field extraction inside the tool. Each direct trial also used three model steps despite needing seven outer calls.

Every trial read the same 58,388 HTTP body bytes and returned syntactically valid bare JSON. Every outer tool attempt used the allowed mode. No session timed out. Every captured step reported zero cost and zero cache-write tokens. The outer byte column sums the CLI's emitted tool output strings. Each length and hash is captured at event time. These figures do not count complete provider requests or establish invoiced cost.

Median native uncached input was 19,198 tokens versus 18,192 direct, an increase of 5.5%. Median native elapsed time was 51.113 s versus 20.552 s direct, an increase of 148.7%. Neither predeclared reduction threshold was met. On these four runs the model did not demonstrate a correct, compact field extraction inside Code Mode. The result supports keeping direct calls for this six-pack task. It leaves open how a reliably implemented extraction would perform.

Recheck the captured answers against fields independently parsed from the Markdown, verify trace hashes and body sizes, and recompute the table offline:

```sh
node benchmarks/code-mode/verify-six-packs.mjs
```
