# PERF-01 · Windows source audit · 28 December 2026 UTC

The [Windows Prints download](https://github.com/loftwah/prints-desktop/releases/tag/v0.6.1) ships an older graphics stack than current Prints. Test the ZIP someone can download before attributing a stall to current source. This note records ancestry and implementation. The separate replay receipts own timings. No native Windows launch is claimed.

[Luke Parker’s article](https://lukeparker.dev/your-app-feels-awful-on-windows/) links 55 pull requests. The ledger covers all 55, using pull request metadata and samples of changed source. No upstream timing is a product measurement.

## Which code is actually present

- [Prints Windows x64 0.6.1](https://github.com/loftwah/prints-desktop/blob/236771918878fcaac9359fbdc8af9b9e68a92602/Cargo.toml) pins Rune e725e066548688ad1bb1f38ce64ae73f06ec0968. [Prints 0.7.4](https://github.com/loftwah/prints-desktop/blob/267d674cad077cd56826d43758cf044a43fe8e78/Cargo.toml) pins 45e2375524e64ba4b45ea3f1800056c8a6774f91. Both patch wgpu-hal. Only the earlier version supplies the Windows download covered here. The newer release is the Apple Silicon preview.
- [Studio native 0.0.1](https://github.com/loftwah/composer-media-studio/blob/93a86f210a89a3ff9c4b60a12316816dbc555c8f/native/Cargo.toml) pins ea6ddf8f2c3cd476a3797caad7d77cbe04641d9c. Its [packager](https://github.com/loftwah/composer-media-studio/blob/93a86f2/native/README.md) targets macOS. [Rune Windows playback](https://github.com/anomalyco/rune/blob/ea6ddf8f2c3cd476a3797caad7d77cbe04641d9c/changelog/unreleased/2026-11-11-windows-video.md) uses Media Foundation with GPU or software decode and WASAPI. The native runtime has no verified Windows Studio package. Browser tests cannot settle playback quality there.
- Installed Mac CLI OpenCode v2.3.2 resolves upstream to c0ad18b4. The separate bundled desktop CLI reports v2.6.1. The default CLI and the bundled CLI both include the 14 merged OpenCode changes listed below in their release histories. The [matching release source](https://github.com/anomalyco/opencode/blob/v2.6.1/packages/desktop/Cargo.toml) uses Rune 61e2be01 and separate desktop-thin and desktop-library targets. The [updater](https://github.com/anomalyco/opencode/blob/v2.6.1/packages/desktop/features/updater/src/windows.rs) now delegates to rune_update. Avoid assuming every historic OpenCode Rune patch remains active. Bun reports 1.4.3. Strobe reference is v0.44.1. A matching release tag does not authenticate a local binary.

## Six decisions for #1569

1. **Native startup and updates.** Applicable to [Prints #48](https://github.com/loftwah/prints-desktop/issues/48) and [distribution #1292](https://github.com/loftwah/app-composer/issues/1292). The unsigned cross-built Windows ZIP has no demonstrated updater. Capture first usable gallery, subsequent open, file lock on exit, re-extract and restart with normal controls intact. The linked OpenCode installer work concerns staged binaries, copying, process startup, handoff and download handles. Defer installer experiments. A WSL build or a noninteractive service session cannot verify an interactive launch.
2. **UI and disk.** Existing mitigation in [disk.rs](https://github.com/loftwah/prints-desktop/blob/267d674/src/disk.rs#L15-L83) uses a writer thread, sync, close, same-directory rename and completion wake. Drop joins that worker. [LocalImages](https://github.com/loftwah/prints-desktop/blob/267d674/src/local_images.rs#L9-L41) separates thumbnail and original reads. [Studio inspection](https://github.com/loftwah/composer-media-studio/blob/93a86f2/native/src/main.rs#L139-L163) runs on a worker with an in-flight guard and sequence. Measure large-file cancel, rapid navigation and immediate close during save, verify bytes on reopen and check orphaned temporary files. No observed UI-thread fault. Keep durability.
3. **GPU and idle.** Both Prints versions inherit the DXGI adapter selection, descriptor budget and occlusion changes. The newer source also inherits #2441 pipeline serialization. Studio inherits earlier adapter, occlusion and CPU-first work, lacks the #1014 descriptor reduction and #2441 at its pin. Inheritance alone does not show a feature is enabled. Test visible, covered, minimized, resumed and closed states on each adapter, record memory, wakes and frame cadence. Cap DXC distribution, camera leaks, tray polling, export timer resolution, encoder threading, GPU readback and Hex HUD lifetime are comparisons. No Cap, Hex or Electron engine change applies directly. Route Rune changes via [#1386](https://github.com/loftwah/app-composer/issues/1386). For [Studio #727](https://github.com/loftwah/composer-media-studio/issues/727) run the native opening-gap and zero-frame fixtures once [Studio #3](https://github.com/loftwah/composer-media-studio/issues/3) supplies a package. [#474](https://github.com/loftwah/app-composer/issues/474) owns discovery and launch.
4. **Windows interaction.** All three pins include Rune #154. Only current Prints includes #2918 modal resize. Check [Prints shortcuts](https://github.com/loftwah/prints-desktop/blob/267d674/src/main.rs#L3012-L3044), AltGr text in search, Escape focus, Ctrl+O, mixed DPI, drag resize, lock, sleep and resume. Studio’s native browse path is macOS-specific. Use supported dropped local media on Windows. Hex global hooks, Cap overlays and Rune transparent windows need matching product features before adoption.
5. **Browser journeys.** Composer admin routes with fictional records remain untested on Windows. The [Windows browser replay](./README.md) exercised [Spin](https://github.com/loftwah/app-composer/blob/c640e78d/src/browser/spin.mjs#L849-L855). [Web Studio](https://github.com/loftwah/composer-media-studio/blob/93a86f2/src/frontend/cutting-room.tsx#L168-L201) pauses hidden audio, cancels frames on cleanup and limits state updates. Verify focus return, correct result, repeat edit and memory, main-thread activity and loading under the exact browser and power state. Headless Windows evidence covers that browser configuration only. A Mac pair cannot show a Windows gain.
6. **Agent tooling.** OpenCode’s snapshot pathspec input, batched Git, Store PowerShell command handling and CLI service port fixes are present in release history. The runspace, job object, off-thread spawn and event-wait proposals closed unmerged. [Watch CI](https://github.com/loftwah/app-composer/blob/c640e78d/scripts/watch-ci-local.mjs#L28-L64) passes arguments directly to gh with a timeout and bounded log capture. [Studio’s callback](https://github.com/loftwah/composer-media-studio/blob/93a86f2/native/src/connection.rs#L267-L276) asks loopback for an ephemeral port. Exercise spaces, Unicode, long paths, multiline input, blocked binds, interruption and child cleanup in an isolated fixture. Preserve #1522. Strobe #29 addresses console children. Bun’s linked consolidated installer PR postdates the installed release, so keep concurrent NTFS cache behavior unverified.

## Diff ledger

Rune columns are Windows Prints / current Prints / native Studio. Y means the merge commit is an ancestor of the pinned source. A dash means it is absent. Reproduce in the local Cargo Rune database with git merge-base --is-ancestor MERGE PIN. For OpenCode CLI, Bun and Strobe compare each merged commit to the release tag using the GitHub compare endpoint. Product-specific desktop code in the same history does not establish an active CLI path.

| Upstream changes | Merge | Scope or ancestry |
| --- | --- | --- |
| [Cap #2135](https://github.com/CapSoftware/Cap/pull/2135/files) | 941fba8e7e | Cap only |
| [Cap #2143](https://github.com/CapSoftware/Cap/pull/2143/files) | 716d2e8837 | Cap only |
| [Cap #2434](https://github.com/CapSoftware/Cap/pull/2434/files) | ed7039501c | Cap only |
| [Cap #2439](https://github.com/CapSoftware/Cap/pull/2439/files) | 2540a73a8c | Cap only |
| [Cap #2448](https://github.com/CapSoftware/Cap/pull/2448/files) | dd6c90d11b | Cap only |
| [Cap #2450](https://github.com/CapSoftware/Cap/pull/2450/files) | 16ebdf256e | Cap only |
| [Cap #2472](https://github.com/CapSoftware/Cap/pull/2472/files) | 995d088d24 | Cap only |
| [hex #1223](https://github.com/anomalyco/hex/pull/1223/files) | 1982f5313f | Hex only |
| [hex #1229](https://github.com/anomalyco/hex/pull/1229/files) | 3f8aa05af1 | Hex only |
| [hex #1266](https://github.com/anomalyco/hex/pull/1266/files) | ed74458a37 | Hex only |
| [hex #235](https://github.com/anomalyco/hex/pull/235/files) | 946fda0b6b | Hex only |
| [hex #244](https://github.com/anomalyco/hex/pull/244/files) | 2e3156eb06 | Hex only |
| [opencode-rune #1072](https://github.com/anomalyco/opencode-rune/pull/1072/files) | 95913d07dc | Updater comparison |
| [opencode-rune #1748](https://github.com/anomalyco/opencode-rune/pull/1748/files) | eeb9e54e81 | Updater comparison |
| [opencode-rune #842](https://github.com/anomalyco/opencode-rune/pull/842/files) | 5257f79848 | Updater comparison |
| [opencode-rune #873](https://github.com/anomalyco/opencode-rune/pull/873/files) | c1d24bb87d | Updater comparison |
| [opencode-rune #876](https://github.com/anomalyco/opencode-rune/pull/876/files) | bd6755ab8e | Updater comparison |
| [opencode-rune #877](https://github.com/anomalyco/opencode-rune/pull/877/files) | f871e842ac | Updater comparison |
| [opencode-rune #922](https://github.com/anomalyco/opencode-rune/pull/922/files) | ad8faf0f20 | Updater comparison |
| [opencode-rune #953](https://github.com/anomalyco/opencode-rune/pull/953/files) | 42943795d1 | Updater comparison |
| [opencode-rune #969](https://github.com/anomalyco/opencode-rune/pull/969/files) | 45df3354b3 | Updater comparison |
| [opencode-rune #978](https://github.com/anomalyco/opencode-rune/pull/978/files) | 9939e88602 | Updater comparison |
| [opencode-rune #997](https://github.com/anomalyco/opencode-rune/pull/997/files) | d1532521fa | Updater comparison |
| [opencode #14197](https://github.com/anomalyco/opencode/pull/14197/files) | 7033b4d0a8 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #22560](https://github.com/anomalyco/opencode/pull/22560/files) | a992d8b733 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #45138](https://github.com/anomalyco/opencode/pull/45138/files) | closed unmerged | Do not assume shipped |
| [opencode #46696](https://github.com/anomalyco/opencode/pull/46696/files) | 0b771030ed | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #47163](https://github.com/anomalyco/opencode/pull/47163/files) | 7ba5f3e5b2 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #47695](https://github.com/anomalyco/opencode/pull/47695/files) | 5e3100a46a | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #49762](https://github.com/anomalyco/opencode/pull/49762/files) | 988a66ca4f | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #50819](https://github.com/anomalyco/opencode/pull/50819/files) | 8ce629be22 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #53449](https://github.com/anomalyco/opencode/pull/53449/files) | a67cf4c3fd | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #54983](https://github.com/anomalyco/opencode/pull/54983/files) | 6a12383d3e | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #55547](https://github.com/anomalyco/opencode/pull/55547/files) | 3943b84ef0 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #55933](https://github.com/anomalyco/opencode/pull/55933/files) | 8d5e6e23c0 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #56904](https://github.com/anomalyco/opencode/pull/56904/files) | f4ecbbf71d | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #61952](https://github.com/anomalyco/opencode/pull/61952/files) | b6cfbec4cc | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #62522](https://github.com/anomalyco/opencode/pull/62522/files) | 145e948159 | OpenCode v2.3.2 and v2.6.1 history |
| [opencode #62602](https://github.com/anomalyco/opencode/pull/62602/files) | closed unmerged | Do not assume shipped |
| [opencode #62802](https://github.com/anomalyco/opencode/pull/62802/files) | closed unmerged | Do not assume shipped |
| [opencode #65669](https://github.com/anomalyco/opencode/pull/65669/files) | closed unmerged | Do not assume shipped |
| [rune #1014](https://github.com/anomalyco/rune/pull/1014/files) | 2c4cf4d91a | Y / Y / – |
| [rune #1458](https://github.com/anomalyco/rune/pull/1458/files) | 0e82b82bbf | Y / Y / – |
| [rune #154](https://github.com/anomalyco/rune/pull/154/files) | 1d57a1a7a7 | Y / Y / Y |
| [rune #2441](https://github.com/anomalyco/rune/pull/2441/files) | 4918969f04 | – / Y / – |
| [rune #2918](https://github.com/anomalyco/rune/pull/2918/files) | 1bffd17f60 | – / Y / – |
| [rune #570](https://github.com/anomalyco/rune/pull/570/files) | 0add0d576d | Y / Y / Y |
| [rune #625](https://github.com/anomalyco/rune/pull/625/files) | cb0c118120 | Y / Y / Y |
| [rune #674](https://github.com/anomalyco/rune/pull/674/files) | 9ce8c2b05a | Y / Y / Y |
| [rune #689](https://github.com/anomalyco/rune/pull/689/files) | 223a965f53 | Y / Y / Y |
| [rune #806](https://github.com/anomalyco/rune/pull/806/files) | 74ccce9345 | Y / Y / – |
| [strobe #29](https://github.com/anomalyco/strobe/pull/29/files) | c5a895c6f2 | Strobe v0.44.1 history |
| [electron #54113](https://github.com/electron/electron/pull/54113/files) | dac5683997 | Electron only |
| [bun #28063](https://github.com/oven-sh/bun/pull/28063/files) | closed unmerged | Closed |
| [bun #44968](https://github.com/oven-sh/bun/pull/44968/files) | 9510e74152 | After Bun v1.4.3 |
