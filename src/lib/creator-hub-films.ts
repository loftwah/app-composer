// Only the two cuts and their shared transcript on the public release page.
// A different file in the same directory is not part of this release.
export const workshop = {
  source: "/release/profile-and-guestbook#film",
  revision: "0c2f5e3e4c6ce31ac638f50d67b63de4570e7e3d",
  credit: "Music by LoftwahFM · Pixel Box Theory",
  transcript: "/creator-hub/workshop-film-20261117.txt",
  transcriptSha:
    "1c71cc958f09f1386ab6e4b39d63b55c084d911ea314553c1a559a30aaa12542",
  cuts: [
    {
      name: "Landscape",
      path: "/creator-hub/workshop-film-20261117",
      width: 1280,
      height: 720,
      bytes: 2652001,
      sha256:
        "5b195fe117e6d2f9bec43715ab575d71e9380d9901567cc2f4302660521bc442",
      posterSha:
        "8827594a97fb83d39460b90bf3bedebbdaa17a614d51c1157a4261375adc90ee",
    },
    {
      name: "Portrait",
      path: "/creator-hub/workshop-portrait-20261117",
      width: 720,
      height: 1280,
      bytes: 2731359,
      sha256:
        "a9939bcad544570c0f35259a4a6f9b70acad630920eeb1e4a54eada191e2f0d2",
      posterSha:
        "f5a19c65889189f9963d0360b99e3dea8a50e43fcd04f61e95d737c0201fc502",
    },
  ],
} as const;

// A release page and a file name alone cannot identify a reviewed cut.
export function verifiedWorkshopCut(
  media: { cut?: (typeof workshop.cuts)[number] },
  files: Map<string, string>,
  attachments: Map<string, string>,
) {
  const match = (encoded: string | undefined, expected: string) =>
    !!encoded &&
    Array.from(atob(encoded), (c) =>
      c.charCodeAt(0).toString(16).padStart(2, "0"),
    ).join("") === expected;
  const cut = media.cut;
  return (
    !!cut &&
    match(files.get(cut.path + ".mp4"), cut.sha256) &&
    match(files.get(cut.path + ".jpg"), cut.posterSha) &&
    match(attachments.get(workshop.transcript), workshop.transcriptSha)
  );
}
