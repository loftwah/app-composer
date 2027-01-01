# Take four bars into a DAW

Put [Four-bars.mid](../public/drum-machines/daw/Four-bars.mid) on a drum track at 92 BPM. Change the first snare from 38 to 37. Save and reopen the session. You should hear a rim on beat two and a snare on beat four. The [illustrated guide](https://composer.loftwah.com/articles/drum-machines#daw) shows both IAC buses and the full note table.

## Spin SP-16

Use [Spin](https://spin.loftwah.com/?sp16=1) → My beats → Import project with [Four-bars.json](../public/drum-machines/daw/Four-bars.json) to play Spare Change. The last four steps include the snare, snare, rim and snare fill. My beats → MIDI prints the audible arrangement on the output map and channel. Set those on the MIDI page before exporting. Drums on 10 matches older exports. Linear on 10 puts the snare on 37. Legacy input applies the old learned-note overrides to Linear. Custom swaps occupied notes so every pad keeps an address.

For a controller, connect one input and select Instrument. Pick a pad, press Learn pad and play a key. To record Spin in a DAW, use Controller with a connected output. Both plays local drums and sends them. Press Play once to print a single pass without catching the next downbeat. Turn off Send pads or Send loop to isolate a part. Thru forwards mapped incoming strikes and starts off. Keep it off if your DAW echoes input. Disconnect restores local pad sound. Port choices stay in this browser. You still need to connect after reopening.

Send emits Start, six clocks per sixteenth and Stop. Follow reads Start, Continue, Stop and Song Position Pointer in sixteenths. It waits for incoming ticks and stops after 600 ms without a pulse. It leaves manual BPM alone. Restart the sender after a disconnect. Use Internal for a file transfer. Keep the tab visible when routing MIDI.

Preview accepts type 0 and 1 MIDI with beat divisions up to 4 MB. Select one track and channel. The first tempo applies to the whole clip. Note lengths, controllers and later tempo changes are discarded. Swing and repeats become performance timing. The grid accepts one event per pad per step with offsets up to half a step. Even rolls of matching velocity may fit as repeats. Check skipped events before replacing. Clips round up to one, two, four or eight bars. Longer clips need splitting. Use Undo after a mistaken replacement.

Group WAVs renders kicks and sub, snare family, hats and remaining percussion at 44.1 kHz, 16-bit stereo. Allow four downloads. Each starts on the same downbeat and ends with three seconds of tail. Solo and mute apply. Backing stays out. Shared clipping, sends and chokes mean separate passes need not sum to the stereo master. Use My beats → WAV for the full mix. Use Project for edits or With samples for a private copy containing your recordings. Refresh Install offline between sets.

## Loft MP-16

[Open Spawn](https://www.spawn.co/@loftwah/loft-mp-16). In v71, Guide → Beat File → Save File can include personal samples. Keep that file on your machine. In the v73 build room, Notes for Spin writes ordinary Bank A notes without recordings. The game frame denied MIDI permission. Neither route streams MIDI.

In Spin, preview the JSON on the MIDI page. Select one track, then replace the pattern. After editing in the DAW, import the MIDI in Spin and choose MP-16 Notes. Open a spare beat in Spawn, use Guide → Beat File → Load Beat and listen to Dusty 12. Save your current beat first. Undo reverses the load. Other banks, alternate modes, pad edits, mix, mutes, custom groove templates and sample data do not transfer. Extra percussion is approximate. Use the original WAV for a sound reference.

## Interchange v1

Spin project version 1 is the editable source. Each pad carries its sample ID, mute, solo, gain, pan, pitch, trim and choke group. Pattern hits carry a zero-based pad and sixteenth, signed offset in steps, unit velocity and chance, and repeat count. A nonempty chain supplies playback order. The project owns tempo, swing, humanisation and mix. Device IDs stay outside it.

The MP notes envelope uses mpNotes 1, bpm, swing, seq and list. A sequence holds bars and tracks. Each track carries shift and notes in the existing MP tuple order of tick, pad, velocity, mode, base, timing correction and duration. Timing is 96 PPQN. Return files use the full empty MP project shape with one populated sequence, no clips and timing baked into ticks.

Standard MIDI uses 480 PPQN on export. Channels are numbered 1–16 in the UI. Drum notes by Spin pad are 36, 38, 42, 46, 39, 37, 45, 50, 56, 70, 49, 51, 35, 75, 76 and 81. The corresponding one-based Dusty pads are 1, 3, 5, 7, 8, 4, 9, 10, 15, 14, 12, 6, 2, 16, 11 and 13. Dusty’s ghost kick takes the sub slot. A rendered WAV contains no editable notes.

Run `node scripts/drum-fixture.mjs` and `node --test tests/sp16-transfer.test.mjs` from the repository root. Expect 48 note-ons, a 64-step loop and no skipped notes. The fixture uses the published step positions with fixed velocities per role and straight timing.

## Loft Drums 0.3.0 for Apple silicon

The local development package contains a VST3 instrument and a stereo Audio Unit with optional extra outputs. No public notarised binary is available. The builds use JUCE 9.0.7 at commit 2c30378c68f3a28774cb91b27bd2321992767d96 under [AGPLv3](https://www.gnu.org/licenses/agpl-3.0.html). The Spin voices come from this repository. Dusty 12 uses the [listed CC0 recordings](../native/drums/credits.tsv) with pitch shifts, gain and sample reduction. Get the original PhaseForge Free CC0 Collection ZIP separately. The build verifies the archive and each source file. Keep that collection out of the repository.

From the root on a Mac with Xcode, Node, CMake, Python 3, NumPy and SoundFile, set JUCE and PHASEFORGE to the absolute paths of the framework checkout and source ZIP. Use an empty build directory.

```sh
cmake -S native/drums -B output/loft-build -DCMAKE_BUILD_TYPE=Release -DJUCE="$JUCE" -DPHASEFORGE="$PHASEFORGE"
cmake --build output/loft-build --config Release -j 6
```

For the offline checks, build the DrumProbe target with `cmake --build output/loft-build --target DrumProbe --config Release`. Run the resulting DrumProbe executable with a short mono or stereo WAV path. It exercises six sample rate and buffer pairs, all drum outputs, embedded recall, damaged state and a missing file.

Close the host. Under output/loft-build/LoftDrums_artefacts/Release, sign your own local builds with your development identity or ad hoc for local testing. Copy Loft Drums.component from AU to ~/Library/Audio/Plug-Ins/Components and Loft Drums.vst3 from VST3 to ~/Library/Audio/Plug-Ins/VST3. Back up earlier bundles first. Reopen the DAW, rescan and search for Loft Drums. Run `auval -v aumu Ld16 Lftw`. If the old version persists, refresh the component timestamp and restart the host. Check architecture and signatures before retrying. Leave Gatekeeper enabled.

Select Spin export for the example MIDI. MP linear expects Bank A in pad order starting at 36. Choose Dusty 12 to hear the alternate bank. Its on-screen pads stay in Spin role order. Use ZXCV, ASDF, QWER and 1234 with the editor focused. Select a pad then toggle steps 1–16. Enable Host sequencer and start playback to repeat that bar. Disable it when playing a clip. Map Drive by name because AU and VST3 indexes differ. Separate outputs sends each drum to its own enabled stereo pair with fallback to Main. Connect those pairs in the host first.

Embed WAV in session stores up to five seconds per pad, folded to mono. The session then contains that audio. Share only with permission. Factory pad removes the override. If state is damaged, reopen a backup or embed the WAV again. The instrument accepts MIDI and makes audio. It has no MIDI output. Use a DAW clip for longer arrangements. Full web projects, MP programs, custom mixer effects and skins do not load into this build.

### Take a kit to another session

Stop playback. Select a pad, change its steps and choose **Save kit + samples**. Give the file a name ending in `.loftkit`. The file includes your embedded sounds, so keep it private unless you have permission to share them. It also stores the 16-step grid, selected bank, note map, levels, tuning, trim, pan, swing, Drive, output mode and sequencer switch. DAW clips, tempo, output connections and automation stay with the session.

Open the other instance and back up its kit first. **Load kit + pattern** replaces the current settings. Check the note map and audio routing before you start the host. If a file fails validation, the current kit stays in place. Choose a saved Loft Drums kit. A Spin JSON project or a MIDI file belongs in the transfer workflow above.

Keep a copy of your project before updating. To roll back, close the host, replace both bundles with the earlier pair, rescan and open the earlier project copy. The older reader cannot open v2 state. To uninstall, remove just those two bundles while the host is closed and rescan.

REAPER 7.86 on macOS 26.6.2 loaded AU and VST3, changed the first snare to a rim and automated Drive. A fresh 92 BPM render matched all 548,832 stereo frames at 48 kHz. The 0.2.1 build recalled the 0.1.0 project. Pluginval level 5 exercised both formats at 44.1 and 48 kHz with 64, 128 and 256 sample blocks. These are software tests. Physical latency, Logic, Live, FL Studio, Intel and Windows hosts remain unverified.

## Check the clip that comes back

Export just the edited MIDI clip from bar one. Leave the tempo at 92 BPM and include the tempo event. Run this local check from the repository root with Node 26. The file stays on your machine.

```sh
node scripts/check-drum-return.mjs "/path/to/edited.mid"
```

Expect 48 hits, including the rim at velocity 120 on beat two. The check accepts a single channel and reports its number. Set Receive in Spin to match. It compares note numbers, velocities and start times with the example, allowing up to 10 ms of movement per strike. It ignores note lengths, later tempo changes and effects. Listen to the bounce to check those.

If you see an extra hit, trim any test note before the downbeat. If the rim still reads 38, save the edit and export the selected clip again. If timing fails, switch off automatic groove and quantisation for the file test.

## Choose a host

| Mac host | Where to start | Verified scope |
| --- | --- | --- |
| REAPER 7.86 on Apple silicon | Import onto a track with Loft Drums. Pick Spin export. Disable Host sequencer. | AU and VST3 file playback and bounce. Chrome 159 and IAC recording on channel 2 at 48 kHz with a 512-frame buffer. The example file uses channel 10. |
| Ableton Live | Use a MIDI track with a drum instrument. Check its drum rack assigns 37 to a rim. | Untested |
| Logic Pro | Use a software instrument track. Check the kit or load the Audio Unit. | Untested |
| FL Studio | Load the MIDI into a drum instrument and inspect the notes in the piano roll. | Untested |

## Route a Windows PC

On a PC with Windows MIDI Services and the [Microsoft MIDI Console](https://github.com/microsoft/MIDI/blob/main/docs/tools/console/index.md#loopback-endpoints), create two temporary pairs. These instructions follow the vendor reference. Windows playback is untested.

```powershell
midi loopback create --name-a "Spin out" --name-b "DAW in"
midi loopback create --name-a "DAW out" --name-b "Spin in"
midi loopback list
```

Choose Spin out as the browser output and DAW in as the recording input. Record one pass. Disarm the track and turn the Spin output off. Send the clip to DAW out and listen on Spin in. Keep Thru off. If the ports are missing, reconnect MIDI and refresh the host device list. Use the file route if the console lacks these commands.

These pairs last until the MIDI service restarts. To finish sooner, disconnect both apps and run `midi loopback remove --association-id "{ID}"` once for each new pair, replacing the placeholder with the corresponding ID from the list.
