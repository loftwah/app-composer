# DOOM inside a Durable Object

[Project, film and measured results](https://composer.loftwah.com/doom-edge) · [Experiment #1509](https://github.com/loftwah/app-composer/issues/1509)

The lab runs doomgeneric with the Freedoom Phase 1 IWAD. In the main path, the
game is a static Linux ARM64 ELF. A Durable Object hosts an interpreter-only
Unkernel instance with one CPU and 48 MiB of guest memory. Linux handles input
and writes the game framebuffer. In the direct control, the same engine
sources compile to a WASI reactor inside the Durable Object. The browser
serves as a framebuffer viewer and keyboard sender for both.

## Reproduce locally

Run from the App Composer repository with Node, the repo's Wrangler 4.158.0,
GitHub CLI, Docker with Linux ARM64 execution, Git, gzip, unzip and shasum.
The script automatically verifies and unpacks WASI SDK 34.0 on macOS
Apple Silicon. On other systems, supply the absolute path to the same
SDK's clang as `DOOM_WASI_CC`.

```sh
staging_root=$(mktemp -d "${TMPDIR:-/tmp}/doom-edge.XXXXXX")
trap 'rm -rf -- "$staging_root"' EXIT
./labs/doom-edge/prepare.sh "$staging_root/lab"
pnpm exec wrangler dev --config "$staging_root/lab/game/wrangler.jsonc" --port 8790
```

Open `http://localhost:8790`. Use the private `LAB_KEY` from the staging
directory's `lab/game/.dev.vars` without its variable name. Keep this file
private. Focus the display and use the arrows, left Ctrl and Space. End the
session before using `http://localhost:8790/#direct` to run the direct Wasm
control. The game opens Freedoom Phase 1, episode 1 map 1, with game audio off.

Run the independent shell probe with
`pnpm exec wrangler dev --config "$staging_root/lab/kernel/wrangler.jsonc" --port 8789`.
Send an authenticated GET to `http://localhost:8789/probe` with the **kernel**
staging key in an Authorization bearer header. Its tiny precompiled JSPI
test returns 42. Its single dynamic compile call probes Cloudflare's default
restriction, and the actual kernel boots a BusyBox shell without a distro disk.
There is no network relay or public shell endpoint.

For a repeatable keyboard recording, install Playwright
`1.66.0-alpha-2026-11-18` in `lab/game` and use an installed Chrome. The capture
command records the client version, session and Worker version, canvas timing,
pixel digests and frame bytes. Inspect distinct digests, measured duration
and matching guest key markers even when capture succeeds. It accepts `kernel`, `direct`, `warm` and
`recovery`. Keep the script output and recordings free of credential material.

```sh
npm install --prefix "$staging_root/lab/game" --no-save --ignore-scripts playwright@1.66.0-alpha-2026-11-18
node "$staging_root/lab/game/capture.mjs" http://localhost:8790 \
  "$staging_root/lab/game/.dev.vars" "$staging_root/evidence" kernel
```

Stop Wrangler before exiting the shell so the trap can remove the staging
directory. Copy out the evidence you want to keep first. No guest file persists
across sessions. The SQLite-backed Durable Object keeps the boot-counter
record across process recreation. Its local copy clears with the staging state.

## A bounded Cloudflare replay

Use your own authorised account and a fresh Worker name for each config.
Wrangler installs the single SQLite class at first deploy. The game has
one authorised slot, a 65-second deadline, a 12-boot deployment budget
and a four-second reconnect window. The browser exchanges the private key for a five-minute same-origin
HttpOnly cookie before the WebSocket upgrade. The key lives in the secret
binding. The Worker only
serves the thin browser client and denies anonymous WebSocket upgrades and
direct access to the ARM64 binary or WAD. On the public project page you can
watch the captured session and reproduce it locally.

```sh
pnpm exec wrangler whoami
pnpm exec wrangler deploy --config "$staging_root/lab/game/wrangler.jsonc" \
  --name YOUR_UNIQUE_GAME_WORKER --secrets-file "$staging_root/lab/game/.dev.vars"
```

Tail the selected Worker and match its console `doom-run` session ID/version
to the browser receipt. This separates the deployed proof from a local run
or a browser engine. Delete **your replay Worker's exact name** when done if
the deployment is disposable. This removes the Worker and its experiment
state. Rotate the lab key in your own Cloudflare secret store for retained
deployments. The project uses the existing account and the authorised private
slot. The demo is not a general runtime or an anonymous compute service.

## Pins and corresponding source

| Component | Pin |
| --- | --- |
| Unkernel | [3ef745b6d1bbe3c0af1f96cb0ed5591bf7ea2d56](https://github.com/pithings/unkernel/tree/3ef745b6d1bbe3c0af1f96cb0ed5591bf7ea2d56), upstream release v0.3.0-261130-3ef745b |
| doomgeneric | [e257a09527062bfb986b6e5e0780839b6cbd5b71](https://github.com/ozkl/doomgeneric/tree/e257a09527062bfb986b6e5e0780839b6cbd5b71), GPL-2.0-or-later per upstream source headers |
| Freedoom game data | [0.13.0 Phase 1](https://github.com/freedoom/freedoom/releases/tag/v0.13.0), BSD-3-Clause and credits in the release |
| Native compiler | Alpine 3.22 image digest from `prepare.sh`, GCC 14.2.0 observed |
| Wasm compiler | WASI SDK 34.0, clang 23.1.0 observed |
| Local Worker runtime | Wrangler 4.158.0, workerd 1.20261013.1, compatibility date 2026-10-13 |

The archive and binary hashes are pinned or recorded in the reproduction
script and [experiment receipt](https://composer.loftwah.com/doom-edge/evidence-v1.json).
The pinned upstream engine and the supplied C port sources are the
corresponding source for the engine builds. The script uses release assets
for Unkernel and retains its upstream source and licence pointer. The four
SDK asset URL substitutions are in `kernel/adapt-host.mjs`. No proprietary
commercial WAD, ROM, game audio or level is added to Composer.

## Reuse

The lab is a narrow reference for remote display. A packet contains a frame
sequence and input-acknowledgement sequence followed by deflated RGBA.
The client records when the acknowledged frame reaches canvas. It also
records distinct pixel digests. An acknowledgement alone cannot establish
that a game consumed a key. In the Linux lane, the guest's evdev marker and
changing pixels supply the missing evidence. That check catches the real
failure where the original hosted session returned 387 copies of a startup
wipe even while the host accepted key edges.

The replay can be adapted to a fixed interactive workload with known data,
bounded execution and explicit runtime labels. Keep guest RAM, Wasm linear
allocation and isolate peak memory as separate fields. Keep the exact
versions and a server/client correlation ID. Direct Wasm is the simpler
option when an application can compile to a deterministic module. Browser
Unkernel moves compute to the user's device and helps with guest binaries.
Fungi/Oyster remains a separate option for persistent native Linux workloads.
No scheduler, general guest launcher or remote shell is required for this lab.
