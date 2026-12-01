// The original execute call started 100 UTF-16 code units before "Output".
export const originalBoundary = 500;
export const prefixLength = 100;
export const maxBoundary = 650;

export function outputLabels(markdown: string): string[] {
  const heading = /^## Output[ \t]*(?:\r?\n|$)/m.exec(markdown);
  if (!heading) return [];
  const section = markdown
    .slice(heading.index + heading[0].length)
    .split(/^## /m, 1)[0];
  return [...section.matchAll(/^- \*\*([^:\n]+):\*\*/gm)].map(
    (match) => match[1],
  );
}

export function inspectWindow(
  packs: { id: string; text: string }[],
  boundary: number,
) {
  const encoder = new TextEncoder();
  let bytes = 0;
  const rows = packs.map((pack) => {
    const excerpt = pack.text.slice(0, prefixLength + boundary);
    bytes += encoder.encode(excerpt).length;
    const visibleLast = outputLabels(excerpt).at(-1);
    const labels = outputLabels(pack.text);
    const last = labels.at(-1)!;
    return {
      id: pack.id,
      excerpt,
      first: labels[0],
      last,
      visibleLast,
      complete: visibleLast === last,
    };
  });
  return { rows, bytes, retained: rows.filter((row) => row.complete).length };
}
