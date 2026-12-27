export interface DrumFeature {
  title: string;
  description: string;
  src: `/media-studio/watch/${string}.mp4` | `/drum-machines/${string}.mp4`;
  poster: `/drum-machines/${string}`;
  captions: `/drum-machines/${string}.vtt`;
  transcript: `/drum-machines/${string}.txt`;
  seconds: number;
  published: string;
}

export const drumFeature: DrumFeature | null = {
  title: "One beat. Two machines.",
  description: "Follow the kick, snare and hi-hat from the Loftwah FM SP-16 in Spin to the Loft MP-16 in Spawn.",
  src: "/drum-machines/one-beat.mp4",
  poster: "/drum-machines/one-beat.jpg",
  captions: "/drum-machines/one-beat.vtt",
  transcript: "/drum-machines/one-beat.txt",
  seconds: 29.7,
  published: "2026-12-27",
};
