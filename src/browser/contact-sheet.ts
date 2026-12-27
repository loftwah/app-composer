import { zip } from "../../lib/launch-kit/archive.mjs";
import {
  readArtworkPackageBytes,
  sha256Hex,
} from "../lib/share-artwork-package";
import { boardPath } from "../lib/artwork-board";
type Source = {
  id: string;
  revision: string;
  title: string;
  credit: string;
  alt: string;
  canonical: string;
  sourceUrl: string | null;
};
export async function contactSheet(
  ids: string[],
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const request = async (path: string) => {
    const r = await fetch(path, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal,
      redirect: "error",
    });
    if (!r.ok) throw Error("Artwork unavailable");
    return r;
  };
  const query = new URLSearchParams({ board: ids.join(",") });
  const sources: Source[] = await (
    await request("/share/shortlist.json?" + query)
  ).json();
  if (sources.length !== ids.length || sources.some((s, i) => s.id !== ids[i]))
    throw Error("Incomplete list");
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = ids.length <= 2 ? 1100 : 1920;
  const c = canvas.getContext("2d")!;
  const ink = "#171126",
    accent = "#ff9551";
  function line(
    text: string,
    x: number,
    y: number,
    size: number,
    width: number,
    colour: string,
  ) {
    c.font = "700 " + size + "px system-ui, sans-serif";
    c.fillStyle = colour;
    if (c.measureText(text).width <= width) {
      c.fillText(text, x, y);
      return;
    }
    const chars = Array.from(text);
    while (chars.length && c.measureText(chars.join("") + "…").width > width)
      chars.pop();
    c.fillText(chars.join("") + "…", x, y);
  }
  c.fillStyle = ink;
  c.fillRect(0, 0, canvas.width, canvas.height);
  line("Maestro   /   Share", 64, 105, 60, 1000, "white");
  line("CONTACT SHEET    × " + ids.length, 1115, 96, 29, 435, accent);
  const manifest = [];
  // Decode one preview at a time, releasing each before requesting the next.
  for (const [i, s] of sources.entries()) {
    progress("Preparing artwork " + (i + 1) + " of " + ids.length + "…");
    const params = new URLSearchParams({
      id: s.id,
      file: "preview",
      revision: s.revision,
    });
    const r = await request("/api/share-artwork-download?" + params);
    const bytes = await readArtworkPackageBytes(r);
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: r.headers.get("content-type") ?? "" }),
    );
    const x = 64 + (i % 2) * 750,
      y = 160 + Math.floor(i / 2) * 820,
      w = i % 2 === 0 && i === ids.length - 1 ? 1472 : 722,
      h = 630;
    try {
      const scale = Math.min(w / bitmap.width, h / bitmap.height);
      const width = bitmap.width * scale,
        height = bitmap.height * scale;
      c.fillStyle = "#282039";
      c.fillRect(x, y, w, h);
      c.drawImage(
        bitmap,
        x + (w - width) / 2,
        y + (h - height) / 2,
        width,
        height,
      );
    } finally {
      bitmap.close();
    }
    line("0" + (i + 1), x, y + h + 59, 34, 65, accent);
    line(s.title, x + 72, y + h + 59, 34, w - 72, "white");
    line(s.credit, x + 72, y + h + 106, 23, w - 72, "#dfdbeb");
    manifest.push({ ...s, previewSha256: await sha256Hex(bytes) });
  }
  line(
    "Sources and full credits in credits.txt",
    64,
    canvas.height - 48,
    24,
    1250,
    accent,
  );
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("No image"))),
      "image/jpeg",
      0.93,
    ),
  );
  const encode = (s: string) => new TextEncoder().encode(s);
  const link = new URL(boardPath(ids), location.origin).href;
  const credits = sources
    .map((s, i) =>
      [i + 1 + ". " + s.title, s.credit, s.alt, s.canonical, s.sourceUrl]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  const files = new Map<string, Uint8Array>([
    ["contact-sheet.jpg", jpeg],
    ["credits.txt", encode(credits + "\n\n" + link + "\n")],
    [
      "provenance.json",
      encode(
        JSON.stringify(
          {
            schema: "maestro.contact-sheet/v1",
            link,
            sheetSha256: await sha256Hex(jpeg),
            artwork: manifest,
          },
          null,
          2,
        ),
      ),
    ],
  ]);
  signal.throwIfAborted();
  return new Blob([zip(files)], { type: "application/zip" });
}
