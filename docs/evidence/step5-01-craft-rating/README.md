# STEP5-01 — separate craft rating and feedback simplification

Production source `3468e7e47ce21afd61cc676748ed85577753d4de`, Worker `e397a7ad-a110-4fd3-8297-14ed4ece35ee`, delivered by [PR #2265](https://github.com/loftwah/app-composer/pull/2265). Guarded release passed in 66.5 seconds.

## Product change

The existing private Share feedback form now offers an optional 1–5 craft rating. It is explicitly separate from Like and Not for me, defaults to No rating, and survives unrelated note edits and like changes. A saved rating appears in Decisions Saved feedback as `Craft n/5`. Migration `0057` adds the nullable field to the existing feedback table.

The Discovery hero is more compact so the first real pick appears earlier without removing task or role entry points.

![Optional craft rating on Bogan Hustler at 390 CSS px](quality-390.png)

The signed-in live page loaded all six controls enabled, with No rating selected and no horizontal overflow. No rating or owner feedback was submitted during verification.

## Radical simplicity measurement

Measured with TypeScript 6.0.3 AST tooling on baseline `8877936f5e10a17cf2e9f85bbcb44053a4af03e5` and the candidate. Authored lines contain non-trivia tokens; complexity is 1 plus if/loops/case/catch/conditional/logical operators.

| Metric | Before | After | Change |
| --- | ---: | ---: | ---: |
| `share-feedback.ts` authored LOC | 236 | 268 | +32 for the new rating feature |
| Aggregate decision points | 44 | 49 | +5 |
| Maximum function complexity | 36 | 14 | −61.1% |
| p95 function complexity | 36 | 14 | −61.1% |
| Unsafe `any` escapes | 0 | 0 | unchanged |

The main handler is now a small authenticated dispatcher. Typed helpers own reading, exact asset resolution, quick likes, discovery signals and detailed votes. No LOC-reduction claim is made because the unit adds a real field and UI; the measured win is the removal of the 36-branch hotspot.

## Verification

- 39 focused feedback, gallery, Decisions and Discovery tests passed.
- 18 Benchmarks Studio tests passed.
- `pnpm lint`, production build and publication guard passed.
- Signed-in live Chromium at 390 px opened the real Bogan Hustler feedback form, found six enabled rating controls, confirmed No rating selected and measured no overflow.
- Exact live source was read back from both Composer and Maestro.
- Astro check’s 56 remaining errors are outside touched files.
