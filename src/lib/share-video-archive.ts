import archive from "../data/video-archive.json" with { type: "json" };
import exports from "../data/video-exports.json" with { type: "json" };
import type { Media } from "./share-library.ts";

// Only named public releases belong here. Never expand an owner's Studio inventory.
export const videoSources: Record<string, string> = {
  "studio-showcase": "/media-studio/watch/media-studio-showcase.mp4",
  "pippa-clip": "/media-studio/demos/pippa-clip-workflow-20261115.mp4",
  "after-hours-trim": "/media-studio/demos/after-hours-audio-trim-20261115.mp4",
  "paper-light": "https://media.loftwah.com/p/Na9FNUB_VhzZ7zA9/media",
};

export function videoArchive(webFile: (path: string) => Media): Media[] {
  const rows: Media[] = [];
  function add(
    title: string,
    file: string,
    project: string,
    category: string,
    href = file,
    seconds?: number,
  ) {
    rows.push({
      title,
      file,
      project,
      category,
      href,
      seconds,
      kind: "video",
      detail: category,
      tags: [category],
    });
  }
  for (const { name, seconds } of exports) {
    const music = name.startsWith("mirrors");
    const title = name
      .replace(".mp4", "")
      .replace("mirrors-twice-", "Mirrors, twice. · ")
      .replaceAll("-", " ");
    const file = "/media-studio/watch/" + name;
    add(
      title,
      file,
      music
        ? "loftwahfm"
        : name.startsWith("Spin")
          ? "spin"
          : name.startsWith("Protocol")
            ? "protocol-11"
            : name.startsWith("Cost")
              ? "cost-of-living"
              : name.startsWith("Nothin")
                ? "nothin-but-net"
                : "loftwah",
      music ? "Music shorts" : "Short films",
      file,
      seconds,
    );
  }
  for (const [path, title] of [
    ["social/no-ones-coming-v1/no-ones-coming-short.mp4", "No One’s Coming"],
    ["social/refined-v2/after-hours-wide.mp4", "After Hours"],
    ["studio/night-signal-motion-v1.mp4", "Night Signal"],
  ] as const)
    add(title, "https://fm.loftwah.com/" + path, "loftwahfm", "Music shorts");
  for (const [slug, title] of Object.entries(archive.studio)) {
    const href = "https://media.loftwah.com/p/" + slug;
    add(title, href + "/media", "composer-media-studio", "Studio films", href);
  }
  for (const path of archive.paths) {
    const { project, title } = webFile(path);
    const name = title
      .replace(/\.(mp4|webm)$/, "")
      .replace("house-robot", "The House Is the Robot")
      .replaceAll("-", " ");
    add(name[0]!.toUpperCase() + name.slice(1), path, project, "Archive");
  }
  return rows;
}
