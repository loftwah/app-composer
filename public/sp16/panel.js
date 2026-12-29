export const btn = (id, label = id) =>
  `<button data-do="${id}">${label}</button>`;
export const select = (id, label) =>
  `<label>${label}<select id="sp-${id}"></select></label>`;
export const range = (k, label, max = 1, min = 0, step = 0.01) =>
  `<label>${label} <output></output><input aria-label="${label}" type="range" data-var="${k}" min="${min}" max="${max}" step="${step}"></label>`;
const tab = (id, label) => `<button data-view="${id}">${label}</button>`;
const row = (...items) => `<div class="sp-row">${items.join("")}</div>`;
const dial = (k, label, max, min, step) =>
  `<div class="sp-dial">${range(k, label, max, min, step)}</div>`;
const fader = (key, name) =>
  `<div><button data-mix="${key}" aria-label="Mute ${name}" title="Mute or restore ${name}">${name}</button><output></output><input aria-label="${name} volume" type="range" data-var="${key}" min="0" max="1" step=".01"></div>`;
export const panel = `
<div class="sp-head"><b>LOFTWAH <i>FM</i> /// SP-16 <small>Portable Rhythm Machine</small></b>
<button data-do="perform" aria-pressed="false">Perform</button>${btn("board", "Quick pads")}${tab("jam", "Play along")}${tab("library", "Sound library")}${tab("beats", "My beats")}${tab("share", "Share")}${btn("expand", "Expand")}${btn("hide", "Wheel ↗")}</div>
<div class="sp-top"><div id="sp-lcd"><strong></strong><div></div><span></span> <canvas id="sp-meter" width="144" height="8" aria-label="Instrument peak · −48 to 0 dBFS"></canvas><em></em></div>
${dial("bpm", "BPM", 240, 40, 0.1)}${dial("volume", "Master", 1, 0, 0.01)}${btn("panic", "STOP ALL")}</div>
<div class="sp-mix">${fader("drumVolume", "Drums")}${fader("clickVolume", "Click")}${fader("bandVolume", "Backing")}</div>
${row(btn("play", "▶ Play"), btn("stop", "■ Stop"), btn("record", "● Rec"), btn("overdub"), btn("undo"), btn("redo"), btn("metro", "Metronome"), btn("tap", "Tap tempo"), btn("repeat"), btn("layer", "Layer"), btn("cut", "Cut"), btn("talk", "Talk"))}
<div class="sp-body"><section>
${row(select("kit", "Kit"), select("preset", "Groove"))}
<div id="sp-pads">${Array.from({ length: 16 }, (_, j) => `<button data-hit="${j ^ 12}"><span>${String((j ^ 12) + 1).padStart(2, 0)} <kbd></kbd></span><b></b><small></small></button>`).join("")}</div>
${row(btn("mute"), btn("solo"), btn("levels", "16 levels"), btn("bank", "Bank B"), btn("surprise", "Surprise me"))}
</section><section>
${row(tab("pads", "Steps"), tab("edit", "Sample"), tab("feel", "Timing"), tab("fx", "FX"), tab("spin", "Spin"), tab("live", "Live"), tab("midi", "MIDI"), btn("agent"), tab("keys", "Keys"), tab("skins", "Skins"))}
<div class="sp-page" data-page="pads">
${row(...[..."ABCD"].map((a, i) => btn("p" + i, a)), select("when", "Switch"), select("length", "Bars"))}
${row(select("track", "Pad"), select("bar", "Bar"), btn("fill"), btn("clear", "Clear pattern"))}
<div id="sp-steps">${Array.from({ length: 16 }, (_, i) => `<button data-step="${i}">${i + 1}</button>`).join("")}</div>
<div class="sp-orbit" role="group" aria-label="Arrange selected pad in this bar">
<label>Hits<select id="sp-density">${Array.from({ length: 16 }, (_, i) => `<option ${i === 3 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label>
<button data-do="spread" title="Replace this pad’s hits in the current bar with evenly spaced hits">Spread</button>
<button data-do="earlier" aria-label="Rotate selected pad one step earlier in this bar">←</button>
<button data-do="later" aria-label="Rotate selected pad one step later in this bar">→</button>
</div>
${row(range("brush.velocity", "Velocity"), range("brush.chance", "Chance"), range("brush.repeat", "Ratchet", 8, 1, 1), range("brush.offset", "Nudge", 0.5, -0.5))}
${row(btn("ghost"), btn("accent"), btn("double", "Double loop"), select("dest", "To"), btn("copy", "Copy pattern"))}
${row('<label>Song order<input id="sp-song" maxlength="32" placeholder="AABC"></label>', btn("chain", "Set chain"), btn("reset", "Original groove"))}
</div>
<div class="sp-page" data-page="edit" hidden>
${row(select("target", "To pad"), btn("swap"), btn("clone", "Copy"), btn("lock"), btn("erase", "Clear pad"), '<input id="sp-color" type="color" aria-label="Pad colour">')}
${row('<label>Import audio<input type="file" multiple id="sp-file" accept="audio/*"></label>', btn("listen", "Audition"), select("zoom", "Zoom ×"))}
<canvas id="sp-wave" width="512" height="74" aria-label="Sample waveform"></canvas>
${row(range("pad.start", "Start", 0.999, 0, 0.001), range("pad.end", "End", 1, 0.001, 0.001), range("pad.pitch", "Pitch", 24, -24, 0.01), range("pad.volume", "Level"), range("pad.attack", "Attack", 2), range("pad.decay", "Fade", 4), range("pad.pan", "Pan", 1, -1), range("pad.group", "Choke", 16, 0, 1))}
${row(btn("reverse"), btn("normalise"), btn("trim"), btn("zero", "Zero crossing"), select("slice", "Slices"), btn("markers", "Clear marks"), btn("chop", "Slice to pads"))}
</div>
<div class="sp-page" data-page="feel" hidden>
${row(range("swing", "Swing · 0 straight", 50, 0, 1), range("quantise", "Rec quantise"), range("human", "Timing ms", 50, 0, 1), range("variation", "Velocity"), range("pad.groove", "Pad groove"))}
${row(select("feel", "Feel"), select("division", "Swing grid"), select("sub", "Repeat"), btn("half", "½ BPM"), btn("twice", "2× BPM"), btn("count", "Count in"), select("lead", "Count bars"), btn("correct", "Quantise hits"), btn("loopMute", "Mute loop"), btn("loopSolo", "Solo loop"))}
${row(select("takeBars", "Take length in bars"), btn("take", "Replace pattern and record"))}
<p>During playback, a take starts on the next bar. Recording ends after the selected length. Use Overdub to add hits.</p>
<p>Hold Shift for soft hits. Some keyboards miss simultaneous keys. Use [ and ] for tempo. Backquote opens or hides the machine.</p>
</div>
<div class="sp-page" data-page="keys" hidden>
<div class="sp-row"><label>Keyboard layout<select id="sp-keys"></select></label><button id="sp-key-undo">Undo key change</button></div>
<p id="sp-key-help" role="status">Choose a pad below, then press a key. If another pad uses it, they swap.</p>
<div id="sp-key-grid" role="group" aria-label="Assign pad keys"></div>
<div class="sp-row"><label>Personal slot<select id="sp-key-slot"><option>Slot 1</option><option>Slot 2</option><option>Slot 3</option></select></label><button id="sp-key-save">Save layout</button></div>
<details><summary>Type all 16 keys</summary>
<div class="sp-row"><label>From pad 01 to 16, bottom row first<input id="sp-map" maxlength="16" autocomplete="off" spellcheck="false"></label><button id="sp-key-apply">Apply</button></div></details>
<p>Use letters, numbers, semicolon, comma, full stop or slash. Hold Shift for soft hits. Personal slots stay in this browser.</p>
</div>
<div class="sp-page" data-page="fx" hidden>
${row(select("bus", "Output"), btn("latch"), btn("clean"))}
${row(...["filter", "echo", "drive", "crush", "room", "dub", "phone", "flange"].map((e) => `<button data-fx="${e}">${e}</button>`))}
<div id="sp-xy">↑ WET<br> TONE →</div>
${row(range("tone", "Tone"), range("wet", "Wet"))}</div>
<div class="sp-page" data-page="spin" hidden>
${row(select("spin", "Spin for"), btn("roll", "Spin now"), '<label>Seed<input id="sp-seed" type="number" min="0" max="4294967295"></label>', btn("reject", "Revert"), btn("keep", "Keep"))}
<canvas id="sp-wheel" width="560" height="560" aria-label="Music wheel"></canvas><output id="sp-disc">Spin for a change</output>
${row(...["kit", "tempo", "swing", "groove", "effect"].map((k) => `<label><input type="checkbox" data-lock="${k}"> Lock ${k}</label>`))}
${row(select("winner", "On a wheel win"), btn("wheel", "Run draw"))}</div>
<div class="sp-page" data-page="jam" hidden></div>
<div class="sp-page" data-page="share" hidden>
<div id="sp-scope" class="sp-row" role="group" aria-label="What to share">
<button data-scope="kit" aria-pressed="true">Kit + skin</button>
<button data-scope="skin" aria-pressed="false">Skin only</button>
<button data-scope="beat" aria-pressed="false">Full beat</button>
</div>
<p id="sp-link-info" aria-live="polite"></p>
${row(btn("share", "Copy link"), btn("native", "Share…"), btn("caption", "Copy caption"))}
<h3>Cover image <span id="sp-dimensions"></span></h3>
${row(select("format", "Format"), btn("poster", "Save PNG"), btn("sendCard", "Share image"))}
<img id="sp-cover" alt="Share image preview" hidden>
<p>Post the link with the image so people can play along.</p>
<details><summary>What stays private?</summary>
<p>Samples, local tracks, MIDI mappings, win sounds and your keyboard layout stay here. Use With samples in My beats for private transfers. Links open without autoplay. Master and scene levels start at 55% or lower.</p></details></div>
<div class="sp-page" data-page="beats" hidden>
${row('<label>Beat name<input id="sp-name" maxlength="48" placeholder="Friday Night Chaos"></label>', btn("save", "Save copy"), select("saved", "Saved here"))}
${row(btn("load"), btn("rename"), btn("bookmark", "★ Beat"), btn("delete"))}
<h3>Export</h3>
${row(select("rate", "Hz"), select("bits", "Bits"), '<label><input type="checkbox" id="sp-tail">3s tail</label>')}
${row(btn("wav", "WAV"), btn("drums", "Drums WAV"), btn("bandOnly", "Backing WAV"), btn("stem", "Pad WAV"))}
${row(btn("mid", "MIDI"), btn("json", "Project"), btn("bundle", "With samples"))}
<h3>Kits and projects</h3>
${row(select("personal", "My kits"), btn("storeKit", "Save kit"), btn("useKit", "Load kit"), btn("portable", "Kit file"))}
<p id="sp-memory"></p><label>Import project<input id="sp-import" type="file" accept=".json"></label>
<p>Save kit uses Beat name. Import a kit file to change sounds and keep your pattern. Save a copy with samples to move your sounds.</p>
${row(btn("offline", "Install offline"), btn("remove", "Remove offline copy"), btn("recover", "Recover previous beat"))}</div>
<div class="sp-page" data-page="library" hidden>
${row('<label>Search<input type="search" id="sp-search"></label>', select("filter", "Show"), select("matches", "Presets"))}
<p id="sp-info"></p>${row(btn("star", "★ Favourite"), btn("audition", "Try groove"), btn("restore", "Go back"))}
</div>
<div class="sp-page" data-page="skins" hidden>
${row(select("finish", "Skin"))}
<div id="sp-wraps" role="group" aria-label="Drum machine skins"></div>
<p>Your skin is saved in this browser. Fan designs are unofficial.</p></div>
<div class="sp-page" data-page="live" hidden>
${row(btn("compact"), btn("full", "Fullscreen"), btn("stream", "Stream"), btn("overlay", "Silent follower"), btn("fade", "Fade out · 8s"))}
${row(select("scene", "Mix scene"), btn("stash", "Store scene"), btn("recall", "Recall scene"))}
${row(range("talkLevel", "Talk level"), range("talkFade", "Fade seconds", 5, 0.05, 0.05), select("busSolo", "Solo"))}
<p>Talk lowers the mix until you press Restore. The meter shows the instrument output. Check external tracks separately.</p>
<p>Store the pattern, pad mix, effect and master level. Recall uses the switch timing in Steps.</p>
<p>Capture the follower window in OBS. Keep audio on this tab. Press backquote to return from the wheel.</p></div>
<div class="sp-page" data-page="midi" hidden>
${row(btn("connect", "Connect MIDI"), select("device", "Input"), btn("learn", "Learn pad"))}
<p>Pick two different buses. Arm the first in your DAW. Return notes on the second. Choose Controller to silence local pads. CC7 sets volume and CC74 sets tone.</p>
${row(select("out", "Output"), select("rx", "Receive"), select("tx", "Send"), select("mode", "Monitor"))}
${row(select("inMap", "Input map"), select("outMap", "Output map"), select("sync", "Clock"))}
${row('<label><input type="checkbox" id="sp-liveSend"> Send pads</label>', '<label><input type="checkbox" id="sp-seqSend"> Send loop</label>', '<label><input type="checkbox" id="sp-thru"> Thru</label>')}
${row('<button id="sp-once">Play once</button>', '<button id="sp-testNote">Test note</button>', '<button id="sp-resetMap">Reset learn</button>', '<output id="sp-activity"></output>')}
<p>Learn assigns a note to the selected pad. Custom output uses learned notes. Keep Thru off on return paths. STOP ALL clears queued notes. Follow waits for external Start. <a href="https://composer.loftwah.com/articles/drum-machines#daw" target="_blank" rel="noopener">DAW guide</a></p>
${row('<label>Preview MIDI or MP-16 beat<input type="file" id="sp-smf" accept=".mid,.midi,.json"></label>', select("smfTrack", "Track / channel"), select("fileMap", "File map"))}
<p id="sp-report" role="status"></p>
${row('<button id="sp-commitBeat" disabled>Replace pattern</button>', '<button id="sp-mpBeat">MP-16 notes</button>', '<button id="sp-bulk">Group WAVs + 3 s tails</button>')}</div>
<div class="sp-page" data-page="agent" hidden><label><input type="checkbox" id="sp-capture"> Record agent hits</label><div id="sp-agent"></div></div>
</section></div>
<output id="sp-msg" role="status"></output>
`;
