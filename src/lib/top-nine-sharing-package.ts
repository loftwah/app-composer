import { zip } from "../../lib/launch-kit/archive.mjs";
import { sha256Hex } from "./share-artwork-package.ts";

// The shared ZIP writer allows 8 MiB. Leave room for its headers and the text.
const MAX_PNG_BYTES = 7 * 1024 * 1024;

export async function buildTopNineSharingPackage(input: {
  png: Blob;
  filename: string;
  format: string;
  dimensions: readonly [number, number];
  caption: string;
  description: string;
}): Promise<Blob | null> {
  if (input.png.size > MAX_PNG_BYTES) return null;

  const image = new Uint8Array(await input.png.arrayBuffer());
  const [width, height] = input.dimensions;
  const manifest = {
    schema: "composer.top-nine-sharing/v1",
    visibility: "local",
    png: {
      name: input.filename,
      format: input.format,
      width,
      height,
      bytes: image.length,
      sha256: await sha256Hex(image),
    },
  };
  const encoder = new TextEncoder();
  const archive = zip(
    new Map([
      [input.filename, image],
      ["caption.txt", encoder.encode(input.caption)],
      ["image-description.txt", encoder.encode(input.description)],
      [
        "manifest.json",
        encoder.encode(JSON.stringify(manifest, null, 2) + "\n"),
      ],
    ]),
  );
  return new Blob([new Uint8Array(archive)], { type: "application/zip" });
}

// Keep the original single-image v1 download compatible. A set is a separate
// manifest, built from the same reviewed print and no interactive link fields.
export const ninePrintFormats = ["square", "portrait", "story"] as const;
type PrintFormat = (typeof ninePrintFormats)[number];

export async function buildTopNineSet(input: {
  render: (format: PrintFormat) => Promise<Blob>;
  dimensions: Readonly<Record<PrintFormat, readonly [number, number]>>;
  current: () => boolean;
  caption: string;
  description: string;
  ranked: boolean;
  credit: boolean;
}): Promise<Blob | null> {
  const files = new Map<string, Uint8Array>();
  const images = [];
  let total = 0;
  for (const format of ninePrintFormats) {
    if (!input.current()) return null;
    const png = await input.render(format);
    total += png.size;
    if (!input.current() || total > MAX_PNG_BYTES) return null;
    const bytes = new Uint8Array(await png.arrayBuffer());
    const name = "top-nine-" + format + ".png";
    const [width, height] = input.dimensions[format];
    images.push({
      name,
      format,
      width,
      height,
      bytes: bytes.length,
      sha256: await sha256Hex(bytes),
    });
    files.set(name, bytes);
  }
  if (!input.current()) return null;
  const encoder = new TextEncoder();
  files.set("caption.txt", encoder.encode(input.caption));
  files.set("image-description.txt", encoder.encode(input.description));
  files.set(
    "manifest.json",
    encoder.encode(
      JSON.stringify(
        {
          schema: "composer.top-nine-set/v1",
          visibility: "local",
          ranked: input.ranked,
          maestroCredit: input.credit,
          images,
        },
        null,
        2,
      ) + "\n",
    ),
  );
  return new Blob([new Uint8Array(zip(files))], { type: "application/zip" });
}
