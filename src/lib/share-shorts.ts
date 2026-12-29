import type { Media } from "./share-library.ts";

export const shortsPage = "/share/picks/shorts";
export const shortsZip = "/share/downloads/Loftwah-Shorts.zip";
export const shortFiles = new Map([
  ["Chance-of-Barry.mp4", 62579899],
  ["The-Wash-Cycle.mp4", 80373702],
  ["Loftwah-Shorts.zip", 142953963],
]);
export const shorts: Media[] = [
  {
    title: "Chance of Barry",
    file: "/share/downloads/Chance-of-Barry.mp4",
    thumb: "/share/barry.jpg",
    seconds: 31.75,
    detail: "Someone keeps changing the channel. Barry keeps falling into the next show.",
    tags: ["barry", "spin", "weather"],
  },
  {
    title: "The Wash Cycle",
    file: "/share/downloads/The-Wash-Cycle.mp4",
    thumb: "/share/wash-cycle.jpg",
    seconds: 53.5,
    detail: "Two pigeons work out how to keep customers coming back to the car wash.",
    tags: ["pigeons", "car wash"],
  },
].map((item, i) => ({
  ...item, kind: "video", category: "Shorts", project: "loftwah",
  width: 1920, height: 1080, credit: "Loftwah",
  href: shortsPage + "#film-" + (i + 1),
  tags: [...item.tags, "3D", "comedy", "Loftwah TV"],
}));
