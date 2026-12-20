# Two smaller decision trees

20 December 2026 · [Experiment](https://github.com/loftwah/app-composer/issues/2259) · [Function counts and findings](results.json)

| Authored file | Lines | Decisions | p95 / max paths | Gzip bytes | Lint findings |
| --- | ---: | ---: | --- | ---: | ---: |
| [Share agenda before](https://github.com/loftwah/app-composer/blob/91708e93/src/lib/share-calendar-agenda.ts) | 66 | 7 | 6 / 6 | 817 | 0 |
| [Share after](https://github.com/loftwah/app-composer/blob/296d7ef0/src/lib/share-calendar-agenda.ts) | 58 | 5 | 5 / 5 | 742 | 0 |
| [Hello navigation before](https://github.com/loftwah/app-composer-hello/blob/d2d3e0ee/src/browser/navigation.ts) | 228 | 54 | 17 / 17 | 2374 | 14 |
| [Hello after](https://github.com/loftwah/app-composer-hello/blob/96b839a2/src/browser/navigation.ts) | 227 | 50 | 12 / 13 | 2487 | 2 |

The 50% reduction target missed on both. The agenda lost 12% of authored lines and 29% of decisions. Hello lost one line and four decisions. Protecting partially loaded controls added 113 compressed bytes. These are isolated transpiled files. Neither measurement isolates a network or latency effect.

## What stayed and why

1. Hello's browser entry point had twelve assertions about controls and two functions over ten paths. The preview and build checks could fail together. Narrow the controls once and let build verification keep working if Undo is missing. The remaining two complexity warnings concern real interaction paths. Keep them for now. Preserve local storage fallback, history, input restoration and the independent mini-app release.
2. The Share editor filters items by visibility before asking the agenda to group them. Use the existing date converter to exclude invalid timestamps. A stable sort preserves input order when timestamps match. Retain the original instant because two times can both read 2 am in Melbourne. Keep the month grid, approval logic and delivery scheduling separate. The agenda cannot publish a draft.
3. Keep the registry and standalone revision pins to distinguish independent deployments. Preserve the provider inventory's read flags, typed grant boundary, approval snapshots and retry records. A missing provider response and a known empty result require different decisions. The [Guestbook lost-reply test](../../../docs/research/2026-12-20/two-team.md) shows what would be at risk.

Each comparison covers one file throughout. The agenda exports two functions and imports the same calendar module. Hello has no module exports or runtime imports. No new runtime dependencies, configuration, database changes, grants, MCP interfaces or provider calls. The main test and release paths stayed in place. Share passed 27 tests before and 28 after, including a new test for equal and repeated local times. Composer production b3339e90 contains the change. Hello 96b839a2 passed 66 tests. [The live app](https://ready.loftwah.com) retained the draft across failure, mismatch and retry on Chromium at 320 and 1440 and WebKit at 390. Browser emulation only.

## Repeat with existing tools

From the repository root, pass the path to a prepared tool checkout and the independent Hello clone with both revisions. The tool checkout used ESLint 9.39.5 and @typescript-eslint/parser and eslint-plugin 8.65.0 from its npm lock. Composer supplied TypeScript 6.0.3 and Node 26.14.0. The first path must contain trusted installed code. The script installs nothing.

```sh
node benchmarks/operations/simplicity/measure.mjs ../loftwahfm ../app-composer-hello
node --test tests/share-creative-workflows.test.mjs tests/share-calendar.test.mjs
```

ESLint classic complexity at zero enumerates every function and callback. Subtract one per function to count decisions. Use nearest-rank p95. Count nonblank lines excluding line comments in these four files. Tests and emitted assets are outside the count. The five advisory rules cover explicit any, non-null assertions, complexity above ten, nesting above three and more than four parameters.

The four authored examples are a smoke test. Lint rejected both unchecked escapes and missed the incomplete state handler. Strict TypeScript caught the missing return with diagnostic 2366 and accepted the completed switch. Both accepted the ordinary case. Together they flagged three of three seeded defects with zero false positives on one control. The examples lack independent labelling. Timings include compiler setup per snippet and exclude installation. No general precision or comparative speed claim.

Keep the strict checks on owned source and use the two escape rules for review. Retain the [existing Oxlint pilot](../../../docs/engineering-baseline.md) as a separate measurement. No project-wide ESLint, Knip or experimental plug-in rollout. A full type-aware comparison would need real entry points for the generated Workers and Astro projects. Never infer dead code from a missing configuration.
