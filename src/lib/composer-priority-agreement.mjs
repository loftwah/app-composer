/**
 * @typedef {{runs: {order: string, inputHash: string, rank: string[]}[], model: string, rubricVersion: string, comparison: {baseline: string[]}}} IssueTrial
 * @typedef {{after: string, through: string, receipts: {issues: number[], benchmarkWork: boolean, title: string, url: string, revision: string, stage: string}[]}} ReceiptSample
 */

/** Compare two permutations of the same candidate set. */
/** @param {string[]} firstOrder @param {string[]} secondOrder */
export function comparePriorityOrders(firstOrder, secondOrder) {
  const secondPositions = new Map(secondOrder.map((id, index) => [id, index]));
  let matched = 0;
  let compared = 0;
  for (let left = 0; left < firstOrder.length; left++) {
    for (let right = left + 1; right < firstOrder.length; right++) {
      compared++;
      const a = secondPositions.get(firstOrder[left]);
      const b = secondPositions.get(firstOrder[right]);
      if (a !== undefined && b !== undefined && a < b) matched++;
    }
  }
  return {
    pairwiseAgreement: { matched, compared },
    top3Agreement: firstOrder.slice(0, 3).filter((id) => secondOrder.slice(0, 3).includes(id)).length,
  };
}


/** Compare the two saved Clef trials only when they used the exact same requests. */
export function comparePublicIssueRepeats(/** @type {IssueTrial} */ original, /** @type {IssueTrial} */ repeat) {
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
/** @param {string[]} order @param {ReceiptSample["receipts"]} receipts */
export function summarizePriorityReceiptCoverage(order, receipts) {
  const topThree = order.slice(0, 3);
  const issues = topThree.map((id) => Number(id.replace(/^issue-/, "")));
  /** @param {ReceiptSample["receipts"]} pool */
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
/** @param {IssueTrial} original @param {IssueTrial} repeat @param {ReceiptSample["receipts"]} receipts */
export function publicIssueReceiptRankings(original, repeat, receipts) {
  return [
    { trial: "baseline", order: null, ...summarizePriorityReceiptCoverage(original.comparison.baseline, receipts) },
    ...[original, repeat].flatMap(({ runs }, index) => runs.map(({ order, rank }) => ({
      trial: index === 0 ? "first" : "repeat", order, ...summarizePriorityReceiptCoverage(rank, receipts),
    }))),
  ];
}

/** @param {IssueTrial} original @param {IssueTrial} repeat */
export function nonBenchmarkReceiptWindow(original, repeat, /** @type {ReceiptSample} */ sample) {
  const [baseline, ...clef] = publicIssueReceiptRankings(original, repeat, sample.receipts);
  const shortlist = new Set([baseline, ...clef].flatMap(({ topThree }) => topThree));
  const receipts = sample.receipts.filter(({ benchmarkWork }) => !benchmarkWork);
  const matchingIssues = [...shortlist].flatMap((id) => {
    const number = Number(id.replace(/^issue-/, ""));
    const linked = receipts.filter(({ issues }) => issues.includes(number));
    if (!linked.length) return [];
    return [{
      id,
      inBaseline: baseline.topThree.includes(id),
      clefRuns: clef.filter(({ topThree }) => topThree.includes(id)).length,
      receipts: linked.map(({ title, url, revision, stage }) => ({ title, url, revision, stage })),
    }];
  });
  /** @param {"issuesWithReceipt" | "issuesWithVerifiedReceipt"} field */
  const clefCounts = (field) => [...new Set(clef.map(({ excludingBenchmarkWork }) =>
    excludingBenchmarkWork[field],
  ))].sort((a, b) => a - b);
  return {
    minutes: (Date.parse(sample.through) - Date.parse(sample.after)) / 60_000,
    baseline: baseline.excludingBenchmarkWork.issuesWithReceipt,
    clef: clefCounts("issuesWithReceipt"),
    verified: {
      baseline: baseline.excludingBenchmarkWork.issuesWithVerifiedReceipt,
      clef: clefCounts("issuesWithVerifiedReceipt"),
    },
    matchingIssues,
  };
}

/** Measure an equal-weight blend without inventing a winner at the shortlist boundary. */
export function averageRankOutcomeComparison(
  /** @type {NonNullable<ReturnType<typeof comparePublicIssueRepeats>>["candidateRanks"]} */ candidateRanks,
  /** @type {ReceiptSample[]} */ samples,
) {
  return /** @type {const} */ (["firstRank", "repeatRank"]).map((field, index) => {
    const ranks = candidateRanks.map(({ id, clef }) => ({
      id, averageRank: (clef[0][field] + clef[1][field]) / 2,
    })).sort((a, b) => a.averageRank - b.averageRank || a.id.localeCompare(b.id, "en"));
    const slots = Math.min(ranks.length, 3);
    const cut = ranks[slots - 1].averageRank;
    const above = ranks.filter(({ averageRank }) => averageRank < cut);
    const tied = ranks.filter(({ averageRank }) => averageRank === cut);
    const remaining = slots - above.length;
    const tieAtCut = tied.length > remaining
      ? { slots: remaining, candidates: tied.map(({ id }) => id) }
      : null;
    const included = (tieAtCut ? above : [...above, ...tied]).map(({ id }) => id);
    const windows = samples.map(({ after, through, receipts }) => {
      const linked = new Set(receipts.filter(({ benchmarkWork }) => !benchmarkWork)
        .flatMap(({ issues }) => issues.map((number) => `issue-${number}`)));
      const counted = included.filter((id) => linked.has(id)).length;
      const possible = tieAtCut?.candidates.filter((id) => linked.has(id)).length ?? 0;
      return {
        minutes: (Date.parse(through) - Date.parse(after)) / 60_000,
        minimum: counted + (tieAtCut ? Math.max(0, remaining - (tied.length - possible)) : 0),
        maximum: counted + Math.min(remaining, possible),
      };
    });
    return { trial: index === 0 ? "first" : "repeat", ranks, included, tieAtCut, windows };
  });
}
