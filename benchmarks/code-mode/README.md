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
