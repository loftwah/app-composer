import earlier from "../opengame/2026-12-02.json" with { type: "json" };
import later from "../opengame/2026-12-23.json" with { type: "json" };

export const id = "opengame-01";
export const name = "Fighter playtest receipts";
const hash = /^[0-9a-f]{64}$/;
const positive = (n) => Number.isSafeInteger(n) && n > 0;

function policies(pilot) {
  const expected = ["tactical", "shield-bash-only", "idle"];
  return (
    pilot.preset === "quick.full-power" &&
    pilot.seeds.length === 20 &&
    pilot.seeds.every((seed, i) => seed === i + 152) &&
    pilot.runsPerSeedAndPolicy === 2 &&
    pilot.results.length === expected.length &&
    pilot.results.every((row, index) => {
      const { runs } = row;
      const sum = (field) => runs.reduce((total, r) => total + r[field], 0);
      const wins = runs.filter((r) => r.outcome === "playerWon").length;
      return (
        row.policy === expected[index] &&
        runs.length === 20 &&
        new Set(runs.map((r) => r.reportHash)).size === 20 &&
        runs.every(
          (r, i) =>
            r.seed === pilot.seeds[i] &&
            hash.test(r.reportHash) &&
            positive(r.events) &&
            positive(r.ticks) &&
            r.ticks * 50 === r.elapsedMs &&
            ["playerWon", "enemyWon"].includes(r.outcome) &&
            r.timeout === false &&
            Number.isSafeInteger(r.playerCommands) &&
            Number.isSafeInteger(r.playerMoves) &&
            r.playerCommands >= r.playerMoves &&
            r.playerMoves >= 0,
        ) &&
        row.wins === wins &&
        row.losses === 20 - wins &&
        row.timeouts === 0 &&
        row.playerCommands === sum("playerCommands") &&
        row.playerMoves === sum("playerMoves") &&
        row.meanElapsedMs === sum("elapsedMs") / runs.length &&
        (index === 2
          ? row.playerCommands === 0 && row.losses >= 14
          : row.playerMoves > 0)
      );
    }) &&
    pilot.results[0].wins > pilot.results[1].wins
  );
}

function witnesses({ interruption: i, timeout: t }) {
  return (
    i.verified === true &&
    i.interruptedAtMs === 700 &&
    i.originalResolveAtMs === 750 &&
    i.cancelledActionHit === false &&
    hash.test(i.reportHash) &&
    t.timeout === true &&
    t.timeLimitMs === 30000 &&
    t.elapsedMs === t.timeLimitMs &&
    t.remainingHealth.player > 0 &&
    t.remainingHealth.enemy > 0 &&
    hash.test(t.reportHash)
  );
}

export function inspect(first, second) {
  const check = (id, name, pass, detail) => ({
    id,
    name,
    status: pass ? "pass" : "fail",
    detail: pass
      ? detail
      : "The saved observations disagree with the expected exercise.",
  });
  const {
    firstRunTouch: phone,
    quickFightDesktop: desktop,
    sixFighter,
  } = first.rendered;
  const { mobile } = second;
  const [a, b] = [first, second].map((r) => r.pilot.results[0]);
  return [
    check(
      "policies",
      "Compare three ways to play the same 20 seeds",
      first.schema === "fighter-playtest-evidence/v1" &&
        first.benchmarkCase === "OG-01D/Fighter" &&
        second.schema === "fighter-policy-replay/v1" &&
        first.runnerSource === "b704568a0acfe89ad931bfb441364186e3433b09" &&
        second.source === "864b868ebe8c24abc53f4578e77393fa0bf8ede9" &&
        [first, second].every(
          (r) =>
            policies(r.pilot) &&
            JSON.stringify(r.pilot.lineups) ===
              '[["character.viking"],["character.grim-reaper"]]',
        ),
      `Tactical play won ${a.wins}/20 in December’s first run and ${b.wins}/20 in the second. Average combat time changed from ${a.meanElapsedMs / 1000} to ${b.meanElapsedMs / 1000} seconds.`,
    ),
    check(
      "timing",
      "Check interruption and timeout rules",
      [first, second].every((r) => witnesses(r.pilot.witnesses)) &&
        sixFighter.sourceRevision === first.runtimeSource &&
        sixFighter.interruptEvents.filter((e) => e.type === "actionInterrupted")
          .length === 2,
      "The interruption landed 50 ms before the other move. Both fighters still had health at the 30-second limit.",
    ),
    check(
      "rendered",
      "Check the recorded desktop rematch and phone reward",
      first.runtimeSource === "cf35a4ad6cd9cc02943d210853c99ef881b14744" &&
        [phone, desktop].every(
          (r) =>
            r.sourceSha === first.runtimeSource &&
            r.errors.length === 0 &&
            r.httpFailures.length === 0 &&
            positive(r.moves.length) &&
            positive(r.frames.sampleCount) &&
            r.frames.p50Ms > 0 &&
            r.frames.p95Ms >= r.frames.p50Ms,
        ) &&
        desktop.restart === true &&
        phone.persisted === true &&
        phone.firstClearReward === 70 &&
        phone.deltaStamps === 108 &&
        mobile.check === "Quick Fight reached the active arena, paused and returned to review" &&
        mobile.sourceSha === second.source &&
        mobile.pageErrors === 0 &&
        mobile.viewport.width === 390 &&
        mobile.viewport.height === 844,
      "On 2 December, First Run kept the clear after reload. On 23 December, Quick Fight returned to review after pausing.",
    ),
  ];
}
export function run() {
  return inspect(earlier, later);
}
