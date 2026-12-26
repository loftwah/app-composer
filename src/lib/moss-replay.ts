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
