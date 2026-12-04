# Signal Room and project ownership

[Play the public activity room](https://composer.loftwah.com/activity/portfolio/room). Select a project and a completed UTC week, play the seven daily readings or jump to a day, and open its evidence. Sound is opt-in. The previous week, measure control and reading copy use the same dated report. [Connect an agent](https://composer.loftwah.com/activity/portfolio/room/agents) via the public JSON or Streamable HTTP MCP endpoint.

The first research window (26 November–2 December 2026 UTC) returned 481 recorded Maestro opens and 10 completed inspections. LoftwahFM had 244 listening starts and 37,651 audible seconds. Bubbles reported zero opted-in starts and Foilbury could not report Cabinet views. These counters describe recorded events and have different collection boundaries. Use the producer links for definitions and source revisions. A release receipt on a day gives context for that day. It does not establish what caused a reading.

The [ecosystem map](https://composer.loftwah.com/ecosystem#projects) shows who holds the records and how requests or public readings travel. Maestro owns its workspace record, GitHub holds source and issues, Cloudflare runs the deployment, and independent apps keep their own data and release decisions. An ownership-network view lives in the existing Ecosystem page. Command centre provides the private working view, Projects provides the catalogue, and Portfolio analytics retains the tables and report API.

The [UI SDK DJ demonstration](https://ui-sdk-dj.vercel.app/) was a reference for immediately visible changes and a compact set of controls shared with an agent. Paperwork’s real sample editor was a reference for starting with a single concrete action. In Maestro, playback starts from real public evidence, and the read-only MCP tool uses the same report adapter as the browser and JSON API. Owner workflow and sign-off remain in the existing agent handoff and Decisions flows. [Research and next UX checks](https://github.com/loftwah/app-composer/issues/7#issuecomment-7379357114).

## UI SDK DJ source review · 5 December 2026 AEDT

Matt Wierzbicki’s crossfader is a useful test for any agent-facing control. Move it by hand or call its named action through the bridge. The displayed value should agree with the action result. The earlier Maestro study observed both at 73 after moving the fader from 50. On its phone viewport the fader was about 10 CSS px high, so the interaction needs a different touch layout on a small screen. [Build article](https://www.shadcndesign.com/blog/ui-sdk-dj-console) · [Observed crossfader test](https://github.com/loftwah/app-composer/issues/7#issuecomment-7379357114)

The DJ console reads the design system as a snapshot of tokens and authored styles. It pins UI SDK React and Core at `0.1.0-beta.23`. Its custom knob and jog wheel compose the SDK’s drag and keyboard behaviour into named slider controls with their own agent actions. The app owns the audio engine and its values. This suggests a way to build a Studio control with our existing tokens and domain state while keeping the control’s behaviour reusable. The examined code is MIT. Its two bundled tracks are separately licensed CC BY 4.0. [Pinned source](https://github.com/mateusz-wierzbicki/ui-sdk-dj/tree/2c2a0b3fec23e959627f46b23a3b892745c2b362) · [Knob](https://github.com/mateusz-wierzbicki/ui-sdk-dj/blob/2c2a0b3fec23e959627f46b23a3b892745c2b362/src/primitives/knob.ts) · [Track terms](https://github.com/mateusz-wierzbicki/ui-sdk-dj/blob/2c2a0b3fec23e959627f46b23a3b892745c2b362/public/tracks/LICENSE.md)

The DJ page registers `snapshot`, `query` and `act` with a permissive handler. That fits its demo. In Maestro, start with one named operation and give the browser only the data needed for that operation. An effectful workflow must call the same app-owned handler and pass the same authorisation and confirmation as the human path. Compare the SDK with existing controls for keyboard, touch, focus and commit behaviour before deciding whether to take on the beta dependency. [DJ bridge source](https://github.com/mateusz-wierzbicki/ui-sdk-dj/blob/2c2a0b3fec23e959627f46b23a3b892745c2b362/src/agent.ts) · [UI SDK bridge and permissions](https://ui-sdk.dev/docs/agents/connect-an-agent/permissions)

| Surface | Decision for this slice |
| --- | --- |
| Maestro Launcher and Signal Room | Keep the tested launcher and native Signal Room controls. The trial below uses one browser tool on the existing public report. [Launcher recipe](source-maintenance.md#launcher-interaction-recipe) |
| Media Studio Assemble | Pilot candidate. Compare the current shot trim controls with one version-pinned SDK control on the same saved cut. Check keyboard and touch, preview versus commit, cancellation and reopening the exact trim. Compare added bundle size and interaction latency. Remove the pilot adapter if it adds cost without making that interaction better. [Current Assemble controls](https://github.com/loftwah/composer-media-studio/blob/931b62ca7bd8d59f3dee1c96f85a0edbf84637c9/src/frontend/assemble-settings.tsx) · [Studio #4](https://github.com/loftwah/composer-media-studio/issues/4) |
| LoftwahFM | Keep the current seek control and playback state. Its React 18 player is below the SDK React adapter’s React 19 minimum. Evaluate a portable behaviour only after Studio proves it, with a compatible adapter and the existing audio gesture. [Player seek control](https://github.com/loftwah/loftwahfm/blob/6cb928adcf8d31000536fc75b7cb345a6794bdb1/src/components/player/SeekBar.tsx) · [SDK requirements](https://ui-sdk.dev/docs) |
| Woodhouse Share | Keep the current Share actions. Revisit when a specific focus or selection interaction benefits from a reusable behaviour. [Share actions](https://github.com/loftwah/woodhouse-new/blob/d3c0db291715ed214ffc36a66677c4af732aacdd/src/components/ShareActions.astro) |
| Game overlays | Defer. Compare a bounded HTML menu interaction only if it earns its place alongside the current controls. Keep gameplay input and frame updates in the game. [SHOALSHOT HUD](https://github.com/loftwah/shoalshot/blob/13610ad092f37fd32cdc266371477ea0fd49700b/src/app/action-hud.ts) |

[#617](https://github.com/loftwah/app-composer/issues/617) owns the saved Studio interaction, reuse in a second app and the comparison with a fresh build agent. [#622](https://github.com/loftwah/app-composer/issues/622) owns design reference intake. Benchmarks stay in [#601](https://github.com/loftwah/app-composer/issues/601).

### Read-only WebMCP experiment

The same Signal Room link reported **38 LoftwahFM listening starts on 26 November UTC** in the rendered page, public JSON, remote MCP's `read_signal_day` and a browser tool invoked over Chrome DevTools Protocol. The JSON and both tool results agreed on the exact day record and producer revision `6cb928adcf8d31000536fc75b7cb345a6794bdb1`. In Chrome 158.0.8127.108, the experiment rejected unexpected arguments and a changed reading link. Aborting registration removed the tool and a further call failed. A clean Chrome profile without the flag had no registration API on that page. Its ordinary day button still opened 27 November with Space. [Read the same day](https://composer.loftwah.com/activity/portfolio/room?project=loftwahfm&from=2026-11-26&to=2026-12-02&metric=listening_starts&date=2026-11-26)

**Decision for [#498](https://github.com/loftwah/app-composer/issues/498).** Keep this a local opt-in experiment. The existing public JSON and remote MCP already cover the read without a browser flag. The Chrome test establishes discovery and execution via DevTools on this build. It leaves named assistant integration, cross-browser parity, and any gain in completion time or reliability for future evaluation. Chrome and Edge have origin trials, and other browser or client support varies. [Chrome setup](https://developer.chrome.com/docs/ai/webmcp) · [Browser and client status](https://github.com/webmachinelearning/webmcp/blob/main/implementation-status.md)

#### Replay in a Chrome test profile

1. In a separate Chrome profile enable `chrome://flags/#enable-webmcp-testing` and relaunch. Open the linked day above.
2. In DevTools Console, paste the reviewed snippet from this repository. Then open **Application → WebMCP**, find `read_linked_signal_day` and run it with `{}`. Compare `point.value` with the number on the page, and the source with the existing `read_signal_day` tool.
3. Select a different day and run the old tool again to see it refuse the stale link. Call `disableSignalRoomWebMcp()` in Console and check that the tool disappears. Reloading clears the registration for that tab.

```js
const disableSignalRoomWebMcp = await (async () => {
  if (location.origin !== "https://composer.loftwah.com" ||
      location.pathname !== "/activity/portfolio/room" ||
      window.top !== window || !document.modelContext?.registerTool) {
    throw new Error("Open a linked Signal Room reading in a WebMCP test browser.");
  }

  const reading = new URL(location.href);
  const fields = ["project", "from", "to", "metric", "date"];
  if (fields.some((field) => !reading.searchParams.get(field))) {
    throw new Error("Open a link to a specific day and measure first.");
  }

  const api = new URL("/api/signal-room", reading);
  for (const field of fields.slice(0, 3)) {
    api.searchParams.set(field, reading.searchParams.get(field));
  }

  const registration = new AbortController();
  await document.modelContext.registerTool({
    name: "read_linked_signal_day",
    description: "Read the public measurement linked in this Signal Room tab.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    async execute(input, { signal } = {}) {
      const isCurrent = () => location.href === reading.href;
      if (!isCurrent() || Object.keys(input).length) {
        throw new Error("The tool takes no arguments and only reads its original link.");
      }

      const requestSignal = signal
        ? AbortSignal.any([registration.signal, signal])
        : registration.signal;
      const response = await fetch(api, { credentials: "omit", redirect: "error", signal: requestSignal });
      if (!response.ok) throw new Error("The public report is unavailable.");
      const report = await response.json();
      const metric = report.metrics.find(({ key }) => key === reading.searchParams.get("metric"));
      const point = metric?.days.find(({ date }) => date === reading.searchParams.get("date"));
      if (!isCurrent() || !point) throw new Error("Open and register a current reading.");
      return { project: report.project, metric: metric.key, point, source: report.source, url: reading.href };
    },
  }, { signal: registration.signal });
  return () => registration.abort();
})()
```

The tool makes a credential-free request to the existing same-origin public report. It accepts an empty input, only serves the link it registered against, and exposes no write operation. [Chrome DevTools and WebMCP](https://developers.cloudflare.com/browser-run/features/webmcp/#2-interact-with-the-page)
