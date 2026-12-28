import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { trial, p, hash, models, arms, verify } from "./decision.mjs";

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => sum(xs) / xs.length;
const score = (pmf) => sum(pmf.map((v, i) => v * (i + 1)));
const round = (x) => Number(x.toFixed(5));
const average = (rows) =>
  rows[0].map((_, i) => mean(rows.map((row) => row[i])));
const tv = (a, b) => sum(a.map((v, i) => Math.abs(v - b[i]))) / 2;
const keys = Object.keys(p.concepts);
function dist(x) {
  assert.equal(x.length, 5);
  assert(x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
  assert(Math.abs(sum(x) - 1) < 0.00001);
  return x;
}
// Temperature 1 and epsilon 0. A flat set supplies no ordering evidence.
export function anchor(cosines) {
  assert.equal(cosines.length, 5);
  assert(cosines.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.000001));
  const shifted = cosines.map((v) => (v - Math.min(...cosines)) / 2);
  const total = sum(shifted);
  return total === 0 ? null : dist(shifted.map((v) => v / total));
}
export function rate(rows) {
  const ids = new Set();
  const rated = rows.map((row) => {
    const { card, job, context, repeat, control } = row;
    const id = [card, job, context, control, repeat].join("/");
    assert(!ids.has(id));
    ids.add(id);
    assert(keys.includes(card) && [0, 1].includes(repeat));
    assert(
      Number.isInteger(job) &&
        p.jobs[job] &&
        Number.isInteger(context) &&
        p.contexts[context],
    );
    assert(
      control === "base" ||
        (Object.hasOwn(p.controls, control) && job === 0 && context === 0),
    );
    assert.equal(typeof row.reaction, "string");
    assert(["stop", "length"].includes(row.finish));
    assert(Number.isFinite(row.ms) && row.ms > 0);
    for (const n of [row.input, row.generated, row.direct.tokens])
      assert(Number.isSafeInteger(n) && n > 0);
    assert(row.generated <= 36);
    const sets = row.cosine?.map(anchor);
    if (row.reaction) {
      assert.equal(sets.length, 2);
      dist(row.judge.pmf);
    } else assert(!row.judge && !sets);
    return {
      ...row,
      directP: dist(row.direct.pmf),
      judgeP: row.judge?.pmf,
      first: sets?.[0],
      second: sets?.[1],
      SSR: sets?.every(Boolean) ? average(sets) : null,
    };
  });
  assert.equal(
    ids.size,
    keys.length *
      (p.jobs.length * p.contexts.length + Object.keys(p.controls).length) *
      p.repeats,
  );
  return rated;
}
function describe(rows, method) {
  const byCard = Object.fromEntries(
    keys.map((card) => {
      const answers = rows
        .filter((r) => r.card === card && r[method])
        .map((r) => r[method]);
      if (!answers.length) return [card, null];
      const pmf = average(answers);
      return [
        card,
        { n: answers.length, expected: round(score(pmf)), pmf: pmf.map(round) },
      ];
    }),
  );
  const ranked = keys
    .filter((k) => byCard[k])
    .sort((a, b) => byCard[b].expected - byCard[a].expected);
  const winner =
    ranked.length === keys.length &&
    byCard[ranked[0]].expected > byCard[ranked[1]].expected
      ? ranked[0]
      : null;
  return { winner, byCard };
}
export function compare() {
  const rows = rate(trial.rows);
  const base = rows.filter((r) => r.control === "base");
  const pairs = base
    .filter((r) => !r.repeat)
    .map((r) => [
      r,
      base.find(
        (t) =>
          t.repeat &&
          t.card === r.card &&
          t.job === r.job &&
          t.context === r.context,
      ),
    ]);
  const methods = {};
  for (const method of ["directP", "judgeP", "SSR", "first", "second"]) {
    const repeats = [0, 1].map((n) =>
      describe(
        base.filter((r) => r.repeat === n),
        method,
      ),
    );
    const distances = pairs
      .filter((pair) => pair.every((r) => r[method]))
      .map(([a, b]) => tv(a[method], b[method]));
    methods[method] = {
      repeats,
      paired: distances.length,
      meanTotalVariation: distances.length ? round(mean(distances)) : null,
      all: describe(base, method),
      finishedOnly: [0, 1].map((n) =>
        describe(
          base.filter((r) => r.repeat === n && r.finish === "stop"),
          method,
        ),
      ),
      controls: Object.fromEntries(
        ["base", ...Object.keys(p.controls)].map((control) => [
          control,
          describe(
            rows.filter((r) => r.control === control && !r.job && !r.context),
            method,
          ),
        ]),
      ),
    };
  }
  const failures = [];
  const complete = base.filter(
    (r) => r.SSR && r.judgeP && r.finish === "stop",
  ).length;
  if (complete / base.length < 0.9)
    failures.push("fewer than 90% complete scored reactions");
  for (const [method, result] of Object.entries(methods)) {
    const [a, b] = result.repeats.map((r) => r.winner);
    if (!a || !b || a !== b) failures.push(method + " lacks a stable winner");
    if ([a, b, result.all.winner].includes("A"))
      failures.push(method + " puts weak control first");
  }
  return {
    methods,
    base: base.length,
    complete,
    truncated: base.filter((r) => r.finish === "length").length,
    failures,
    local: {
      seconds: trial.seconds,
      cells: rows.length,
      generated: sum(rows.map((r) => r.generated)),
      input: sum(
        rows.map((r) => r.input + r.direct.tokens + (r.judge?.tokens ?? 0)),
      ),
      meanDigitMass: {
        direct: round(mean(base.map((r) => r.direct.mass))),
        judge: round(
          mean(base.filter((r) => r.judge).map((r) => r.judge.mass)),
        ),
      },
    },
    status: "Not validated",
    humanPreferences: null,
    behaviour: null,
    conversions: null,
    purchases: null,
    costPerUsefulDecision: null,
  };
}
export function decisionRuns() {
  const bytes = readFileSync(new URL("decision.json", import.meta.url));
  assert.equal(
    hash(bytes),
    "1225b635994ef95ab7e8a43500f793a7083577aedd3c3ea4879372857944638d",
  );
  const results = JSON.parse(bytes);
  assert.deepEqual(
    results.map((r) => [r.model, r.arm, r.order]),
    models.flatMap((model) =>
      arms.flatMap((arm) =>
        ["original", "reverse"].map((order) => [model, arm, order]),
      ),
    ),
  );
  return results.map((r) => {
    verify(r);
    const rate = r.model === "clef-flash" ? 3455 : 21818;
    return {
      model: r.model,
      arm: r.arm,
      order: r.order,
      preference: r.answers.preference.choice,
      tokens: r.tokens,
      estimatedNeurons: (r.tokens * rate) / 1e6,
      ms: r.ms,
      abstentions: Object.values(r.answers).filter(
        (a) => a.choice === "unknown",
      ).length,
    };
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(
    JSON.stringify({ ...compare(), challengers: decisionRuns() }, null, 2),
  );
