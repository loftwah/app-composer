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
        !/^[a-f0-9]{64}$/.test(inputHash) || repeat.runs[index].order !== order || repeat.runs[index].inputHash !== inputHash))
    return null;
  const ranks = [...original.runs, ...repeat.runs].map(({ rank }) => rank);
  if (!ranks.every(Array.isArray)) return null;
  const candidates = new Set(ranks[0]);
  if (candidates.size < 2 || ranks.some((rank) => rank.length !== candidates.size ||
      new Set(rank).size !== candidates.size || rank.some((id) => !candidates.has(id))))
    return null;
  return {
    sameInput: original.runs.map(({ order, inputHash, rank }, index) => ({
      order, inputHash, ...comparePriorityOrders(rank, repeat.runs[index].rank),
    })),
    acrossOrders: [original, repeat].map(({ runs }) => comparePriorityOrders(runs[0].rank, runs[1].rank)),
  };
}
