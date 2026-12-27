# SP-16 sounds

The [instrument library](../public/sp16/library.js) builds all 56 kits in the browser. No downloads of recordings, pack licences or online generators are needed. Each patch sets a synthesis family, shell pitch, decay, drive, damping, sweep and resonator ratio. Every pad has a fixed noise seed. Existing Spin soundboard credits remain separate.

The 112 original grooves include artist puns. The names imply no affiliation. In the score after each title, a hexadecimal digit is a sixteenth note, starting at zero. The first three tracks play kick, snare and closed hat. Each extra track starts with a pad index, then its hits. The longer variations add a turnaround at the end. Run `node --test tests/sp16-library.test.mjs` to check the scores and render every pad.

## Set up your keyboard

Open [SP-16](https://spin.loftwah.com/?sp16=1) and choose **Keys**. Pick a pad in the key grid and press the key you want. If another pad already uses it, the two swap. Escape cancels a pending change. **Undo key change** switches back. Shift plays a softer hit.

| Layout | Physical rows, top to bottom | Try it for |
| --- | --- | --- |
| Grid | `1234` / `QWER` / `ASDF` / `ZXCV` | Matching the four pad rows with the left hand |
| Split | `ASDF JKL;` / `ZXCV M,./` | Kick and snare under the left hand, toms under the right |
| Home | `QWER UIOP` / `ASDF JKL;` | Keeping both hands near the typing position |
| Centre | `3456` / `ERTY` / `DFGH` / `CVBN` | Leaving space on both sides |
| Right | `7890` / `UIOP` / `JKL;` / `M,./` | Playing one-handed on the right |
| Wide | `QWERTYUI` / `ASDFHJKL` | Reaching the top row without the number keys |

These are physical US keyboard positions. On a different keyboard, choose a pad and press the physical key to learn its position. **Save layout** stores up to three personal layouts in this browser. Choose one from **Keyboard layout** to recall it. The current layout also travels with your project file. Beat links keep the listener’s own keys.

Quick pads can use the same layout. Their Keys button opens the editor. The layout switch cycles through Home, 4×4 and your SP-16 mapping. On an effects bank, the eight extra pads play Boom Bap drums. Use the arrows to switch banks without moving the pads.

## Play along

Open [Left on Bell Street](https://spin.loftwah.com/?sp16=jam&band=3) and choose **Play drumless**. Put the snare on two and four at 93 BPM. Set **Start bar** to 9 and **Loop bars** to 4 to practise the breakdown. Go back to bar 1 and set the loop to 16 for the whole song. Try the scratch on pad 15 in Keep the Receipt, then the honk on the same pad in Bin Night.

The [26 backings](../public/sp16/backing.js) use the instrument clock. Each has a key, tempo, length and playing suggestion. The longer songs have four phrases of four bars. The third phrase leaves space for a solo. Listen for the opening line again in the fourth.

For a local file, choose **Use your own backing track**. Tap the waveform to seek or use the audio controls. Mark the first beat with **In**, mark the end with **Out**, then switch on **Loop**. **Cue In** returns to the first marker. Use the 20 ms buttons to nudge the track. Set the original BPM and speed, then press **Set BPM**. At 75% speed, a 120 BPM track sets the drums to 90 BPM.

Waveforms and tempo estimates use short files up to six minutes and 32 MiB. The estimate compares attack spacing around 60 to 180 BPM using the first audio channel. Check for half or double time. Playback uses the browser’s own clock. Seeking, looping and device delays can affect timing. Local files and YouTube audio stay out of WAV exports. Check permission before streaming.

## Check a render

Run `node --test tests/sp16-voices.test.mjs` for peak, RMS, transient and relative frequency checks at 44.1 and 48 kHz. With the player served at `/sp16/`, run `node tests/sp16-catalogue.browser.mjs http://127.0.0.1:4416` with your server origin. It renders every groove and backing at both rates. Set `SP16_RENDER` to a local review directory to keep the reports and example WAVs. Run `node tests/sp16-local.browser.mjs http://127.0.0.1:4416/sp16/` for the practice player.

## Try a private clip

Use a small directory of local one-shots. Run the following with Python 3.9 or later, FFmpeg and FFprobe. Keep the new review folder outside any site, repository or shared drive.

```sh
python3 scripts/sp16-audition.py "/path/to/clips" "/path/to/new-review" --limit 40
```

Open the new folder’s `index.html` in a browser. Filter by session or filename, play each preview and drag a WAV into a pad. Originals stay untouched. To keep original filenames alongside numbered copies, supply `--sources file.json` containing a JSON object mapping each copy’s filename to its original path.

The review manifest records file hashes, metadata, source paths and provisional categories. Limit each run to 200 candidates or fewer. The tool skips files above 24 MiB or 15 seconds. The mono previews use 44.1 kHz audio, a short lead before the detected onset, a trimmed tail, edge fades and capped gain. MP3 files are for audition. Use the original recording for mastering.

Peak, RMS and near-full-scale counts describe the decoded mono signal. These can miss clipping on individual channels. Similarity compares the opening waveform and can miss edits, time shifts or remixes. Review matches by ear. Nothing is deleted automatically.

Session folders can include someone else’s work. Check the original source and rights to distribute the individual sound before publishing anything. The importer marks every candidate held. A community post or permission to use a sound in a track alone cannot establish those rights.

## Share a beat

Choose **Skins** to change the case and pads. Try [Protektahz](https://spin.loftwah.com/?sp16=1&skin=protektahz), [Loftwah The Beatsmiff](https://spin.loftwah.com/?sp16=1&skin=beatsmiff), [JR. 69 Records](https://spin.loftwah.com/?sp16=1&skin=jr-69), [OptiMystic](https://spin.loftwah.com/?sp16=1&skin=optimystic) or [Shake Down Records](https://spin.loftwah.com/?sp16=1&skin=shake-down). The artwork is an unofficial tribute.

Press **Share** beside **My beats**. **Kit + skin** opens by default. **Copy link** sends the selected factory kit and finish without pad edits or your beat. **Skin only** leaves the player’s kit alone. Try [SHIIT with Palm Springs](https://spin.loftwah.com/?sp16=1&skin=shiit&kit=6).

**Full beat → Copy link** includes the skin, kit, patterns, song order, groove, tempo, swing, mix, stored scenes, effects and active built-in backing. An untouched groove gets a short link. An edited beat carries the sequence after the hash. Keep that part of the link intact. The listener presses Play. Master and scene volume start at 55% or less.

**Copy caption** and **Share…** use the selected option. **Save PNG** makes a square post, vertical story or wide image. Only **Full beat** includes the groove, tempo and step pattern on the image. **Share image** sends just the picture. Paste the link alongside it if you want people to play along. A link preview shows the skin. The social preview service cannot read the steps from the URL fragment.

Anyone with the link can play and edit the shared beat. Local sample pads arrive silent. Key assignments, MIDI bindings, win sounds and external audio stay on your device. For a large arrangement use **My beats → Project**. Use **With samples** for a private copy when you can share the recordings.
