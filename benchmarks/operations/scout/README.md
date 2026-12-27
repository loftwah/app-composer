# Which copy worked?

Press Enter twice on **Copy Markdown**. The second copy succeeds. An error from the first arrives late. What does the reader see?

In the broken preview, the guide opened its source and asked the reader to copy again. Scout reported the missing button label, a small target and horizontal overflow. Only the keyboard check caught the stale error. Restoring the [guide handler](https://github.com/loftwah/app-composer/blob/39d80b4eeecb4f86bbdf7c7473afad4b3086a262/src/pages/ready/start-for-free.astro) fixed all three seeded faults.

**Experiment on previews only.** Scout can help someone unfamiliar with a page spot layout problems. Keep the focused Playwright check for release decisions. Defer the generated ratchet. Its fallback pattern does not test a button name, viewport width or the order of clipboard results.

## Recheck the recorded trial

Run `node benchmarks/runner.mjs --suite SCOUT-01`. The [reports](runs.json) preserve the finding IDs, samples, timings and separate browser results for SCOUT-01-20261220. The three passing checks concern the evidence. They do not certify the entire page. The trial used the public 9a205f73 guide and a loopback preview of its article, built stylesheet and real clipboard handler. The preview excludes the surrounding site and all account scripts. No production fault was injected.

| Observation | Wall time |
| --- | ---: |
| Fast pack on clean / broken copies | 2.48 / 2.47 s |
| Accessibility and mobile checks on broken copy | 2.40 s |
| Self-test, four probes detected | 4.45 s |
| Two public reads against one broken preview | 6.18 s |
| Reproduce the same missing name twice | 1.86 / 1.87 s |
| Verify after restoring the source | 1.89 s |
| Compare again after repair | 7.01 s |
| Playwright control and preview, before / after | 0.651 / 1.044 s |

The fault and repair used the same URL. From the clean sweep timestamp to the final clean sweep took about 67 seconds including inspection and command retries. The keyboard timing includes browser launch through the second observation. Scout timings include process exit. These are single trials on different Chrome builds. The narrower test had advance knowledge of the intended behaviour.

The public sweep warned about five links inside the closed More menu. All five passed Playwright actionability checks after opening it. Count that as one false alarm. The clean isolated guide had none. The small target was a consequence of removing the label. No additional independent defect was found. The built-in Spock and Semguard checks had no inputs and get no credit. The hosted Worker, RPC, Browser Run, R2 and WebMCP were not exercised. Local scans used no credentials, model calls or paid browser sessions. Normal public GETs were not separately metered.

## Repeat the browser trial

Use Node 26.14.0 and an isolated Chrome profile. Build Composer at the recorded revision with its normal dependencies. Keep the captured HTML local. If the live page or built CSS changed, use matching inputs and record a new baseline. The harness stops on a missing handler or asset. Verify the three printed hashes against the report before comparing historical numbers.

```sh
mkdir -p output/scout
curl -fsS https://composer.loftwah.com/ready/start-for-free > output/scout/page.html
echo fault > output/scout/mode
node benchmarks/operations/scout/preview.mjs output/scout/page.html output/scout/mode
```

In a second terminal set SCOUT_PLAYWRIGHT_PATH to the absolute path of the installed Playwright index.mjs. Use the pinned MIT CLI from Jordan Coeyman's Scout. Review the vendored executable before running it. This trial used the committed bundle directly, avoiding dependency installation, prepare scripts and two preview dependencies. Keep raw reports, capsules and browser data in an empty private directory. Never attach an authenticated session.

```sh
node benchmarks/operations/scout/check.mjs fault
git clone https://github.com/acoyfellow/scout.git output/scout/tool
git -C output/scout/tool checkout --detach eeaaf83fa0e67071ff0d44478e78ac9ae57b23b2
cd output/scout
scout_trial() {
  env -i HOME="$HOME" PATH="$PATH" SCOUT_PLAYWRIGHT_PATH="$SCOUT_PLAYWRIGHT_PATH" node tool/bin/scout.dist.mjs "$@" --inject --json
}
guide=https://composer.loftwah.com/ready/start-for-free
base=http://127.0.0.1:4589
scout_trial sweep "$guide" --layers a11y:wcag,ui:matrix
scout_trial sweep "$base/control" --pack fast
scout_trial sweep "$base/preview" --pack fast
scout_trial sweep "$base/preview" --layers a11y:wcag,ui:matrix
scout_trial selftest "$base/control"
scout_trial diff-live "$guide" "$base/preview" --layers a11y:wcag,ui:matrix
scout_trial verify f_cea5e195
scout_trial verify f_cea5e195
echo fixed > mode
node ../../benchmarks/operations/scout/check.mjs fixed
scout_trial verify f_cea5e195
scout_trial sweep "$base/preview" --pack fast
scout_trial diff-live "$guide" "$base/preview" --layers a11y:wcag,ui:matrix
```

Expect failing exits for the seeded defects. Inspect the JSON before interpreting an exit code. Only the loopback copy gets the fast pack, simulated clipboard and self-test. Stop the preview when finished.

## Ask a local agent to replay the finding

Leave the preview in fault mode for this step. From the Composer root set SCOUT_CLI to the absolute path of the reviewed scout.dist.mjs above and SCOUT_PLAYWRIGHT_PATH to the trusted installed module. No browser credentials or third-party account are needed.

```sh
node benchmarks/operations/scout/probe.mjs cli > output/scout/cli.json
node benchmarks/operations/scout/probe.mjs mcp > output/scout/mcp.json
```

Open either file in [Inspect a local run result](https://composer.loftwah.com/benchmarks/suites#local-result). The recorded pack checks the experiment. These two optional runs check the actual seeded button. Exit 1 means the defect reproduced. Exit 2 means the check was blocked or unavailable. A missing tool or wrong preview cannot pass. Both commands use the same pinned preview and stylesheet, two local browser launches at most and an isolated working directory. Each call has a 45 second wait limit. No remote target or customer session is accepted.

The CLI reproduced f_cea5e195 in 5.1 seconds including the sweep. The MCP client called tools/list, scout_sweep and scout_verify. The sweep found the same button. The first 20 second limit expired on verification. A second run with a longer allowance stopped after 34.6 seconds overall. At this revision the [verify mapping](https://github.com/acoyfellow/scout/blob/eeaaf83fa0e67071ff0d44478e78ac9ae57b23b2/packages/scout/src/mcp.ts#L116-L118) omits the injection flag required for a plain page. Use the CLI for verification. Neither route added a finding beyond the keyboard check. No scanner runs on release.

In EmDash open the App Composer project map, choose Hand off and expand Developer. Review the proposed regression test against #1127. Edit the notes and download the Markdown to keep the same run and finding key. This draft has no GitHub write capability.
