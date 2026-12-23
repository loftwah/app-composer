import { once } from "node:events";
const replay =
  process.argv[2] === "--running"
    ? (await import("./running.ts")).running
    : (await import("./replay.ts")).replay;

// Frame before decoding so one damaged line can't consume the next recording.
const decoder = new TextDecoder("utf-8", { fatal: true });
const buffer = Buffer.alloc(1024 * 1024);
let size = 0;
async function finish() {
  let result;
  if (size > buffer.length) result = { error: "size" };
  else {
    try {
      result = replay(JSON.parse(decoder.decode(buffer.subarray(0, size))));
    } catch (error) {
      if (!(error instanceof SyntaxError || error instanceof TypeError))
        throw error;
      result = { error: "json" };
    }
  }
  size = 0;
  if (result.error) process.exitCode = 1;
  if (!process.stdout.write(JSON.stringify(result) + "\n"))
    await once(process.stdout, "drain");
}
for await (const chunk of process.stdin) {
  let start = 0;
  while (start < chunk.length) {
    const end = chunk.indexOf(10, start);
    const stop = end < 0 ? chunk.length : end;
    if (size < buffer.length)
      buffer.set(
        chunk.subarray(start, Math.min(stop, start + buffer.length - size)),
        size,
      );
    size += stop - start;
    if (end < 0) break;
    await finish();
    start = end + 1;
  }
}
if (size) await finish();
