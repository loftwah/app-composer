import assert from "node:assert/strict";

const reserve = 10;
const terminal = ["passed", "failed", "cancelled", "refused"];
const same = (a, b) => a.tenant === b.tenant && a.id === b.id;

export function queue({
  width = 2,
  retries = 1,
  cap = 200,
  weighted = true,
} = {}) {
  assert.ok(
    [width, retries, cap].every(Number.isSafeInteger) &&
      width > 0 &&
      retries >= 0 &&
      cap >= 0,
  );
  return {
    width,
    retries,
    cap,
    weighted,
    spent: 0,
    held: 0,
    peak: 0,
    serial: 0,
    jobs: [],
    receipts: [],
  };
}

export function submit(q, { tenant, id, weight = 0 }, at = 0) {
  assert.ok(tenant && id && Number.isSafeInteger(weight));
  if (q.jobs.some((job) => same(job, { tenant, id }))) return false;
  q.jobs.push({
    tenant,
    id,
    weight,
    queued: at,
    attempts: 0,
    state: "waiting",
  });
  return true;
}

export function cancel(q, key) {
  const job = q.jobs.find((j) => same(j, key));
  if (!job || terminal.includes(job.state) || job.cancel) return false;
  if (job.state === "running")
    job.cancel = true; // Hold the reservation until the receipt or expiry.
  else job.state = "cancelled";
  return true;
}

export function claim(q, at) {
  const active = q.jobs.filter((j) => j.state === "running");
  if (active.length >= q.width) return null;
  const ready = q.jobs.filter((j) => j.state === "waiting" && j.queued <= at);
  if (!ready.length) return null;
  if (q.held + q.spent + reserve > q.cap) {
    // An active attempt may still release enough credit.
    if (!active.length) for (const j of ready) j.state = "refused";
    return null;
  }
  const aged = (j) => q.weighted && at - j.queued >= 4;
  ready.sort(
    (a, b) =>
      Number(aged(b)) - Number(aged(a)) ||
      (q.weighted && !aged(a) ? b.weight - a.weight : 0) ||
      a.queued - b.queued,
  );
  const job = ready[0];
  let slot = 0;
  while (active.some((j) => j.lease.slot === slot)) slot++;
  job.state = "running";
  job.attempts++;
  job.first ??= at;
  job.lease = {
    tenant: job.tenant,
    id: job.id,
    token: ++q.serial,
    attempt: job.attempts,
    slot,
    at,
    expires: at + 20,
  };
  q.held += reserve;
  q.peak = Math.max(q.peak, q.held + q.spent);
  return { ...job.lease };
}

export function settle(q, lease, at, cost, outcome) {
  const job = q.jobs.find((j) => same(j, lease));
  if (job?.lease?.token !== lease.token || job?.state !== "running")
    return false;
  const expired = at >= job.lease.expires;
  if (at < job.lease.at || expired !== (outcome === "expired")) return false;
  assert.ok(["passed", "failed", "retry", "expired"].includes(outcome));
  if (expired) cost = reserve; // Model a lost receipt conservatively.
  assert.ok(
    Number.isSafeInteger(cost) && cost >= 0 && cost <= reserve,
    "outside reservation",
  );
  q.held -= reserve;
  q.spent += cost;
  q.receipts.push({ ...job.lease, end: at, cost, outcome });
  delete job.lease;
  if (job.cancel) job.state = "cancelled";
  else if (outcome === "passed") job.state = "passed";
  else if (outcome !== "failed" && job.attempts <= q.retries) {
    job.state = "waiting";
    job.queued = at;
  } else job.state = "failed";
  return true;
}

// Recount independently of the scheduling counters, including failed attempts.
export function reconcile(q, manifest) {
  assert.equal(q.jobs.length, manifest.length);
  assert.equal(q.held, 0);
  assert.ok(q.peak <= q.cap);
  assert.equal(q.serial, q.receipts.length);
  assert.equal(new Set(q.receipts.map((r) => r.token)).size, q.serial);
  assert.equal(
    q.spent,
    q.receipts.reduce((sum, r) => sum + r.cost, 0),
  );
  assert.ok(q.spent <= q.cap);
  let counted = 0;
  const counts = { passed: 0, failed: 0, cancelled: 0, refused: 0 };
  for (const key of manifest) {
    const matches = q.jobs.filter((j) => same(j, key));
    assert.equal(matches.length, 1);
    const [job] = matches;
    assert.ok(terminal.includes(job.state) && !job.lease);
    const attempts = q.receipts.filter((r) => same(r, key));
    assert.equal(attempts.length, job.attempts);
    assert.ok(job.attempts <= 1 + q.retries);
    for (const [i, r] of attempts.entries()) {
      assert.equal(r.attempt, i + 1);
      assert.ok(
        Number.isSafeInteger(r.cost) && r.cost >= 0 && r.cost <= reserve,
      );
      if (i) assert.ok(["retry", "expired"].includes(attempts[i - 1].outcome));
    }
    if (job.state !== "cancelled")
      assert.equal(
        attempts.at(-1)?.outcome === "passed",
        job.state === "passed",
      );
    counted += job.attempts;
    counts[job.state]++;
  }
  assert.equal(counted, q.serial);
  return counts;
}

export function workload(seed, seats) {
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  return Array.from({ length: seats }, (_, id) => ({
    tenant: id % 2 ? "east" : "west",
    id: String(id),
    weight: next() % 5,
    attempts: [0, 1].map((i) => ({
      cost: 1 + ((next() >>> 16) % 10),
      ticks: 1 + ((next() >>> 16) % 8),
      outcome: id === 9 || (id % 5 === 0 && i === 0) ? "retry" : "passed",
    })),
  }));
}

export function trial(manifest, policy) {
  const q = queue({ ...policy, cap: manifest.length * reserve * 2 });
  for (const job of manifest) assert.ok(submit(q, job));
  const used = new Set(),
    running = [];
  let at = 0,
    peakWidth = 0;
  while (true) {
    let lease;
    while ((lease = claim(q, at))) {
      const plan = manifest.find((j) => same(j, lease)).attempts[
        lease.attempt - 1
      ];
      const startup = policy.cold && !used.has(lease.slot) ? 3 : 0;
      used.add(lease.slot);
      running.push({ lease, plan, end: at + plan.ticks + startup });
    }
    peakWidth = Math.max(peakWidth, running.length);
    if (!running.length) break;
    running.sort((a, b) => a.end - b.end);
    at = running[0].end;
    while (running[0]?.end === at) {
      const { lease, plan } = running.shift();
      assert.ok(settle(q, lease, at, plan.cost, plan.outcome));
    }
  }
  const totals = reconcile(q, manifest);
  const times = q.jobs
    .map((job) => q.receipts.filter((r) => same(r, job)).at(-1).end)
    .sort((a, b) => a - b);
  const percentile = (p) => times[Math.ceil(p * times.length) - 1];
  return {
    ...totals,
    attempts: q.serial,
    credits: q.spent,
    creditsPerPass: totals.passed
      ? Number((q.spent / totals.passed).toFixed(3))
      : null,
    peakWidth,
    peakCommitted: q.peak,
    p50: percentile(0.5),
    p95: percentile(0.95),
    makespan: at,
    maxInitialWait: Math.max(...q.jobs.map((j) => j.first)),
    receipts: q.receipts,
  };
}
