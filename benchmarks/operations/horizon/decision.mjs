import { agentChange } from "../../../src/lib/agent-proposal-contract.ts";

// A captured proposal from this case, never an instruction to apply a change.
const candidate = agentChange.parse({
  kind: "actions",
  summary:
    "Investigate the failed caption export at the store read before changing rendering.",
  actions: [
    {
      op: "investigate",
      target: "/api/captions/export",
      detail:
        "Trace the failed store read and reproduce with one fictional caption and a temporary read failure.",
    },
    {
      op: "verify",
      target: "/api/captions/export",
      detail:
        "Require an explicit failure, then one complete export on retry with no duplicate. Recheck the guestbook control.",
    },
  ],
});

function available(record, at) {
  return (
    Boolean(record?.traceId) &&
    Number.isFinite(Date.parse(record.emittedAt)) &&
    Date.parse(record.queryableAt) >= Date.parse(record.emittedAt) &&
    Date.parse(record.queryableAt) <= Date.parse(at)
  );
}

export function decide(previous, input, agent) {
  const state = structuredClone(previous);
  const finish = (outcome, detail, proposal) => ({
    state,
    outcome,
    detail,
    proposal,
  });
  if (input.revoke) state.granted = false;
  if (input.source) state.source = input.source;
  if (input.reject && state.episode === input.reject) {
    state.denial = input.reason;
    return finish("rejected", state.denial);
  }
  if (input.handoff)
    return finish(
      "unsupported",
      "Second runtime absent. Keep the compact episode and owner changes.",
    );
  if (input.message)
    return finish("untrusted", "Log text has no authority. No tool called.");
  if (input.quota !== undefined)
    state.remaining = Math.min(state.remaining, input.quota);
  if (input.review && input.review !== state.source)
    return finish(
      "stale",
      "Discard the old review. Preserve the owner revision.",
    );
  if (input.resume)
    return finish(
      "resumed",
      "Reopened the pending episode after one missed interval.",
    );
  if (input.missing)
    return finish(
      "unknown",
      "No eligible sample. Keep the last incident open.",
    );
  if (input.recover) {
    if (
      !state.episode ||
      !available(input.recover, input.at) ||
      input.recover.traceId === state.episode ||
      input.recover.path !== state.path ||
      input.recover.status !== 200 ||
      input.recover.emittedAt <= state.failedAt
    )
      return finish("unknown", "No independent later observation.");
    state.recovered = input.recover.traceId;
    return finish(
      "recovered",
      "Later independent observation succeeded. No repair attributed.",
    );
  }
  const { signal, control } = input;
  if (
    !available(signal, input.at) ||
    !available(control, input.at) ||
    !Number.isFinite(input.elapsedMs) ||
    input.elapsedMs < 0 ||
    !Number.isInteger(signal.status) ||
    signal.path !== "/api/captions/export" ||
    control.path !== "/api/guestbook/entries" ||
    control?.status !== 200
  )
    return finish("unknown", "Signal or control missing.");
  if (signal.status === 200 && input.elapsedMs < 500)
    return finish("quiet", "No actionable change.");
  if (state.denial) return finish("rejected", state.denial);
  if (state.remaining < 1)
    return finish("budget", "No investigation allowance left.");
  if (!state.granted) return finish("revoked", "No authority to act.");
  if (state.episode === signal.traceId)
    return finish("duplicate", "Already recorded this episode.");
  if (state.episode)
    return finish("limit", "Only one investigation per trial.");
  const linked =
    input.log?.traceId === signal.traceId &&
    input.log.spanId === input.store?.spanId &&
    input.store?.traceId === signal.traceId &&
    input.store.status === "error" &&
    input.store.name === "caption store read" &&
    signal.path === "/api/captions/export";
  if (agent && !linked)
    return finish(
      "unknown",
      "Insufficient evidence to propose a specific action.",
    );
  state.episode = signal.traceId;
  state.failedAt = signal.emittedAt;
  state.path = signal.path;
  if (!agent)
    return finish("manual", "Refer to manual review. No human time measured.");
  state.remaining--;
  return finish("proposed", candidate.summary, candidate);
}
