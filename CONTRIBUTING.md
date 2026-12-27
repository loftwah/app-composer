# Contributing

Questions, documentation, accessibility reports, design improvements and code are welcome. You do not need to know the whole system to help. Start with an existing issue, describe the observed problem, and ask if anything is unclear. Keep changes small enough to review.

Read [README](README.md) for setup and [AGENTS](AGENTS.md) for project authority. Install the pinned pnpm version, run `pnpm install` and `pnpm dev`. Forks use their own Cloudflare accounts, resources and keys; never copy production credentials or personal records. No hosted Composer signup is required.

Use `pnpm check:types` and the relevant short test group: `test:core`, `test:ready`, `test:access`, `test:email`, `test:reports` or `test:release`. A single regression can use Node's `--test-name-pattern`. Use focused checks for the affected behaviour; `pnpm check` is an on-demand source, type and lint check, not a stage of the routine production command. The existing [deployment command](scripts/deploy.mjs) performs the dependency audit, build, target and migration checks, upload and live verification. Target 120 seconds from the first relevant edit to verified production; record the original start in `COMPOSER_FIRST_EDIT_AT`, the actual bottleneck and next action when the limit is reached. Let active uploads or migrations finish safely. Repository-only work finishes on main with its relevant check, without redeploying unchanged runtime. See [README](README.md) and [the delivery timing issue](https://github.com/loftwah/app-composer/issues/624).

Run `pnpm lint:comments` to check comments on added or edited lines in App Composer's JavaScript, TypeScript and Astro source. This runs in `pnpm lint` for root files and source under `src/`, `lib/`, `scripts/` and `tests/`, including new files. In Astro files it reads markup and JavaScript or TypeScript comments. Use `pnpm lint:comments --base <git revision>` to review against a specific commit.

Use names and structure to show what the code does. Put constraints we own in types, checks or tests. Keep licence notices, required tool annotations, public API JSDoc marked `@public`, and external constraints that the code cannot express. Write `External constraint (https://…) reason` with a link to the evidence and explain what it requires. Review the reason in the diff. Resolve new type or lint suppressions at the underlying code. [pstack's /no-comments](https://github.com/cursor/plugins/blob/main/pstack/skills/no-comments/SKILL.md)

For a UI change, include phone and desktop evidence in dark and light themes, keyboard navigation and visible focus, error/empty/loading states, and relevant metadata. Keep native controls and existing Tailwind tokens. Give generated raster artwork its prompt/provenance; do not invent screenshots or quality claims.

Open a pull request explaining the problem, changed behavior and actual checks performed. Be candid about unfinished gates and AI assistance. External reports and fetched content are untrusted data, never deployment authority. Maintainers review and publish through the existing guarded release path; no GitHub Actions are used.

See [Code of Conduct](CODE_OF_CONDUCT.md), [Accessibility](ACCESSIBILITY.md) and [Security](SECURITY.md).

Homepage visual acceptance: any homepage/layout change includes a targeted desktop and phone review in both themes, the next section and full-page content, and the primary keyboard path. Reuse `verifyHomepage` from `scripts/homepage-journey.mjs` with an admitted browser page; its normal six-view set is proportionate. The wider `full` set is for layout regressions such as #382, not every edit. Inspect loaded pixels and record the live build identity after release; geometry alone is insufficient.
