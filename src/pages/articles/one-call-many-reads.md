---
layout: "../../layouts/Article.astro"
title: "One call, two reads. Did the agent finish sooner?"
description: "Replay four OpenCode sessions reading the same App Composer catalogue. See which documents each agent opened, how long it took and where a tool call went wrong."
cover: "/articles/tool-call-race/cover.jpg"
coverAlt: "One call, two reads. A line from manifest.json branches to qa.md and programmer.md."
coverCaption: "The first native Code Mode run read the manifest, then opened both role documents inside its second execute call."
published: "2026-12-01"
readerStart:
  overview:
    summary: "Four runs found the right fields. The fastest added formatting that made its answer unusable by a plain JSON parser."
    label: "Replay the four attempts"
    href: "/benchmarks/tool-call-race"
  developer:
    summary: "OpenCode 2.3.2 ran the same read-only MCP task in direct and native Code Mode. Both outputs and underlying document reads were checked."
    label: "Inspect the run receipts"
    href: "https://github.com/loftwah/app-composer/blob/main/benchmarks/code-mode/pilot.json"
  prompt: |
    Inspect the public Code Mode experiment at https://github.com/loftwah/app-composer/tree/main/benchmarks/code-mode. Use the recorded pilot.json first. For each attempt, count the outer tool calls, actual catalogue reads and emitted model steps. Check the answer against the role pack documents and explain one difference between the two native attempts. Reading the receipts needs no model account or paid call.
---

The fastest run finished in 20.95 seconds. Then its answer failed the next line of code: `JSON.parse(answer)`.

We gave OpenCode a small job from App Composer. Our public catalogue contains instructions for roles including QA and programmer. Each document says what to hand back at the end of a job. Find the shortest and longest role IDs at version 1.0.0, open those documents and report the first and last field under **Output**. The manifest tells the agent which documents it needs. [Open the catalogue](https://composer.loftwah.com/roles/v1/manifest.json).

The two answers were **QA:** Verdict → Release blocker, and **programmer:** Reproduction → Reviewer. You can check the documents yourself. [QA pack](/roles/v1/qa.md) · [Programmer pack](/roles/v1/programmer.md)

## Watch what the agent actually opened

In direct mode, the model names the document-reading tool on each call. In native Code Mode, the model can write a short program that invokes the same tool several times. Here is the entire second program from the first native run.

```js
const [qa, prog] = await Promise.all([
  tools.publicsite.read_page({ url: "/roles/v1/qa.md" }),
  tools.publicsite.read_page({ url: "/roles/v1/programmer.md" })
]);
return { qa, prog };
```

One call appeared in the outer trace. The catalogue server recorded two reads. The server handled them sequentially, and the program returned both full documents. A program that extracted only the four labels could have returned less text. We did not measure that version. [Step through the tool-call replay](/benchmarks/tool-call-race).

## Four attempts, one dependency

| Run order | Mode | Elapsed | Outer calls | Catalogue reads | Recorded model steps |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Direct | 49.69 s | 4 | 4 | 3 |
| 2 | Native Code Mode | 22.74 s | 2 | 3 | 3 |
| 3 | Native Code Mode | 32.37 s | 3 | 3 | 4 |
| 4 | Direct | 20.95 s | 3 | 3 | 3 |

The prompt asked for a bare JSON array. In the fourth run, the model wrapped the right answer in a Markdown code fence. A person could read it; a program expecting JSON had to strip the fence first. In a separate raw-output check, three of the four answers parsed directly.

The first direct run also opened the architect pack. It still returned the correct two answers. In the second native run, the model tried to call the namespace itself. That attempt returned an error and read zero documents. It recovered through two calls to `execute`. This is the run to watch if you want to understand why the outer call count alone tells you so little. [Run receipts](https://github.com/loftwah/app-composer/blob/main/benchmarks/code-mode/pilot.json).

## Would we switch?

For this catalogue task, I’d keep direct tools as the default. Across two runs per mode, median elapsed time was 35.32 seconds direct and 27.55 seconds native, about 22% lower. The predeclared threshold was 25%. Median reported uncached input rose from 11,425 to 12,179.5 tokens. The alternative threshold was a 20% reduction. One native run also failed the strict check that every outer invocation used its assigned tool. [Original experiment and thresholds](https://github.com/loftwah/app-composer/issues/1535).

The next experiment I’d run is a larger catalogue with short answers scattered across long documents. Let the program extract the fields before returning anything to the model. That tests a reason to use Code Mode that this particular program left on the table.

## Reproduce the comparison

Start with the recorded JSON. It includes the prompt, model, per-document hashes, outer invocation inputs, tool timings, server reads and answer checks. The four runs used OpenCode 2.3.2 and `opencode-go/beam-free` in direct/native/native/direct order. Both arms read the same frozen public files through a loopback server. The fixture allowed up to six reads and two minutes per session. The recorded step costs were zero. An independent invoice was unavailable. [Reproduction files](https://github.com/loftwah/app-composer/tree/main/benchmarks/code-mode).

This pilot measured a local MCP inside OpenCode. Cloudflare’s Code Mode runs generated code in a different execution environment. Comparing that backend, remote latency, mutations or recovery after an external write would require a separate experiment. [OpenCode tools](https://opencode.ai/docs/tools/) · [Cloudflare Code Mode](https://developers.cloudflare.com/agents/tools/codemode/how-it-works/).
