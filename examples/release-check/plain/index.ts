import {
  admission,
  compare,
  failure,
  Offline,
  report,
  worker,
  type Check,
  type Context,
  type Finding,
  type Report,
} from "./contract.ts";

function valid(x: unknown): x is Check {
  if (!x || typeof x !== "object") return false;
  const v = x as Check;
  return (
    v.version === 1 &&
    Object.keys(v).length === 7 &&
    [v.event, v.app, v.source, v.environment].every(
      (s) => typeof s === "string",
    ) &&
    Array.isArray(v.targets) &&
    v.targets.every((s) => typeof s === "string") &&
    Array.isArray(v.receipts) &&
    v.receipts.every(
      (r) =>
        r &&
        typeof r === "object" &&
        Object.keys(r).length === 5 &&
        [r.target, r.app, r.source, r.environment, r.status].every(
          (s) => typeof s === "string",
        ),
    )
  );
}

class Deadline extends Error {}
async function read(context: Context, target: string) {
  const limit = new AbortController();
  const signal = AbortSignal.any([context.signal, limit.signal]);
  const timer = setTimeout(() => limit.abort(new Deadline()), 250);
  let stop!: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([context.read(target, signal), interrupted]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

export async function check(input: unknown, c: Context): Promise<Report> {
  if (!valid(input)) return failure("malformed");
  const refused = admission(input, c);
  if (refused) return refused;
  const results: Finding[] = [];
  let cursor = 0,
    reads = 0;
  const next = async () => {
    while (cursor < input.targets.length && !c.signal.aborted) {
      const i = cursor++,
        target = input.targets[i];
      for (let attempts = 1; attempts <= 2 && !c.signal.aborted; attempts++) {
        reads++;
        try {
          const r = await read(c, target);
          results[i] = { target, attempts, code: compare(input, r, target) };
        } catch (error) {
          if (c.signal.aborted) return;
          if (error instanceof Offline && attempts === 1) {
            await new Promise((resolve) => setTimeout(resolve, 10));
            continue;
          }
          results[i] = {
            target,
            attempts,
            code:
              error instanceof Offline
                ? "offline"
                : error instanceof Deadline
                  ? "timeout"
                  : "failed",
          };
        }
        break;
      }
    }
  };
  await Promise.all([next(), next()]);
  return c.signal.aborted
    ? { ...failure("cancelled"), reads }
    : report(results);
}
export default worker(check);
