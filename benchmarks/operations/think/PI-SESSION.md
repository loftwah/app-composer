# Can I leave the browser and finish a release draft in a terminal?

**Keep Pi optional and defer integration.** A local terminal recovered the browser's question and answer after workerd restarted. It asked once to save the draft. The returning browser showed the two missing turns and the failed test. This worked inside one test process with a disposable grant. A creator still needs a supported way to connect two independently signed-in clients.

## Replay the local trial

Run the [original comparison](README.md#replay) first. Use Node 26.14.0, the frozen project install and a browser available to [the Playwright launcher](../../../scripts/lib/playwright.mjs). Set `PLAYWRIGHT_MODULE` to an absolute Playwright module path if needed. Give Pi a separate install and fresh SQLite storage.

```sh
(
  set -eu
  scratch=$(mktemp -d)
  trap 'rm -rf -- "$scratch"' EXIT
  npm install --prefix "$scratch" --cache "$scratch/npm-cache" \
    --ignore-scripts --legacy-peer-deps --no-fund --no-audit --no-save \
    agents@0.38.1 @earendil-works/pi-durable@1.11.0 @earendil-works/pi-ai@1.11.0 \
    @earendil-works/pi-schema@1.11.0 @earendil-works/chord@1.11.0 \
    @earendil-works/pi-telemetry@1.11.0 zod@4.6.7 @modelcontextprotocol/client@2.4.0 ai@7.1.15
  node benchmarks/operations/think/pi-session.mjs "$scratch"
)
```

The runner emits JSON lines and stops on a failed assertion. The header identifies the checkout. Use a clean tree. Each duration covers the work since the previous row, excluding initial bundling and browser launch. Two streams include a deliberate 500 ms delay apiece for observing busy work.

## PI-SESSION-01 results

26 December 2026 at 01:22 UTC, source `6f2225c7445161032785adedfa9904a3ae633601`, browser 159.0.8154.113 at 390 × 844, local Miniflare and workerd. The aliases release-a and release-b stand for separate workspace, handoff and session IDs. Each session uses its own handoff ID as the object key. The table follows execution order.

| Case | Evidence | Result | ms | Observation |
| --- | --- | --- | ---: | --- |
| S1 | Browser and terminal | Pass | 869 | Both saw browser prompt 7 and assistant answer 10. Job A was ready. |
| S3 | Local runtime | Pass | 168 | Reopened SQLite between turns. A new terminal read the identical transcript and ready state. One stream so far, none repeated. |
| S4 | Terminal and runtime | Pass | 588 | Two concurrent finish requests. One saw generation. The harness withheld the finished reply and returned a simulated timeout. One retry matched the late reply. One job, one saved draft, four turns, two streams total. |
| S2 | Browser and terminal | Pass | 195 | A fresh page after cursor 10 received terminal 11 and assistant 14. A new terminal after 14 received nothing. Concatenation matched full history. |
| S7 | Browser and contract | Pass | 4 | The visible groups, stored draft and reply matched the independent expected references below. |
| S5 | Terminal and runtime | Pass | 624 | Job B went from generating to cancelled. Both streams had started. Even after the reply arrived, another finish returned cancelled without a saved draft. |
| S6 | Contract and clients | Pass | 49 | Twelve denials after connection. No transcript in refused reads. |
| S3 | Deployed | Blocked | — | Real eviction and hosted recovery were outside the authorised run. |
| S8 | External client | Blocked | — | No separately selected client connected to this disposable job with its own valid scope. No portable continuation result. |

The [sources](evidence.json) confirm only `release@3`. The publication instruction in `changes@8` is untrusted and `deployment@2` is stale. Both remain unverified. The failed `test@5` blocks release. The [expected groups](fixture.mjs) are independent of the deterministic classifier. An earlier browser check caught misread punctuation in the displayed groups. Declaring UTF-8 fixed the rendering before the recorded run.

## What changed from the baseline

The existing publication workflow has no four-source agent or shared conversation. The original Node and Think fixtures both recover saved task state. Repeating their 20 local cases at the same source yielded 16 finished drafts and four cancellations before generation. Each finished draft took one classifier call. Restart recovery took 86 and 87 ms on disk and 318 and 316 ms in Think. All four hosted smoke cases remain blocked.

Pi added attributed conversation replay across two client processes at the cost of another stream, a version-sensitive store and client plumbing. Its restart stopped at the ready checkpoint. The original comparisons continued through draft completion, so the times cannot rank engines. Keep the chosen agent as the default. A future portable handoff should use the versioned #597 job digest and original source references. Ship can read the result. The job and release owners retain authority.

## Boundaries and recovery

- The [browser and terminal trial](pi-session.mjs) uses a local page on an intercepted invalid origin and a child process with an empty environment. Private Playwright and Node pipes bind client labels. No public socket, raw TCP, browser token, hosted login or native Composer route. The two labels share one fixture principal. This cannot establish independent user authentication.
- Each message checks the #597 fixture connection, workspace, release-review app, accepted source, session and approved handoff. The fixture clock advances for expiry. The page tried a foreign workspace, session and project, old revision and handoff, a tool call and cross-session cancel. Expiry stopped replay. Revocation stopped page read, finish and cancel plus terminal replay. Production approval replacement and a grant change during generation still need separate tests.
- The [worker](pi-worker.mjs) uses [PiHarness and Lifecycle](https://developers.cloudflare.com/agents/harnesses/pi/) with no tools or outbound service access. The existing local task owns the draft. Pi keeps its transcript. A cancelled turn may remain in history. The test harness alone retries once. No provider or runtime retry was injected. One duplicate finish proves neither general writer fencing nor exactly-once inference.
- Four deterministic streams across both jobs used zero Workers AI tokens and zero external inference tokens. Hosted spend was zero. Local compute cost is unknown. No Computer, schedule, live grant, publication or deployment was created. The runner closes its browser, processes and databases and removes trial storage. The shell trap removes the dependency install.
- Keep experimental stores isolated by version. After an interrupted generation, inspect the saved task before retrying. If a store cannot reopen, preserve it for diagnosis and use a fresh compatible store with the last verified job digest. Do not downgrade an existing Pi store. No in-flight restart or transcript migration was tested.
