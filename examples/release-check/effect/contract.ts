// Each recipe carries its own copy so it can ship alone.
export type Receipt = {
  target: string;
  app: string;
  source: string;
  environment: string;
  status: string;
};
export type Check = {
  version: 1;
  event: string;
  app: string;
  source: string;
  environment: string;
  targets: readonly string[];
  receipts: readonly Receipt[];
};
export type Read = (
  target: string,
  signal: AbortSignal,
) => Promise<Receipt | undefined>;
export type Context = {
  signal: AbortSignal;
  allowed: boolean;
  expiresAt: number;
  seen: ReadonlySet<string>;
  read: Read;
};
export class Offline extends Error {}
export type Finding = {
  target: string;
  attempts: number;
  code:
    | "matched"
    | "source"
    | "environment"
    | "app"
    | "unknown"
    | "missing"
    | "offline"
    | "timeout"
    | "failed"
    | "rejected";
};
export const failure = (
  code:
    "malformed" | "denied" | "expired" | "duplicate" | "cancelled" | "failed",
) => ({
  version: 1,
  synthetic: false,
  code,
  reads: 0,
  results: [] as Finding[],
});
export function report(results: Finding[]) {
  const ready = results.every((r) => r.code === "matched");
  return {
    version: 1,
    synthetic: false,
    code: ready ? "matched" : "review",
    reads: results.reduce((n, r) => n + r.attempts, 0),
    results,
  };
}
export type Report = ReturnType<typeof failure> | ReturnType<typeof report>;
export const key = (s: string) => /^[a-z0-9][a-z0-9-]{0,47}$/.test(s);
const source = (s: string) => /^[0-9a-f]{40}$/.test(s);
export function admission(input: Check, c: Context) {
  if (
    ![input.app, input.environment, input.event, ...input.targets].every(key) ||
    !source(input.source) ||
    input.targets.length < 1 ||
    input.targets.length > 8 ||
    input.receipts.length > 8 ||
    input.receipts.some(
      (r) =>
        ![r.app, r.target, r.environment].every(key) ||
        !source(r.source) ||
        !input.targets.includes(r.target) ||
        !["applied", "rejected", "unknown"].includes(r.status),
    )
  )
    return failure("malformed");
  if (!c.allowed) return failure("denied");
  if (c.expiresAt <= Date.now()) return failure("expired");
  if (
    c.seen.has(input.event) ||
    new Set(input.targets).size !== input.targets.length ||
    new Set(input.receipts.map((r) => r.target)).size !== input.receipts.length
  )
    return failure("duplicate");
  if (c.signal.aborted) return failure("cancelled");
}
export function compare(
  input: Check,
  r: Receipt | undefined,
  target: string,
): Finding["code"] {
  if (!r) return "missing";
  if (r.target !== target) return "failed";
  if (r.app !== input.app) return "app";
  if (r.source !== input.source) return "source";
  if (r.environment !== input.environment) return "environment";
  return r.status === "applied"
    ? "matched"
    : r.status === "rejected"
      ? "rejected"
      : "unknown";
}

export const scenarios = [
  "ready",
  "duplicate",
  "expired",
  "denied",
  "source",
  "environment",
  "partial",
  "unknown",
  "rejected",
  "timeout",
  "offline",
  "recover",
  "failed",
];
export function sample(): Check {
  const identity = {
    app: "trail",
    environment: "preview",
    source: "1".repeat(40),
  };
  const targets = ["home", "guide", "api"];
  return {
    version: 1,
    event: "release-7",
    ...identity,
    targets,
    receipts: targets.map((target) => ({
      ...identity,
      target,
      status: "applied",
    })),
  };
}

// The POST route is an offline comparison of supplied records. It grants no access.
// Only the GET example uses simulated approval and a scripted inspector.
export function inspect(
  input: unknown,
  signal: AbortSignal,
  scenario = "",
): Context {
  let offline = true;
  return {
    signal,
    allowed: scenario !== "denied",
    expiresAt: scenario === "expired" ? 0 : Date.now() + 30000,
    seen: new Set(scenario === "duplicate" ? ["release-7"] : []),
    read: async (target, abort) => {
      const row = (input as Check).receipts.find((r) => r.target === target);
      if (!row || target !== "guide") return row;
      if (scenario === "source") return { ...row, source: "2".repeat(40) };
      if (scenario === "environment") return { ...row, environment: "live" };
      if (scenario === "unknown" || scenario === "rejected")
        return { ...row, status: scenario };
      if (scenario === "partial") return undefined;
      if (scenario === "offline" || (scenario === "recover" && offline)) {
        offline = false;
        throw new Offline();
      }
      if (scenario === "failed") throw new Error("internal diagnosis");
      if (scenario === "timeout")
        return new Promise((_, reject) => {
          if (abort.aborted) reject();
          else abort.addEventListener("abort", () => reject(), { once: true });
        });
      return row;
    },
  };
}

async function body(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  const bytes = new Uint8Array(8192);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > bytes.length) {
        await reader.cancel();
        throw Error();
      }
      bytes.set(value, size);
      size += value.length;
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
  } finally {
    reader.releaseLock();
  }
}

export function worker(check: (input: unknown, c: Context) => Promise<Report>) {
  return {
    async fetch(request: Request) {
      const url = new URL(request.url);
      if (url.pathname !== "/check") return new Response(null, { status: 404 });
      if (!["GET", "POST"].includes(request.method))
        return new Response(null, {
          status: 405,
          headers: { Allow: "GET, POST" },
        });
      const synthetic = request.method === "GET";
      const scenario = synthetic
        ? (url.searchParams.get("scenario") ?? "ready")
        : "";
      const respond = (r: Report) =>
        Response.json(
          { ...r, synthetic },
          {
            status:
              (
                {
                  malformed: 400,
                  expired: 403,
                  denied: 403,
                  duplicate: 409,
                  cancelled: 408,
                  failed: 500,
                } as Record<string, number>
              )[r.code] ?? 200,
            headers: { "Cache-Control": "no-store" },
          },
        );
      if (synthetic ? !scenarios.includes(scenario) : url.search.length > 0)
        return respond(failure("malformed"));
      let input: unknown;
      try {
        input = synthetic ? sample() : await body(request);
      } catch {
        return respond(
          failure(request.signal.aborted ? "cancelled" : "malformed"),
        );
      }
      try {
        return respond(
          await check(input, inspect(input, request.signal, scenario)),
        );
      } catch {
        return respond(failure("failed"));
      }
    },
  };
}
