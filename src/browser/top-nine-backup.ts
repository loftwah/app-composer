import { MAX_PACKAGE, unzip, zip } from "../../lib/launch-kit/archive.mjs";
import { readNineDraftFile, draftFileName } from "../lib/share-experience-draft.ts";
import { coverWorkingMax, sniffCover } from "../lib/top-nine-cover.ts";
import type { DeviceCover } from "./top-nine-device-draft.ts";

export async function makeBackup(file: string, covers: (DeviceCover | null)[]) {
  const files = new Map([[draftFileName, new TextEncoder().encode(file)]]);
  for (const [index, cover] of covers.entries()) {
    if (!cover) continue;
    const suffix = cover.focus == null || cover.focus === 50 ? "" : `-${cover.focus}`;
    files.set(`photo-${index + 1}-${cover.fit}${suffix}.png`, new Uint8Array(await cover.blob.arrayBuffer()));
  }
  return new Blob([new Uint8Array(zip(files))], { type: "application/zip" });
}

export async function openBackup(file: File) {
  if (file.size > MAX_PACKAGE) throw Error("Too large");
  const files = unzip(new Uint8Array(await file.arrayBuffer()));
  const { draft } = readNineDraftFile(new TextDecoder("utf-8", {fatal:true}).decode(files.get(draftFileName)));
  if (!draft) throw Error("Missing board");
  files.delete(draftFileName);
  const covers: (DeviceCover | null)[] = Array(9).fill(null);
  for (const [name, data] of files) {
    const match = /^photo-([1-9])-(contain|cover)(?:-(100|[1-9]?[0-9]))?\.png$/.exec(name);
    const dimensions = sniffCover(data);
    if (!match || dimensions?.kind !== "png" || Math.max(dimensions.width, dimensions.height) > coverWorkingMax)
      throw Error("Invalid photo");
    const index = Number(match[1])-1;
    if (covers[index] || draft.approvedCovers?.[index] || !draft.items[index]) throw Error("Invalid slot");
    const blob = new Blob([new Uint8Array(data)], {type:"image/png"});
    const image = new Image();
    const url = URL.createObjectURL(blob);
    try {
      image.src = url;
      await image.decode();
      if (image.naturalWidth !== dimensions.width || image.naturalHeight !== dimensions.height) throw Error("Invalid dimensions");
    } finally {
      URL.revokeObjectURL(url);
    }
    covers[index] = { blob, focus: Number(match[3] ?? 50), fit: match[2] === "contain" ? "contain" : "cover" };
  }
  return { draft, covers };
}
