# Fighter · OG-01D

Run `node benchmarks/runner.mjs --suite OPENGAME-01` offline. The checks read
two saved reports. They do not play the game or call a provider.

The [2 December receipt](https://github.com/loftwah/fighter/issues/433#issuecomment-7336358054)
records the earlier browser and policy checks. The 23 December replay uses
[Fighter 864b868e](https://github.com/loftwah/fighter/tree/864b868ebe8c24abc53f4578e77393fa0bf8ede9).
Both runs used seeds 152–171, twice per policy. Tactical play should beat one
repeated move. Idle play should issue no commands and lose at least 14 fights.

To repeat the policy run in a prepared Fighter checkout, use

```sh
FIGHTER_QUICK_FIGHT_PILOT=1 mise exec -- pnpm exec vitest run src/dev/quick-fight-policy-pilot.test.ts --disableConsoleIntercept --reporter=verbose
```

The JSON line contains the pilot. Compare report hashes **within** a revision.
The win totals held across versions, but the tactical average fell from 17.17
to 16.04 seconds. The phone entry in the later report used the live Quick Fight
smoke script with installed Chrome at 390 × 844. It covered pause and return to
review. The Story reward, rematch and frame observations belong to the earlier
browser session.
