/** Compare two permutations of the same candidate set. */
export function comparePriorityOrders(firstOrder, secondOrder) {
  const secondPositions = new Map(secondOrder.map((id, index) => [id, index]));
  let matched = 0;
  let compared = 0;
  for (let left = 0; left < firstOrder.length; left++) {
    for (let right = left + 1; right < firstOrder.length; right++) {
      compared++;
      if (secondPositions.get(firstOrder[left]) < secondPositions.get(firstOrder[right])) matched++;
    }
  }
  return {
    pairwiseAgreement: { matched, compared },
    top3Agreement: firstOrder.slice(0, 3).filter((id) => secondOrder.slice(0, 3).includes(id)).length,
  };
}


/** Compare the two saved Clef trials only when they used the exact same requests. */
export function comparePublicIssueRepeats(original, repeat) {
  if (original.runs?.length !== 2 || repeat.runs?.length !== 2 ||
      original.model !== repeat.model || original.rubricVersion !== repeat.rubricVersion ||
      original.runs[0].order === original.runs[1].order ||
      original.runs.some(({ order, inputHash }, index) =>
        !["original", "reverse"].includes(order) || !/^[a-f0-9]{64}$/.test(inputHash) ||
        repeat.runs[index].order !== order || repeat.runs[index].inputHash !== inputHash))
    return null;
  const ranks = [...original.runs, ...repeat.runs].map(({ rank }) => rank);
  const baseline = original.comparison?.baseline;
  if (![...ranks, baseline].every(Array.isArray)) return null;
  const candidates = new Set(ranks[0]);
  if (candidates.size < 2 || [...ranks, baseline].some((rank) => rank.length !== candidates.size ||
      new Set(rank).size !== candidates.size || rank.some((id) => !candidates.has(id))))
    return null;
  return {
    sameInput: original.runs.map(({ order, inputHash, rank }, index) => ({
      order, inputHash, ...comparePriorityOrders(rank, repeat.runs[index].rank),
    })),
    acrossOrders: [original, repeat].map(({ runs }) => comparePriorityOrders(runs[0].rank, runs[1].rank)),
    candidateRanks: original.runs[0].rank.map((id) => ({
      id,
      baselineRank: baseline.indexOf(id) + 1,
      clef: original.runs.map(({ order, rank }, index) => ({
        order,
        firstRank: rank.indexOf(id) + 1,
        repeatRank: repeat.runs[index].rank.indexOf(id) + 1,
      })),
    })),
  };
}


/** Count explicit issue links in the receipts for a saved ranking's top three. */
export function summarizePriorityReceiptCoverage(order, receipts) {
  const topThree = order.slice(0, 3);
  const issues = topThree.map((id) => Number(id.replace(/^issue-/, "")));
  const count = (pool) => ({
    issuesWithReceipt: issues.filter((issue) => pool.some((receipt) => receipt.issues.includes(issue))).length,
    issuesWithVerifiedReceipt: issues.filter((issue) =>
      pool.some((receipt) => receipt.stage === "verified" && receipt.issues.includes(issue))).length,
    receiptRevisions: [...new Set(pool.filter((receipt) =>
      receipt.issues.some((issue) => issues.includes(issue))).map(({ revision }) => revision))],
  });
  return {
    topThree,
    allReceipts: count(receipts),
    excludingBenchmarkWork: count(receipts.filter(({ benchmarkWork }) => !benchmarkWork)),
  };
}


/** Apply the same coverage calculation to the baseline and both saved trial rounds. */
export function publicIssueReceiptRankings(original, repeat, receipts) {
  return [
    { trial: "baseline", order: null, ...summarizePriorityReceiptCoverage(original.comparison.baseline, receipts) },
    ...[original, repeat].flatMap(({ runs }, index) => runs.map(({ order, rank }) => ({
      trial: index === 0 ? "first" : "repeat", order, ...summarizePriorityReceiptCoverage(rank, receipts),
    }))),
  ];
}

export function nonBenchmarkReceiptWindow(original, repeat, sample) {
  const [baseline, ...clef] = publicIssueReceiptRankings(original, repeat, sample.receipts);
  return {
    minutes: (Date.parse(sample.through) - Date.parse(sample.after)) / 60_000,
    baseline: baseline.excludingBenchmarkWork.issuesWithReceipt,
    clef: [...new Set(clef.map((ranking) => ranking.excludingBenchmarkWork.issuesWithReceipt))].sort((a, b) => a - b),
  };
}
