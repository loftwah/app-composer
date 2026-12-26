// The archive exports multiple checkpoints. Only the synthetic CI exercise belongs here.
export const mossSource = "https://github.com/loftwah/spring-boot-microservices-lab/tree/3689a22b7286aaf15da35b099df9bcd6f7088122/services/linkarooie-analytics-worker";

function matches(value: unknown, fern: number) {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return row.choice === "logical" && row.pass === true &&
    Number.isSafeInteger(row.attempts) && Number(row.attempts) > 0 &&
    row.output === `Fern: ${fern} (expected ${fern}) · Moss: 1 (expected 1)`;
}

export async function checkMossReceipt(file: Blob) {
  if (file.size > 128 * 1024) return "invalid";
  try {
    const data = JSON.parse(await file.text());
    const ci = data?.checkpoints?.ci;
    if (data?.academy !== "linkarooie-v1" || data.mode !== "browser practice" ||
        data.source !== mossSource || !ci || typeof ci !== "object" || !ci.practice) return "invalid";
    if (!matches(ci.practice, 2)) return "retry";
    return matches(ci.transfer, 3) ? "complete" : "transfer";
  } catch {
    return "invalid";
  }
}

export function localReplayCounts() {
  let arrivals = 0, requests = 0, starts = 0, correct = 0, referrals = 0;
  let stage = 0;
  return {
    arrive() { arrivals++; stage = 1; },
    request() { if (stage === 1) { requests++; stage = 2; } },
    start() { if (stage === 2) { starts++; stage = 3; } },
    complete() { if (stage === 3) { correct++; stage = 4; } },
    provider() { if (stage === 4) { referrals++; stage = 5; } },
    totals() { return { arrivals, requests, starts, correct, referrals }; },
  };
}

// Never include the imported file, user notes or identifiers in shared text.
export function mossHandoff(state: Awaited<ReturnType<typeof checkMossReceipt>>) {
  if (state === "invalid") return "";
  const task = {
    retry: "Ask me to predict each tenant’s count. If I get stuck, give one hint about which IDs repeat within a tenant.",
    transfer: "I got Fern 2 and Moss 1. Add event C to Fern. Ask me what changes and why.",
    complete: "I got Fern 2 and Moss 1, then Fern 3 and Moss 1 after adding C to Fern. Now send C twice to Moss. Ask me to predict both totals and explain the rule.",
  }[state];
  return [
    "Practise with me using only these fictional deliveries. Keep the exercise read-only. No tools or accounts are needed.",
    "Fern receives A, A, B. Moss receives A. Each visit has an event ID. A retry sends the same ID again.",
    task,
    "Wait for my answer before explaining. Check whether my rule keeps each tenant’s visits separate.",
  ].join("\n\n");
}
