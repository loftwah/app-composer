export function traceFor({ item: { target, failure, success }, steps }) {
  const job = ([run, jobId, sha], status) => ({
    ...target,
    head: sha,
    sha,
    run,
    jobId,
    attempt: 1,
    status,
  });
  const red = { ...job(failure, "fail"), step: steps[0] };
  const green = { ...job(success, "pass"), successorOf: failure[2] };
  const trace = [
    ["verified failure", red, "investigate"],
    ["same failure", red, "repeat"],
    ["paused", red, "paused"],
    [
      "control with ancestry withheld",
      { ...green, successorOf: undefined },
      "stale",
    ],
    ["repeat after control", red, "repeat"],
    ["verified successor", green, "recovered"],
    ["quiet next check", green, "healthy"],
  ];
  return { trace, red, green };
}
