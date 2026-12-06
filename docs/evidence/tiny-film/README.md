# A tiny film you can rebuild

[Open the live article](https://maestro.loftwah.com/articles/rebuild-a-tiny-film). Choose **Dispatch**, press Space on the video, seek with the right arrow, then pause and choose **Remotion**. The browser opened the 15-second original clip, decoded all three English caption cues and reached the Remotion heading underneath the chapter rail. **Solid controls** persisted after reload. [Replay the live route](film-play-and-chapter.webm)

| View | Before | Live |
| --- | --- | --- |
| 390 px | [Film and article](before-390.webp) | [Film](after-390.webp) · [Chapter landing](navigation-390.webp) · [Solid](solid-390.webp) |
| 1440 px | [Film and article](before-1440.webp) | [Film](after-1440.webp) · [Chapter landing](navigation-1440.webp) |

The chapter controls had named 44 px targets. The live browser had zero horizontal overflow at 195, 320, 390, 440 and 1440 px. At 390 and 440 px the wrapped 144 px rail initially covered part of the heading. In the corrected release the headings landed at 156 px, clear of the rail. The same shared control keeps short and narrow windows in document flow. [Chapter clearance correction](https://github.com/loftwah/app-composer/pull/2077)

| Chromium sample | 390 px prior → new | 1440 px prior → new |
| --- | ---: | ---: |
| MP4 requests before playback | 3 → 0 | 3 → 0 |
| Space to observed playback | 376 → 500 ms | 204 → 219 ms |

Opening Dispatch requested Dispatch only. It exchanged up-front metadata loading for a longer first Play in these individual samples. Original clip and caption sources stayed the same. The rendered [five-page A4 PDF](tiny-film-print.pdf) contains the three posters and readable body text. Its SHA-256 is `0017b7978c4b34143a9a43e12e4aa6c63862febe77ae11c26254d4b624d4ad1e`. It is the browser’s print output, with the site’s dark colours and exposed poster controls.

Production source `cfd2ddae8e421432ab14d85b7aca80537e9ed7cf`, Worker `c264c8e9-1f86-4675-8f59-22d455cb0121`. The guarded release passed in 78.8 s. One overlapping prerender attempt failed and the subsequent shared release served the exact intended tree. [First film update](https://github.com/loftwah/app-composer/pull/2075) · [Owning article issue](https://github.com/loftwah/app-composer/issues/2029)
