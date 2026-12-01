# Tinnitus Lab launch handoff

## Share

- [Live project and fictional workbench](https://composer.loftwah.com/tinnitus-lab)
- [Source-backed field note](https://composer.loftwah.com/articles/tinnitus-lab)
- [Composer Share artwork](https://composer.loftwah.com/share?tag=tinnitus-lab)
- [AI roadmap share kit](https://composer.loftwah.com/campaign/tinnitus-lab-20261201/ai-roadmap-share-kit-20261201.zip) with new editorial cards and post copy. [Image and render provenance](https://composer.loftwah.com/campaign/tinnitus-lab-20261201/ai-roadmap-sources-20261201.json).
- [Original launch kit](https://composer.loftwah.com/campaign/tinnitus-lab-20261201/share-kit-20261201b.zip) with four graphics, posting copy, an architecture diagram, a 2:40 presenter script, provisional SRT, podcast and live demo adaptations, and the finished short
- [Silent 22-second walkthrough](https://composer.loftwah.com/campaign/tinnitus-lab-20261201/workbench-preview-20261201.mp4)

## Design and edit sources

- [Design studies](design-studies.html) contains 64 low-fidelity wireframes across eight views. Open the downloaded HTML in a browser. Rankings are editorial judgements based on task visibility, proximity of evidence and phone reading order.
- [Raw browser recording](workbench-session.webm) is the 14.96-second, 1440 × 960, video-only Chrome capture used in the short. It shows a local pre-release build with fictional examples. The current site uses shorter comfort labels on phone.
- [Video render script](../../.artwork/tinnitus-lab/render-preview.py) takes the raw WebM and a destination MP4. It uses first-party artwork, the stored App Composer typeface, FFmpeg, Pillow and fontTools.
- [Artwork source and hashes](https://composer.loftwah.com/campaign/tinnitus-lab-20261201/sources-20261201.json) identifies the source of the campaign graphics.

```sh
python3 .artwork/tinnitus-lab/render-preview.py docs/tinnitus-lab/workbench-session.webm output/tinnitus-lab-walkthrough.mp4
```

| Source | SHA-256 |
| --- | --- |
| Design studies | `9bb748915333e57652189ca614d3d8eb9aa2e6b71dfce20da8563204d42fe962` |
| Raw recording | `4989b2c232c85c5eafefcf5b9ba9866861e630961d28b8df59e98d3510b0e6c5` |

## Release and next work

[Production verification](https://github.com/loftwah/app-composer/issues/1526#issuecomment-7304624365) records the public launch. [#1526](https://github.com/loftwah/app-composer/issues/1526) and its linked issues track Clef and participant evaluations, clinical review, audio and private data research. The owner-led case study and identifiable presentation require explicit approval. The public walkthrough uses fictional data and contains no audio track.
