import tv from "../data/loftwah-tv.json" with { type: "json" };
import { shortFiles } from "./share-shorts.ts";

// Each section is a stored ZIP. Read a member directly from its byte range.
// The full download joins the local records and one rebased central directory.
type Segment = { key: string; size: number; offset: number; length: number };
export const fullName = "Loftwah-TV.zip";
const footer = Uint8Array.from(atob(tv.footer), (c) => c.charCodeAt(0));
const combined: Segment[] = [];
export const downloads = new Map<string, Segment[]>();
for (const [name, size] of shortFiles)
  downloads.set(name, [
    { key: "share/loftwah-shorts-v1/" + name, size, offset: 0, length: size },
  ]);
for (const { group, key, bytes: size, body, items } of tv.parts) {
  combined.push({ key, size, offset: 0, length: body });
  downloads.set(group + ".zip", [{ key, size, offset: 0, length: size }]);
  for (const item of items)
    downloads.set(item.name, [
      { key, size, offset: item.offset, length: item.bytes },
    ]);
}
combined.push({
  key: "",
  size: footer.length,
  offset: 0,
  length: footer.length,
});
downloads.set(fullName, combined);

export function slices(parts: Segment[], start: number, end: number) {
  const chunks: Segment[] = [];
  let cursor = 0;
  for (const part of parts) {
    const from = Math.max(0, start - cursor);
    const to = Math.min(part.length, end + 1 - cursor);
    if (from < to)
      chunks.push({ ...part, offset: part.offset + from, length: to - from });
    cursor += part.length;
  }
  return chunks;
}

// Pipe the R2 bodies natively. Iterating every chunk in JS exhausts the
// Worker CPU budget on large downloads. Only the ZIP directory is in memory.
export async function pipeSegments(
  parts: Segment[],
  read: (part: Segment) => Promise<ReadableStream<Uint8Array>>,
  output: WritableStream<Uint8Array>,
) {
  try {
    for (const part of parts) {
      if (part.key) {
        await (await read(part)).pipeTo(output, { preventClose: true });
      } else {
        const writer = output.getWriter();
        try {
          await writer.write(
            footer.subarray(part.offset, part.offset + part.length),
          );
        } finally {
          writer.releaseLock();
        }
      }
    }
    await output.close();
  } catch (error) {
    await output.abort(error).catch(() => {});
    throw error;
  }
}
