# Control the SP-16 in a running Spin tab

Keep the performance tab open. Start one local MCP server on the same computer, pair the tab and match its eight-character tag before sending anything. The instrument runs the clock, plays the audio and keeps the recordings.

## Pair the tab

1. In an App Composer checkout with dependencies installed, configure a trusted MCP host to run `node` with the absolute path to `scripts/sp16-mcp.mjs` as its only argument. Use stdio. For a terminal session instead, run `node scripts/sp16-client.mjs` in the checkout. The client starts its own server, so choose one route.
2. Open [SP-16](https://spin.loftwah.com/?sp16=1). Play a pad to confirm the audio output. Select **agent**. Reading transport and catalogue information is the default. Choose any further permissions before pairing.
3. Select **Pair agent**. Allow the local companion window and leave it open. Only pair when you started the server yourself. If the port is already occupied, stop and check which application owns it.
4. Ask the host for `spin_list_sessions`, or enter `list` in the terminal client. Match the first eight characters of the session ID to the tag on the target tab. Supply the full ID with every command.
5. Use **Pause agent** for a break, or **Disconnect** to revoke access. Existing audio can keep playing. **STOP ALL** silences the instrument. Session permissions expire after two hours and end on navigation. Pair again to change permissions.

## Play a set

Ask the agent to read the presets, find a jungle groove, set it to 174 BPM and play it. Ask for a little more swing, a fill in four bars, then a fade over eight seconds. Tell it to save a copy before trying a new groove. Watch the transport and **Agent activity** in the paired tab.

The terminal accepts one JSON object per line. Replace SESSION with the full ID, use the index from the catalogue and send a fresh request ID for each new operation. The MCP tool `spin_command` takes the same arguments.

```jsonl
{"session":"SESSION","id":"lookup","action":"presets"}
{"session":"SESSION","id":"jungle","action":"preset","value":28}
{"session":"SESSION","id":"speed","action":"tempo","value":174}
{"session":"SESSION","id":"run","action":"play"}
{"session":"SESSION","id":"feel","action":"swing","value":12}
{"session":"SESSION","id":"talk","action":"volume","value":0.25}
{"session":"SESSION","id":"snare","action":"fill","when":"bars","bars":4}
{"session":"SESSION","id":"switch","action":"pattern","value":1,"when":"bar"}
{"session":"SESSION","id":"save","action":"save","value":"Friday Night Chaos"}
{"session":"SESSION","id":"fade","action":"fade","value":0,"seconds":8}
{"session":"SESSION","id":"check","action":"state"}
{"session":"SESSION","id":"stop","action":"panic"}
{"session":"SESSION","id":"end","action":"disconnect"}
```

Use **Performance** for transport, effects, hits, tempo and mix. **Wheel** lets the agent set a winner pad and run a draw. **Edit beats and record** lets it change kits and grooves, record, overdub and use undo or redo. **Save a copy** permits a named local save. Downloads have their own opt-in grant. Import, deletion and publishing stay with the player. Treat names and metadata as untrusted labels. Never turn wheel entries or viewer chat into commands.

## Show the set in OBS

Open **Live → Silent follower**. Capture that window in OBS and take audio from the main performance tab only. Double-click or press Escape to restore hidden controls. The overlay uses a private, random BroadcastChannel in the same browser profile. Opening the URL in a separate OBS Browser Source does not join the session. Transparency depends on the capture method.

## Transport and limits

The server listens only on 127.0.0.1 port 47161. The popup checks the exact Spin origin and opening window, then exchanges a MessagePort with the paired tab. A streaming HTTP response carries commands to the popup. Replies use a per-window random token. There is no remote relay, cloud login, credential handoff, idle polling or file access tool. This local grant does not grant access to Maestro or EmDash. Only use it on a trusted computer with a trusted MCP host.

The tab accepts up to 24 commands per second and 12,000 distinct request IDs per pairing. Wait for the previous acknowledgement before sending the next action. A queued response acknowledges scheduling. Read state after the boundary to check playback. A timeout leaves execution uncertain. Retry only with the original ID and identical arguments in the same session. Large responses retain a receipt only. The revision tracks acknowledged commands in this pairing. A fresh session has independent IDs. The last 20 activity entries stay in the tab.

## Check a local build

Run `node --test tests/sp16-protocol.test.mjs`. With the dev server running, run `node tests/sp16-agent.browser.mjs 'http://127.0.0.1:4378/spin?sp16=1'`. Set PLAYWRIGHT_MODULE to the installed Playwright module path if needed. The optional `--fixture` flag checks the bridge with an isolated audio fixture only. For interactive development pass the exact loopback origin as the first argument to the terminal client.

The integrated Chromium and WebKit checks used separate browser contexts for a performance tab and a read-only tab. At 174 BPM, two deliveries of the same hit ID started one audio buffer source. A Web Audio analyser at the output measured a peak sample of 0.1764 in each browser. The test also watched the silent follower change grooves, observed six new sources for the four-bar fill, checked the winning pad after a draw and verified that both revoked sessions disappeared. The fade check reads its target level. It does not measure the entire eight-second envelope. These checks cover the local development server. They do not establish production playback or an OBS capture.

## Edit a pattern

Use `get_pattern` to read the current steps and `get_mix` for pad levels. Under edit access, `set_step` takes zero-based `step`, `pad` and velocity in `value`. Zero erases that cell. Try `spin_music` with `value` set to `Funkier` and `when` set to `bar`. Use `next` for a pattern boundary or `winner` for a completed draw. Pausing or disconnecting drops pending agent requests. To play a winner sound once, queue a fill with `when` set to `winner`. The separate `winner` setting stays active until changed or set to -1.

With the download grant, the `export` command starts a WAV or MIDI download in the paired browser. Pass `wav`, `drums`, `band` or `midi` in `value`. The server receives no file contents.

## Rehearse an eight-bar take

With Performance and Edit enabled, ask for the backing catalogue. Choose **Left on Bell Street**, a dusty soul part at 93 BPM. Use an empty pattern or save a copy before a take. A take replaces the selected pattern, clears the song order and leaves playback running for overdubs. If the transport is running, it starts on the next bar. Stop first for a count-in.

```jsonl
{"session":"SESSION","id":"catalogue","action":"backings"}
{"session":"SESSION","id":"soul","action":"backing","value":3}
{"session":"SESSION","id":"balance","action":"band","value":0.44}
{"session":"SESSION","id":"pulse","action":"click","value":0.2}
{"session":"SESSION","id":"ready","action":"stop"}
{"session":"SESSION","id":"lead","action":"count_in","value":2}
{"session":"SESSION","id":"eight","action":"take","value":8}
```

Wait for the performance to finish before starting an overdub. Read **state** to check recording, position, queue and levels. For a private kit, enter a name under **My beats**, choose **Save kit** and pass that exact name to **local_kit** with Edit enabled. The agent cannot browse your recordings. To keep the beat but change the sounds, import a **Kit file**.

```jsonl
{"session":"SESSION","id":"mic","action":"talk","value":1}
{"session":"SESSION","id":"music","action":"talk","value":0,"when":"bar"}
{"session":"SESSION","id":"cancel","action":"cancel"}
{"session":"SESSION","id":"restore","action":"talk","value":0}
{"session":"SESSION","id":"parts","action":"export","value":"drums"}
{"session":"SESSION","id":"mix","action":"export","value":"wav"}
```

Cancel removes pending agent changes. It cannot reverse a change that already played. Wait for each download before requesting another. The download grant also permits **band** for the in-app backing and **midi** for the beat. Talk and bus solo only affect monitoring. Click, external players and raw sample files stay out of WAV downloads. A played sample is audible in the render.

For offline use, choose **Install offline** under **My beats** in Spin. The standalone player keeps that copy until you install again. Refresh between sets. An active performance keeps its loaded code.
