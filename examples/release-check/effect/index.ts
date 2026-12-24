import { Context, Data, Effect, Layer, Schedule } from "effect";
import {
  Array as List,
  Literal,
  String as Text,
  Struct,
  decodeUnknownEffect,
} from "effect/Schema";
import {
  admission,
  compare,
  failure,
  Offline,
  report,
  worker,
  type Context as Policy,
  type Read,
  type Finding,
  type Report,
} from "./contract.ts";

const Input = Struct({
  version: Literal(1),
  event: Text,
  app: Text,
  source: Text,
  environment: Text,
  targets: List(Text),
  receipts: List(
    Struct({
      target: Text,
      app: Text,
      source: Text,
      environment: Text,
      status: Text,
    }),
  ),
});
class Inspector extends Context.Service<Inspector, { read: Read }>()(
  "check/Inspector",
) {}
class Disconnected extends Data.TaggedError("offline")<{}> {}
class TimedOut extends Data.TaggedError("timeout")<{}> {}
class Failed extends Data.TaggedError("failed")<{}> {}

export async function check(input: unknown, c: Policy): Promise<Report> {
  let reads = 0;
  const program = Effect.gen(function* () {
    const value = yield* decodeUnknownEffect(Input, {
      onExcessProperty: "error",
    })(input);
    const denied = admission(value, c);
    if (denied) return denied;
    const inspector = yield* Inspector;
    const results = yield* Effect.forEach(
      value.targets,
      (target) => {
        let attempts = 0;
        return Effect.tryPromise({
          try: (signal) => {
            attempts++;
            reads++;
            return inspector.read(target, signal);
          },
          catch: (error) =>
            error instanceof Offline ? new Disconnected() : new Failed(),
        }).pipe(
          Effect.timeoutOrElse({
            duration: 250,
            orElse: () => Effect.fail(new TimedOut()),
          }),
          Effect.retry({
            times: 1,
            while: (e) => e._tag === "offline",
            schedule: Schedule.spaced(10),
          }),
          Effect.match({
            onSuccess: (row): Finding => ({
              target,
              attempts,
              code: compare(value, row, target),
            }),
            onFailure: (error): Finding => ({
              target,
              attempts,
              code: error._tag,
            }),
          }),
        );
      },
      { concurrency: 2 },
    );
    return report(results);
  }).pipe(
    Effect.catchTag("SchemaError", () => Effect.succeed(failure("malformed"))),
    Effect.provide(Layer.succeed(Inspector, { read: c.read })),
  );
  if (c.signal.aborted) return failure("cancelled");
  try {
    return await Effect.runPromise(program, { signal: c.signal });
  } catch {
    return { ...failure(c.signal.aborted ? "cancelled" : "failed"), reads };
  }
}
export default worker(check);
