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

export const drumFeature: DrumFeature | null = null;
