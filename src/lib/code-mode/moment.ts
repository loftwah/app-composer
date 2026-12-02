type Run = { id: string; mode: string; elapsedMs: number };

const modes = ["direct", "native"] as const;

function once(params: URLSearchParams, key: string) {
  const values = params.getAll(key);
  return values.length === 1 ? values[0] : "";
}

export function readRaceMoment(trials: readonly Run[], params: URLSearchParams) {
  const [direct, native] = modes.map((mode) => {
    const runs = trials.filter((trial) => trial.mode === mode);
    const id = once(params, mode);
    return runs.find((run) => run.id === id) ?? runs[0];
  });
  const at = once(params, "at");
  const limit = Math.max(direct.elapsedMs, native.elapsedMs);
  const elapsedMs = /^(0|[1-9][0-9]{0,7})$/.test(at) && Number(at) <= limit
    ? Number(at)
    : 0;
  return { direct: direct.id, native: native.id, elapsedMs };
}

export function raceMomentPath(path: string, direct: string, native: string, elapsedMs: number) {
  const params = new URLSearchParams({ direct, native, at: String(elapsedMs) });
  return `${path}?${params}#race-title`;
}
