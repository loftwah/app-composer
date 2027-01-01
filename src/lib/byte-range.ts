export function parseRange(header: string | null, size: number) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return "invalid" as const;
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end) return "invalid" as const;
  return { start, end, length: end - start + 1 };
}

export function fixedLengthStream(bytes: number) {
  const NativeFixedLengthStream = (
    globalThis as unknown as {
      FixedLengthStream: new (length: number) => {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
      };
    }
  ).FixedLengthStream;
  return new NativeFixedLengthStream(bytes);
}

export const ifRangeMatches = (value: string | null, response: Response) => {
  if (value === null) return true;
  if (value.startsWith('"')) return value === response.headers.get("etag");
  const modified = response.headers.get("last-modified");
  return (
    modified !== null &&
    value === modified &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toUTCString() === value
  );
};

export function rangeResponse(
  request: Request,
  source: Response,
  size: number,
) {
  if (
    source.status !== 200 ||
    !source.body ||
    request.method !== "GET" ||
    !ifRangeMatches(request.headers.get("if-range"), source)
  )
    return source;
  const range = parseRange(request.headers.get("range"), size);
  if (!range) return source;
  const headers = new Headers(source.headers);
  if (range === "invalid") {
    void source.body.cancel().catch(() => {});
    headers.set("Content-Range", `bytes */${size}`);
    headers.set("Content-Length", "0");
    headers.set("Cache-Control", "no-store");
    return new Response(null, { status: 416, headers });
  }

  const { start, end, length } = range;
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(length));
  const reader = source.body.getReader();
  let offset = 0;
  const slice = new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (offset <= end) {
        const { done, value } = await reader.read();
        if (done) throw Error("Incomplete media range");
        const from = offset;
        offset += value.byteLength;
        if (offset <= start) continue;
        controller.enqueue(
          value.subarray(Math.max(0, start - from), end + 1 - from),
        );
        break;
      }
      if (offset > end) {
        controller.close();
        void reader.cancel().catch(() => {});
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
  const stream = fixedLengthStream(length);
  void slice
    .pipeTo(stream.writable, { signal: request.signal })
    .catch(() => {});
  return new Response(stream.readable, { status: 206, headers });
}
