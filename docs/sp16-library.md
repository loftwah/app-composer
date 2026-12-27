# SP-16 sounds

The [instrument library](../public/sp16/library.js) builds all 50 kits in the browser. No downloads of recordings, pack licences or online generators are needed. Each patch sets a synthesis family, shell pitch, decay, drive, damping, sweep and resonator ratio. Every pad has a fixed noise seed. Existing Spin soundboard credits remain separate.

The 100 original grooves use artist puns as labels. They have no artist affiliation. In the score after each title, a hexadecimal digit is a sixteenth note, starting at zero. The first three tracks play kick, snare and closed hat. Each extra track starts with a pad index, then its hits. The longer variations add a turnaround at the end. Run `node --test tests/sp16-library.test.mjs` to check the scores and render every pad.

## Try a private clip

Use a small directory of local one-shots. Run the following with Python 3.9 or later, FFmpeg and FFprobe. Keep the new review folder outside any site, repository or shared drive.

```sh
python3 scripts/sp16-audition.py "/path/to/clips" "/path/to/new-review" --limit 40
```

Open the new folder’s `index.html` in a browser. Filter by session or filename, play each preview and drag a WAV into a pad. Originals stay untouched. To keep original filenames alongside numbered copies, supply `--sources file.json` containing a JSON object mapping each copy’s filename to its original path.

The review manifest records file hashes, metadata, source paths and provisional categories. Limit each run to 200 candidates or fewer. The tool skips files above 24 MiB or 15 seconds. The mono previews use 44.1 kHz audio, a short lead before the detected onset, a trimmed tail, edge fades and capped gain. MP3 files are for audition. Use the original recording for mastering.

Peak, RMS and near-full-scale counts describe the decoded mono signal. These can miss clipping on individual channels. Similarity compares the opening waveform and can miss edits, time shifts or remixes. Review matches by ear. Nothing is deleted automatically.

Session folders can include someone else’s work. Check the original source and rights to distribute the individual sound before publishing anything. The importer marks every candidate held. A community post or permission to use a sound in a track alone cannot establish those rights.
