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
