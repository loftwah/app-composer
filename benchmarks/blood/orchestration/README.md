# Who runs the render check?

**Keep direct TypeScript for this job.** Both paths found the same 886 failed renders in 32,768 generated rows. The largest practical change was keeping one SSH session open. On that session Effect saved 19 ms at the median (3.7%). The ranges overlap. Neither a 20% latency improvement nor a recovery advantage emerged for Effect.

| Connection | TypeScript round trip, ms | Effect round trip, ms |
| --- | ---: | ---: |
| Fresh per job | 9,708 (9,543–31,881) | 9,395 (9,287–17,776) |
| Reused | 515 (509–538) | 496 (476–570) |

Each cell gives median and range across three successful analyses, including the first call. Each job starts a new Linux child. Cold means a new SSH connection on an existing Computer, with no attempt to flush the OS cache. Warm setup took 9,700 ms once. Timings include MCP submission, claim, execution, persistence and a repeat read. They exclude the final refused claim. The [browser jobs](proof/ui-app4.json) took 31.9 and 17.8 seconds from MCP pickup. Both [returned the count](proof/render-check.png) on resubmission. Other builds and measurements shared the host, and the two matrices briefly overlapped. Treat the spread as exploratory.

The fresh pairs come from the first browser run, the first pair of the [cold matrix](proof/matrix-test4.json) and a [second browser run](proof/ui-app5.json). A local HTML edit rebuilt the dev Worker during the cold matrix. The client lost its MCP session after 11 saved jobs and received HTTP 404 at teardown. The unpaired 9,979 ms Effect result stays in the raw file. After reload, both new IDs succeeded. The [warm matrix](proof/matrix-warm1.json) completed all 14 jobs.

The warm native step took 5.34 ms (4.74–5.38) for direct and 5.05 ms (4.98–6.82) for Effect. Linux child peak RSS reached 20,404 and 20,400 KiB respectively. Each fresh Python supervisor measures its child including process launch and the output check. This excludes Worker and agent memory. The job history matches [BLOOD-01](../media/compare.py) byte for byte. The supervisor checks every returned ID in order, then the runner checks the digest and count.

In [runner.ts](source/runner.ts.in), direct uses 11 lines for control flow and Effect uses 15. Both share the same operations. The template already installs Effect and the combined harness imports it once outside the timer. A standalone direct runner can drop the import. Effect adds generator syntax, promise adapters and a typed timeout. Both deliberately save the same small trace. Both collapse an unexpected connection error to `failed`. Neither trace diagnoses an SSH stall by itself.

Four earlier attempts stopped after 65 seconds each on the first direct job. [The first](proof/ui-app1.json) piped the script through stdin. The [next](proof/matrix-test2.json) [three](proof/ui-app2.json) [attempts](proof/ui-app3.json) passed fixed code as an argument and repeatedly saw the Computer starting. Raising the CLI deadline to 180 seconds allowed the comparison to proceed. The failed starts are separate from the controlled child failures and the successful latency samples.

## Where the work happens

```mermaid
flowchart LR
  UI[Oyster app in browser] -->|analyse| W[Local Oyster Worker and durable storage]
  Agent[Node BYO client] -->|MCP execute via env.APP.analyse| W
  Runner[Local trusted runner] -->|claim and record| W
  Runner -->|fixed job and route allowlist| CLI[Spore CLI]
  CLI -->|Team SSH grant| Host[Linux Computer]
  Host -->|Python fixture and child supervision| Tool[bjq 0.1.2]
```

The Worker stores requests and receipts. Both callers supply the same ID, route and scenario. Only the operator starts the runner, with its own exact list of expected jobs. The signed-in Fungi CLI obtains access to the Team Computer. The app has no Computer credentials or shell input. The BYO client calls the real MCP tool deterministically. There is no model in the measurement.

Keep this dev app isolated on loopback. Hiding dispatch from tool discovery does **not** authenticate it. The experiment checks runner admission, never revokes a Team grant and makes no hosted multi-user or concurrent-claim guarantees. The app and Worker run locally. Only the Linux process runs on the deployed Computer. This keeps the existing app method boundary and leaves the separate Linkarooie deployment in #2389 alone.

## Academy walkthrough

The [terminal recording](proof/replay.cast) replays the saved evidence, including the interrupted run. Play it locally with `asciinema play proof/replay.cast`. The [browser check](proof/browser.js.in) uses the Playwright page fixture. The matching app frame, diagram and recording are available for a Share demonstration. No Team URL, identity or session belongs in the demonstration.

1. Replay the saved receipts from this directory with `node verify.mjs`. Look for the denied route. It must stop before SSH. Compare that trace to a cancelled child and then a successful request with a new ID.
2. For a live trial use Node 26.15.1, npm and an isolated development machine. The template pins create-fungi-app 0.0.437, local Oyster 0.101.3, Agar 0.57.2, MCP client 2.6.0 and Effect 4.0.2 through the lockfile. Stage outside the main project so the two TypeScript configurations and Worker entrypoints stay separate.

```sh
trial=$(mktemp -d)/app
node prepare.mjs "$trial"
cd "$trial"
npm ci --no-audit --no-fund
WRANGLER_SEND_METRICS=false npm run dev -- --port 19625
```

3. In another terminal in that new app directory, run `node trial.mjs precheck gate1`. Both denied requests should pass even without a Computer. Use a fresh alphanumeric prefix of up to ten characters each time.
4. For the full trial, use only an authorised existing x86_64 Team Computer with Python 3 and a verified BLOOD-01 build. Follow [the media benchmark](../media/README.md) with the matching Blood 0.0.22 compiler and source. Place the release binary at `/workspace/finish50-2394/bin/bjq` and create an empty `/workspace/finish50-2395` on that host. Pin the trusted build SHA-256 before running. The measured Debian 13 build used Clang 19.1.7 and produced `37265244d2db554339f1df62308386205d9429daed4be7f0a964442767083ce2`.
5. Use a local executable wrapper like this with @fungi.computer/spore 0.38.7 on PATH. Keep the Team target, session and raw CLI messages private.

```sh
#!/bin/sh
set -eu
test "$1" = ssh
shift
exec fungi computer ssh "${COMPUTER:?}" --fungi-mcp "${TEAM_MCP:?}" "$@"
```

6. Export `OYSTER_RUNNER` as its absolute path, `BJQ_SHA256` as the trusted binary digest and set the two target variables in the operator shell. In the dev app submit `app5-direct-0` with TypeScript and `app5-effect-0` with Effect. Check that both show queued. Run the following from the staged directory. Check both IDs again in the app after the first command.

```sh
node trial.mjs ui app5
node trial.mjs matrix test4
REUSE=1 node trial.mjs matrix warm1
```

7. From this benchmark directory, pass all three files to `node verify.mjs "$trial/ui-app5.json" "$trial/matrix-test4.json" "$trial/matrix-warm1.json"`. Compare the receipts. A missing executable uses a fixed absent path. Timeout leaves stdin open for 50 ms before killing the child. Cancellation terminates a waiting child immediately. Both require a reaped process with a signal exit. These injections test the Linux boundary. They do not benchmark user cancellation latency or Effect fibre interruption. Replaying the same job reads its saved result and a second claim must fail. A changed ID permits recovery. A crashed runner between claim and save would need separate lease recovery before production use.
