# Can a green workshop check miss a lost draft?

[DELIVERY-CAPACITY-01](https://github.com/loftwah/app-composer/issues/2385) replays two real releases. The original script played Arcade Wars, exported an image, made a budget, submitted a brief and loaded its spec in Init. That sequence never reloaded the edited project or checked where the last keyboard action left focus.

## Run the saved checks

```sh
node benchmarks/runner.mjs --suite DELIVERY-CAPACITY-01
```

The suite compares [five fictional webhook inputs](events.json) against fixed totals, then checks the retained [paired observations](paired.json). Counting every row matched three totals. Counting each event ID once across all tenants also matched three, on different cases. Including tenant and event ID matched all five. Each repeated event carries the same amount. No rule for conflicting payloads was tested.

## Repeat the browser comparison

Use Node 26.14.0, pnpm 12.25.1, Chrome, Playwright and its matching WebKit. Set `PLAYWRIGHT_MODULE` and `WEBKIT_PATH` if the local browser helper cannot find them. Run from a checkout with full history. The commands below use two new folders under one temporary directory. Keep each folder until the comparison finishes.

```sh
study=$(mktemp -d)
git worktree add --detach "$study/before" 7c00aff209d2395ad2e56168dfcdb5ea24c70ead
git worktree add --detach "$study/after" 337452e7790447ddc488c66c2d81a5f5246db313
for folder in before after; do
  port=4592
  if [ "$folder" = after ]; then port=4593; fi
  (cd "$study/$folder" &&
    pnpm install --frozen-lockfile &&
    node scripts/identity.mjs &&
    node scripts/stack-status.mjs &&
    node scripts/package-downloads.mjs &&
    pnpm exec astro dev --host 127.0.0.1 --port "$port" &&
    curl -fsS "http://127.0.0.1:$port/play" >/dev/null)
done
node benchmarks/delivery-capacity/replay.mjs "$study/before" > "$study/replay.json"
for folder in before after; do
  (cd "$study/$folder" && pnpm exec astro dev stop)
  git worktree remove "$study/$folder"
done
```

Inspect the JSON even when a run exits nonzero. An interrupted navigation or failed baseline command is blocked. It cannot count as successful defect detection. Each attempt uses its own browser profiles. The same pinned baseline script runs against each server, followed by a separate browser process using the [handoff](handoff.md). The script checks both local build identities before using their results.

## 20 December 2026 · first comparison

The original script accepted both builds. The added checks rejected the earlier one. On both attempts that build replaced “Late shift book swap” with “Offcut Exchange” after reload. The final token left focus on the document body or a button without the lesson and receipt description. The repaired build reopened the exact edited brief and focused the described heading twice.

| Build | Arm | Original test, ms | Evidence probe, ms | Decision |
| --- | --- | ---: | ---: | --- |
| 7c00aff2 | A | 20,672 | 2,042 | Incorrectly accepted |
| 7c00aff2 | B | 18,745 | 1,852 | Correctly refused |
| 337452e7 | B | 10,871 | 752 | Correctly accepted |
| 337452e7 | A | 8,205 | 745 | Correctly accepted |

Each arm had one independently checked, correctly accepted build in two attempts. A missed two defects in one build. B missed neither. Neither rejected the working build. The repeated evidence probe was scored after A’s decision and included in B’s decision. The four measured executions totalled 63.884 seconds including the scoring probes. There were no blocked runs, retries, human actions, clarifications or overrides during execution. Each arm used zero observed human active or senior review minutes for one accepted outcome. A rate of outcomes per human hour is undefined here.

The processes used local Chrome, WebKit 27.2 for the extra probe, Playwright 1.67.0-alpha-2026-12-17 and Node 26.14.0. Across all four executions, direct incremental charges were USD 0. No model calls, hosted builds, paid services or Workers AI tokens were required for replay. Machine power, earlier engineering or owner time, and the cost of preparing the experiment are unmetered. These figures exclude server startup and cannot support a claim about total project cost. The two release revisions already existed. This exercise introduced no change to rollout policy, no new release and no owner satisfaction rating.

**Decision.** Retain the reload and keyboard checks in the [existing workshop test](../../tests/workshop-play.browser.mjs). Include an observable counterexample when work passes between reviewers. The extra probe took 0.745–2.042 seconds on this machine. Warmup, release order and different workloads confound any broader latency comparison. These are historical regression checks with known failures, not independent samples of author performance.

Separate reviewer models, retrieval of past corrections, the external trial and creative quality cases have not run. For Media Studio a similar comparison could check that an exported edit survives reopening. For Academy and Woodhouse it could check the retained evidence behind a worked example. None would establish that an audience found the work useful without independent feedback.
