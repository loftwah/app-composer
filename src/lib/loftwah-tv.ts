import tv from "../data/loftwah-tv.json" with { type: "json" };
import type { Media } from "./share-library.ts";

export const sections: Record<string, [string, string]> = {
  Midnight: [
    "On air",
    "Start Barry Drop ten seconds before midnight in any time zone. Channel Hop runs for two minutes under your own music. The radio edits keep the voices and effects.",
  ],
  "Music-videos": [
    "Music videos",
    "Four full films with the original soundtracks. The ZIP includes English captions and credits.",
  ],
  Reactions: [
    "Reaction shots",
    "Give the remote to the host. Cut from the falling bloke to the cake, then give the judges a second to react. All 24 clips are silent.",
  ],
  "After-Dark": [
    "After dark",
    "The robot takes the stairs. The ceiling rail makes a better case for itself. Blood Shrine has a choir, skulls and animated blood.",
  ],
  Beats: [
    "Drum machines",
    "Watch the beat move between two machines. Try the SHIIT skin on the SP-16 or put the wheel on screen.",
  ],
  Games: [
    "Sports break",
    "Go from a barrel to five basketball courts in under a minute.",
  ],
  Vertical: [
    "Phone cuts",
    "Full portrait versions of both shorts, plus the pigeon story in under 20 seconds.",
  ],
  Radio: [
    "Broadcast kit",
    "Drop a WAV under the matching film at 0:00 with its original sound muted. For the transparent transition, switch scenes at 400 ms.",
  ],
};
export const titles: Record<string, string> = {
  "Get-Weird": "Get Weird",
  "Black-Glass": "Black Glass",
  "Change-the-Default": "Change the Default",
  "Who-Gets-the-Change": "Who Gets the Change? (Encore Cut)",
  "Barry-Drop": "Barry Drop",
  "Channel-Hop": "Channel Hop",
  "Barry-Radio-Edit": "Chance of Barry · no music",
  "Wash-Cycle-Radio-Edit": "The Wash Cycle · no music",
  "Barry-No-Music": "Barry · voices and effects",
  "Wash-Cycle-No-Music": "Pigeons · voices and effects",
  "01-womp-womp": "Womp womp",
  "02-radio-squelch": "Radio squelch",
  "03-relay-click": "Relay click",
  "06-scratch-stop": "Scratch stop",
  "one-beat": "One beat. Two machines.",
  sp16: "SP-16 · SHIIT",
  mp16: "MP-16 · Dusty 12",
  "Chance-of-Barry-9x16": "Chance of Barry · portrait",
  "The-Wash-Cycle-Vertical": "The Wash Cycle · portrait",
  "Loftwah-Pro-Bodyboarding-One-More-Wave": "One More Wave",
  "humanoid-fall": "Robot vs stairs",
  "rail-deploy": "Rail deployment",
  "dawn-hero": "First light",
  asmr: "Too close to the mic",
  bass: "Drum and bass",
  bed: "Back to bed",
  cake: "Barry vs cake",
  chapel: "The congregation",
  cook: "A splash of blood",
  deep: "Deep house",
  fall: "Free fall",
  feet: "Cold feet",
  forecast: "Melbourne forecast",
  garage: "UK garage",
  holy: "Saint Barry",
  house: "House",
  judges: "The judges",
  office: "Office gossip",
  pair: "Rooftop meeting",
  pool: "The splash",
  portal: "Colour tunnel",
  redcar: "The red car",
  remote: "Change the channel",
  salt: "The chef",
  stadium: "Bodyboarding in blood",
  tech: "Two birds, one keyboard",
  wash: "Car wash",
};
export const releases: Record<
  string,
  { artist: string; album: string; url: string }
> = {
  "Get-Weird": {
    artist: "Loftwah",
    album: "The Good Stuff",
    url: "https://fm.loftwah.com/album/the-good-stuff/?video=get-weird-20fdf285.mp4",
  },
  "Black-Glass": {
    artist: "LoftwahFM",
    album: "Refined",
    url: "https://fm.loftwah.com/album/refined/?video=black-glass-b45df1af.mp4",
  },
  "Change-the-Default": {
    artist: "Loftwah",
    album: "Who Keeps the Map?",
    url: "https://fm.loftwah.com/album/who-keeps-the-map/?video=change-the-default-rhythm-1becbd4f.mp4",
  },
  "Who-Gets-the-Change": {
    artist: "Loftwah",
    album: "Who Keeps the Map?",
    url: "https://fm.loftwah.com/album/who-keeps-the-map/?video=who-gets-the-change-encore-12d59070.mp4",
  },
};
export const source = "/share/downloads/";
export const tvPacks = tv.parts.slice(1).map((pack) => ({
  ...pack,
  title: sections[pack.group]![0],
  intro: sections[pack.group]![1],
  clips: pack.items.map((item) => {
    const [stem, ext] = item.name.split(".") as [string, string];
    return {
      ...item,
      release: releases[stem],
      stem,
      ext,
      title: titles[stem] ?? stem.replaceAll("-", " "),
      file: source + item.name,
      thumb: ext === "mp4" ? "/share/tv/" + stem + ".jpg" : undefined,
    };
  }),
}));
export const tvMedia: Media[] = tvPacks.flatMap((pack) =>
  pack.clips
    .filter((c) => ["mp4", "wav", "webm"].includes(c.ext))
    .map((c): Media => ({
      title: c.title,
      project: c.release?.artist === "LoftwahFM" ? "loftwahfm" : "loftwah",
      kind: c.ext === "wav" ? "audio" : "video",
      category: "Loftwah TV",
      tags: [pack.title, c.audio ? "sound" : "silent", c.stem],
      width: c.width ?? undefined,
      height: c.height ?? undefined,
      seconds: c.seconds,
      detail: c.release
        ? c.release.artist + " · " + c.release.album + " · Music video"
        : pack.intro,
      credit: c.release?.artist ?? "Loftwah",
      href: c.release?.url ?? "/share/picks/shorts#" + c.stem,
      file: c.file,
      thumb: c.thumb,
      captions: pack.clips.find((a) => a.stem === c.stem && a.ext === "vtt")
        ?.file,
    })),
);
