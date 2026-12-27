# Build Desk

Open Build-Desk.html in a desktop browser. The rehearsal desk runs offline. Use Enable sound to arm the automatic cues, select the dispatch script and press Play. After “Faster at what, exactly?”, the desk plays the womp. At “Did the job ever reach a runner?” it holds for the operator. Continue releases the hold. Number keys 1–6 audition pads, Space toggles playback, arrow keys step through the read. Stop all cuts audio, pauses the transport and disarms automatic cues.

The built-in synth pads work immediately. For the studio masters, click Load cart WAVs and select the six numbered files from the carts folder. Those samples can also be dropped onto an editor timeline. Reimport samples when opening a fresh tab. Use Import rundown to open LoftwahFM-Rundown.json for a different show. A script can be edited one line at a time or imported as version 1 JSON. Export rundown preserves IDs, directions, holds and pad selections. Download spoken text leaves only the words for the mic or narration tool.

An agent operating this page can call the same transport through window.buildDesk. After enabling sound in the browser, try these commands in the page context.

```js
const desk = window.buildDesk;
await desk.command("select", "dispatch", "demo-select");
await desk.command("seek", "dispatch-03", "demo-seek");
await desk.command("next", null, "demo-deliver-line");
console.log(desk.state(), desk.events());
```

Repeating the last request ID returns the original result during the current session. Playing a fresh take resets the per-line cue ledger. Use a fresh request ID for an intentional new action. Text and audio go to the current browser tab. Live microphone following, remote MCP, OBS routing and the hosted Maestro shelf are tracked in [App Composer #2271](https://github.com/loftwah/app-composer/issues/2271). The supplied spoken lines and cue sheet are [on Academy #116](https://github.com/loftwah/depot-educator-lab/issues/116#issuecomment-7504134286).

For the optional master bank, run `python render-carts.py ./output` with NumPy and SciPy installed. It writes six original synthetic one-shots, their audition reel, the supply manifest and a ZIP. For the two instructional reads, use a real episode capture or labelled fixture before publishing the edit.
