# Count me in.

A fresh brief for the [Animate pilot](../README.md). Show a creator opening a
real Paperwork sample, adding a fictional annotation and saving a usable PDF
in a 15-second portrait film. The three images are frozen captures from the
public app and its exported PDF. In the film, the last shot crops the exported
page to its heading and annotation. The original image shows the full page.

In an owned scratch directory, copy these sources and the repository's
`public/resources/v1/fonts/SpaceGrotesk.ttf` into the same folder. Use the pinned
Animate runner and environment from the [parent README](../README.md).

```sh
python3 embed.py
python3 score.py
node "$ANIMATE_RUNNER" "$PWD" --workers 2 --no-audio --format 9:16
ffmpeg -i score.wav -af 'loudnorm=I=-16:TP=-2:LRA=9' -c:a aac -b:a 160k -ar 48000 score.m4a
ffmpeg -i renders/final.mp4 -i score.m4a -map 0:v:0 -map 1:a:0 -c copy -t 15 -movflags +faststart count-me-in.mp4
```

For a new capture, run `node /path/to/capture.mjs /path/to/output` from an
existing Playwright workspace. The capture uses Chrome, pdftoppm and pdftohtml.
It opens a fictional sample and checks the annotation in the downloaded PDF.
New captures from production can differ from the frozen source.

[Play the released film](https://composer.loftwah.com/articles/rebuild-a-tiny-film#the-same-method-on-a-real-pdf)
· [Measured result](../../../public/benchmarks/animate-01/paperwork.json)
