# Dock Drop in a browser Linux guest

A bad edit should leave your last working route intact. Chromium and WebKit each built **North Pier**, rejected an empty object and returned the original route twice from a real ARM64 workerd process in the tab. Both outputs matched the native build.

Keep the browser guest in the lab. The test needed about 209 MB of responses, a prepared runtime and a lockfile. For an ordinary Dock Drop edit, start in [Remix](https://composer-dock-drop.loftwah.workers.dev/) and keep the JSON file. A developer can verify it with [the maintained build](https://github.com/loftwah/app-composer-dock-drop/blob/65d7afb7f31f379f58278ecabbb01688ab8ec329/README.md).

## What ran

The host served only the listed files from a temporary loopback origin. A Playwright page booted Linux 7.3.8 in WebAssembly with a read-only Debian 13 image, one CPU and 768 MiB of guest memory. It copied the app snapshot and ARM64 tools from a read-only in-memory mount. The guest had no external network, host directories or credentials. Code generation was enabled for the emulator. Node used `--jitless`.

The app's build generated a module with the chosen route. A small [Worker](preview.capnp) imported that exact module and served its settings as JSON. The browser reached the guest's loopback through vsock. No guest HTML ran on a trusted origin. Stopping the guest discarded the files.

| Single run on an Apple M4 Pro, macOS 26.6.2 | Chromium 161.0.8219.4 | WebKit 27.2 |
| --- | ---: | ---: |
| Shell and first system query | 239 ms | 240 ms |
| 18 Dock Drop tests | 3,205 ms | 3,410 ms |
| First route build | 648 ms | 696 ms |
| Repeat build | 420 ms | 448 ms |
| Reject bad file and check saved output | 430 ms | 464 ms |
| Offline production install with lockfile | 6,065 ms | 6,054 ms |
| Start Worker to first response, including polling | 422 ms | 416 ms |
| Second response after first | 4 ms | 4 ms |

Both browsers requested 20 partial responses. The loopback server counted 208,921,499 body bytes each, including a deliberately failed npm install. Shell timing starts after the SDK import. It excludes browser launch, app code and development tools. The native macOS Node 26.15.1 control took 100 ms for all 18 tests and 64 then 69 ms for the builds. Different Node versions, flags and operating systems make this a practical comparison only.

The [records](observations.json) retain shell, staging, tests, two builds, rejected edit, unlocked install, workerd extraction and version, locked install and preview lifetime in that order. The first range server rejected cache-key query strings and failed to read the disk. Matching only the requested path fixed it. An empty npm cache returned ENOTCACHED for cf even with development packages omitted. Supplying a host-generated lockfile let npm 11.21.3 install offline. The game has no production dependencies. Its development dependencies remain outside that check. The preview ends deliberately after 12 seconds with exit code 124.

## Repeat the trial

Run `node benchmarks/runner.mjs --suite UNKERNEL-01` for a quick offline check of the recorded claims. To boot both guests, use a Mac with Node 26.15.1, npm 11.21.3, Docker with ARM64 support, Git, GitHub CLI and the existing Dock Drop checkout with Playwright 1.66.1 and both browsers installed. Preparation fetches public dependencies. Allow at least 1 GB free and use a fresh directory. Keep all downloads local.

```sh
lab="$PWD/benchmarks/unkernel"
dock="$(cd ../app-composer-dock-drop && pwd)"
export PLAYWRIGHT_MODULE="$dock/node_modules/playwright/index.mjs"
stage="$(mktemp -d)"
cd "$stage"
sh "$lab/prepare.sh" "$dock"
node "$lab/replay.mjs" chromium > chromium.json
node "$lab/replay.mjs" webkit > webkit.json
node --input-type=module - "$lab" <<'JS'
import { readFileSync } from 'node:fs'
const { verify } = await import(process.argv[2] + '/../suites/unkernel-01.mjs')
const checks = verify(['chromium', 'webkit'].map(b => JSON.parse(readFileSync(b + '.json'))))
console.table(checks)
if (checks.some(c => c.status !== 'pass')) process.exitCode = 1
JS
```

The [input hashes](inputs.json) pin the SDK chunks, kernel, disk, app archive and tools. The npm lockfile comes from current registry metadata. Its digest is recorded separately and must agree across the two runs. Keep the [upstream notices](https://github.com/pithings/unkernel/blob/8c60aa6/THIRD-PARTY.md) with the staged files. The SDK has MIT terms. The kernel, Debian packages and bundled tools have separate licences. This repository distributes the recipe and measurements. It does not redistribute the images.

## Limits

No hosted use, paid calls, model requests or credential handoff occurred. This trial requires a browser with JSPI and enough memory. Physical mobile performance, peak host memory, battery impact, autonomous guest agents, persistent recovery, Wrangler, Miniflare, hosted sandbox comparisons and a separately authorised test deployment remain open in [#1436](https://github.com/loftwah/app-composer/issues/1436). There is no human acceptance result. The experiment gives no security assurance for arbitrary code.
