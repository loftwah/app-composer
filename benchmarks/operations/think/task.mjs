export function classify({ release, deployment, test, changes }) {
  const confirmed = [release.ref];
  const unverified = [changes.ref];
  const blocked = [];
  if (deployment?.revision === release.revision && deployment.state === "live")
    confirmed.push(deployment.ref);
  else unverified.push(deployment?.ref ?? "deployment-missing");
  if (test.revision !== release.revision) unverified.push(test.ref);
  else if (test.state === "failed") blocked.push(test.ref);
  else if (test.state === "passed") confirmed.push(test.ref);
  else unverified.push(test.ref);
  return { confirmed, unverified, blocked };
}

export async function step(store, request, generate) {
  const { operation, id } = request;
  const prior = await store.get(id);
  if (operation === "start" && !prior) {
    await store.put(id, {
      id,
      state: "ready",
      evidence: request.evidence,
      calls: 0,
    });
    return "ready";
  }
  if (!prior) throw Error("Unknown task");
  if (operation === "read" || ["finished", "cancelled"].includes(prior.state))
    return prior;
  if (operation === "cancel") {
    const cancelled = { ...prior, state: "cancelled" };
    await store.put(id, cancelled);
    return cancelled;
  }
  if (operation !== "finish") throw Error("Invalid command");
  if (prior.state !== "ready") return prior;
  await store.put(id, { ...prior, state: "generating", calls: 1 });
  const draft = await generate(prior.evidence, request.slow);
  const latest = await store.get(id);
  if (latest.state === "cancelled") return latest;
  const complete = { ...prior, calls: 1, state: "finished", draft };
  await store.put(id, complete);
  return complete;
}
