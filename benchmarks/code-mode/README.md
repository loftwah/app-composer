# Can a coding agent batch a dependent lookup?

An agent had to find two roles by inspecting Composer’s manifest, then open their documents and report the first and last fields under **Output**. We ran the same prompt four times in direct, native, native, direct order. The task used the existing public-site MCP reader and seven frozen public files. [Timed receipts and exact prompt](pilot.json) · [Owning experiment](https://github.com/loftwah/app-composer/issues/1535)

| Attempt | Tool exposure | Elapsed | Model steps | Outer attempts | MCP reads | Uncached input | Correct fields |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | Direct | 49.692 s | 3 | 4 | 4 | 12,669 | Yes |
| 2 | Native | 22.735 s | 3 | 2 | 3 | 11,179 | Yes |
| 3 | Native | 32.370 s | 4 | 3 | 3 | 13,180 | Yes |
| 4 | Direct | 20.951 s | 3 | 3 | 3 | 10,181 | Yes |

Every answer contained the correct roles and fields. Three answers could also be parsed directly as the requested JSON array. Attempt 4 enclosed it in Markdown code fences, so a consumer using plain JSON parsing would reject the fastest response. Both checks are retained per trial.

Both native runs issued one execute call for the manifest and another with `Promise.all` for the two documents. Attempt 3 first called a tool named `publicsite` and got an error before any MCP read. Its subsequent execute calls completed the task. The strict outer-mode check records that extra attempt. Attempt 1 requested an additional architect document. The direct model could also issue multiple calls in a single step. The existing MCP server handled its reader calls sequentially.

The direct median was 35.322 seconds and the native median was 27.553 seconds. Native was 22.0% faster on that measure, below the proposed 25% threshold. Median uncached input rose 6.6% in native mode. Counting cached input separately and then adding it also produces an increase, from 11,745 to 12,723.5 median input tokens. The 20% input-reduction threshold was also missed. The fastest individual run used direct calls. These four observations support retaining the direct baseline for this workload. More varied tasks and repeated trials would be needed to estimate a general effect.

## Reproduce the workload

The observed CLI was OpenCode v2.3.2 for Apple silicon, SHA-256 `5d916f092cd9f479ad9a07b8861131385473e5e6eeba16339a5422802264176a`. Node was v26.13.1. The public role files came from Composer revision `06ab1a89e6f22a37902cb77937193b81169a6944`. Every document’s SHA-256 is in the receipt. The models list advertised `opencode-go/beam-free` on the existing signed-in Console route. Go described Beam Free as free on 1 December 2026. Verify its current availability and terms before repeating. Every captured model step reported cost 0. We did not observe an invoice or the underlying model weights. [OpenCode Go model terms](https://opencode.ai/docs/console/go/)

Set `OPENCODE_CLI` to the path of the reviewed binary. In this repository, run the following with a fresh output path.

```sh
node benchmarks/code-mode/run.mjs output/code-mode-replay.json
```

The runner binds a static GET-only fixture to an ephemeral loopback port. It serves the public role manifest and six named role packs from memory. The existing agent-search MCP reads pages from that origin, with six requests allowed per run. Each archived CLI session has a 120-second wall-clock limit. No environment API keys are forwarded. The tool policy denies actions by default and permits the public page reader. The native arm also enables `execute` and the server’s Code Mode exposure. The direct arm denies `execute` and sets `codemode: false`. OpenCode documents these controls and the enforcement of nested MCP permissions. The four traces contain the named catalogue operations and one failed tool-name attempt. Permission-enforcement testing across the full runtime is outside this sample. [OpenCode tools](https://opencode.ai/docs/tools/) · [Permission matching](https://opencode.ai/docs/permissions/)

Every recorded time is an offset from the start of that trial’s CLI subprocess. The MCP aligns its process-relative timestamps to the subprocess start using its monotonic clock’s epoch. A step timestamp marks when OpenCode emitted the step finish. It does not identify the provider’s inference start time. Outer tool attempts, MCP reads and reported model steps are separate counts. Blank end-to-end time attribution includes startup, provider latency and other uninstrumented work. The two samples per mode cannot establish cold-cache speed, a latency percentile or a commercial cost advantage.

## A three-file coding task

Run the offline checks from the Composer repository with a local copy of [Dock Drop at the pinned revision](https://github.com/loftwah/app-composer-dock-drop/tree/c09bc7e7d7faa1f69acad820eefce3b8246bb3f2).

```sh
node benchmarks/code-mode/edit-pilot.mjs check ../app-composer-dock-drop
```

The runner fetches the pinned commit from disk into a temporary bare repository. Each case gets a detached worktree. The requested change replaces “Start stacking” with “Stack the first load” in the initial HTML, game code and smoke assertion. Eleven MCP calls inspect three files, edit them, verify the results, run checks and report the diff. A separate judge compares every byte against the expected substitutions, checks for extra paths and reruns the engine tests and JavaScript syntax checks. The browser smoke script gets a syntax check only. The original checkout stays untouched.

On 20 December 2026 the deterministic run passed both in process and over stdio. The controls denied edits before inspection, rejected invalid requests, refused stale edits and recognised an edit after a lost acknowledgement and reconnect. Expiry, refusal of writes and exhaustion of the 16-call allowance were exercised locally. This is a serial fixture with predefined effects. It does not test concurrent clients or establish the security of a hosted execution service.

The first direct run on OpenCode 2.3.2 stopped after 3.987 seconds. The provider reported a free usage limit before returning a single model step. There were no tool events or file changes. Cost is unknown. We stopped the comparison and retained direct calls as the baseline. No native time or token saving can be estimated. After this attempt the runner gained an extra disposable worktree guard and the stdio check.

### Repeat the model comparison

Check that the pinned model remains available at zero incremental cost and that the account permits this use. The following command starts archived OpenCode sessions and requires a fresh output directory. The CLI digest and model name are pinned in the runner.

```sh
OPENCODE_CLI="$(command -v opencode)" node benchmarks/code-mode/edit-pilot.mjs collect ../app-composer-dock-drop output/dock-comparison
```

The order is direct, native, native, direct. The same prompt and fixture run in each arm. The tool policy permits only the scoped step tool and, in the native arm, execute. Each CLI process gets 120 seconds. A timeout, malformed event stream, missing steps or any step with nonzero or unknown reported cost stops further sessions. The provider controls billing. Checking reported cost after a session cannot enforce a provider spending cap.

Compare median uncached input tokens and wall time only after all four runs pass every check. The proposed threshold is at least 20% lower median input or 25% lower median wall time with no quality, cost or permission regression. Report cache usage separately. Count step finishes, outer tools and underlying actions separately. This task measures orchestration of a prescribed edit. A free-form coding trial would also need to test whether the agent chooses the right edit.
