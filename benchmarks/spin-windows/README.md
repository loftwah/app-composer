# Spin on Windows · 28 December 2026 UTC

[Inspect the runs](https://composer.loftwah.com/benchmarks/spin-windows) · [Download JSON](https://composer.loftwah.com/benchmarks/spin-windows.json) · [Choose the next test in private Decisions](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=windows-perf-next) · [Source review](./sources.md) · [Owner issue](https://github.com/loftwah/app-composer/issues/1569)

**Keep the current implementation.** A slower Chrome sample warrants a trace. It cannot tell us which code to change. The control on the Mac was inconclusive. No application change or browser ranking follows from this study.

[Luke Parker’s investigation](https://lukeparker.dev/your-app-feels-awful-on-windows/) prompted the check. The [55 linked changes](./sources.md) include [Rune’s modal resize fix](https://github.com/anomalyco/rune/pull/2918) and [Strobe’s Windows child process fix](https://github.com/anomalyco/strobe/pull/29). Check the download’s dependency pin before assuming a merged change reaches users.

## A test worth reusing

The first script pressed Enter as soon as Share opened. The download timed out after 30 seconds. That pilot produced no timings. We added an explicit wait for the enabled Save PNG button before sending the key. Six subsequent fresh runs saved the correct image twice. This isolates a problem with the test sequence. It leaves open whether a person could press Enter too early.

Keep one outcome constant when timing an interaction. Here the coin must land on Heads, the PNG header must report 1080 × 1350 and both toolbar settings must produce identical bytes within a run. Reload, check the saved setting and restore it. A fast run that misses the result fails. Check the deliverable before treating the timer as evidence.

## Windows browser baseline

Windows 11 Home, noninteractive session 0, Node 24.13.1, Edge 159.0.4402.78 and Chrome 159.0.8154.113. Each browser used a fresh headless profile, a 1366 × 768 viewport, reduced motion and blocked service workers. The [script](./windows.cjs) ran Edge first each time. It read the [Composer revision](https://github.com/loftwah/app-composer/tree/c640e78dadf312bdb6a7078887aa8a33dd069286) alongside each live visit. Network and OS caches could be warm. Windows power state and the active adapter were unrecorded. A GTX 1070 and Intel UHD 630 were present.

From this checkout in PowerShell, with the two browsers installed, copy the runner into an empty temporary directory. The command reads two public hosts, downloads test PNGs in ephemeral browser contexts and prints one JSON line per success. Keep failures separate. Rerunning against live Spin measures the current revision.

```powershell
$dir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))
Copy-Item benchmarks/spin-windows/windows.cjs $dir.FullName
Push-Location $dir.FullName
try {
  npm.cmd install --ignore-scripts --no-save --no-audit --no-fund --no-package-lock playwright-core@1.66.1
  if ($LASTEXITCODE) { throw 'Playwright install failed' }
  1..3 | ForEach-Object {
    node windows.cjs
    if ($LASTEXITCODE) { throw 'Replay failed' }
  }
} finally { Pop-Location }
```

[Six receipts](./windows.json) in launch order. Each cell below shows the median and observed range.

| Browser | Ready, ms | Enter to result, ms | Longest task, ms | JS heap, decimal MB |
| --- | --- | --- | --- | --- |
| Edge | 519 (516–579) | 96 (89–98) | 55 (55–58) | 9.81 (9.78–10.34) |
| Chrome | 528 (524–532) | 91 (81–159) | 56 (51–97) | 10.06 (8.69–10.53) |

Ready includes navigation and waiting for replay. Response includes automation through the result check. The 97 ms task occurred somewhere in the third Chrome run. We lack a trace tying it to the 159 ms response. The observer covered page load, replay, export and the idle sample. The 95th percentile of 60 idle animation callback intervals fell between 16.7 and 16.8 ms. These callbacks cannot measure visible frames. The JS heap estimate covers one instant after export. Private memory, disk I/O, VRAM, physical keyboard use, Windows admin journeys and native launch remain untested.

## Same release on both sides

On an M4 Pro, macOS 26.6.2, AC power, automatic plan, Node 26.14.0 and Bun 1.4.3, the existing [material replay](https://github.com/loftwah/app-composer/blob/c640e78dadf312bdb6a7078887aa8a33dd069286/tests/spin-material.browser.mjs) used Chromium headless shell 159.0.8154.6 revision 1255 at 1440 and 320 px plus WebKit 27.2 revision 2388 at 390 px. It additionally checks both replay rounds, visibility and touch. The live revision matched before, during and after. [Strobe 0.44.1](https://github.com/anomalyco/strobe/tree/53da950254324632d8abaaf830958622ea7e8c40) measured the entire command. Browser sizes are separate from the Windows sample.

Use a local Playwright installation with those engines. The existing test accepts an absolute `PLAYWRIGHT_MODULE` pointing to the Playwright module or an adapter supplying those launch paths. Run from the checkout and keep raw output local. The CLI can use a local cache. No daemon setup, production change or release gate is required.

```sh
command="node tests/spin-material.browser.mjs https://spin.loftwah.com/"
bunx @hona/strobe@0.44.1 status --json
bunx @hona/strobe@0.44.1 run --check --head "$command" --power keep --reserve-cpus off --pin none --json
bunx @hona/strobe@0.44.1 run --aa --pairs 5 --runs 1 --seed 1723547805 --head "$command" --power keep --reserve-cpus off --pin none --json
```

[Status excerpt](./status.json) flagged load, missing calibration and a missing trace processor. The [cold check](./check.json) passed in 15.07 s with 4475 ms CPU work. The [paired record](./paired.json) kept ten launches, alternating the order for five pairs. It includes both flagged outliers. Home paths are redacted. No stack or video capture was collected. The machine was 24% busy before the pairs and a build overlapped the later pairs.

| Command measure | First label median | Second label median | All ten launches |
| --- | ---: | ---: | ---: |
| CPU work, ms | 4335 | 4412 | 4225–4930 |
| Wall, ms | 9175 | 14640 | 8005–24929 |
| Peak memory, MB as reported | 342 | 337 | 332–352 |
| CPU wakes per second | 5429 | 3670 | 2315–6254 |

The paired CPU estimate was +1.27% with a 93.75% interval from −2.59% to +16.49%. Strobe used a signed-rank comparison and a paired shift estimate, so the percentage differs from a ratio of the displayed medians. Five pairs cannot produce its 95% interval. Secondary measures are descriptive only. Zero frame counts mean the command provided no frame data. No private-memory or I/O counter was returned.

Before comparing code, quiet the machine, freeze the release and power policy, separate cold from warm starts, and choose a sample size using a pilot. Strobe estimated 35 pairs for the observed spread at its 2% bound. Preserve normal Windows security settings. For an authorised interactive session, start with [Prints #48](https://github.com/loftwah/prints-desktop/issues/48). Measure the released package before attributing changes to current source. [Studio #727](https://github.com/loftwah/composer-media-studio/issues/727) needs its own Windows package and playback evidence.
