import { makeTexture } from "./signal.mjs";

/** Single finite source. The route is verified before a source can reach the destination. */
export function createPlayer({ createContext, visible, notify, invalidate }) {
  let active = null;

  function stop(message = "Stopped.") {
    if (!active) return;
    const current = active;
    active = null;
    if (current.source) {
      current.source.onended = null;
      current.source.disconnect();
      if (current.started) current.source.stop();
    }
    void current.context.close().catch(() => {});
    notify(message, false);
  }

  async function play(id, route) {
    if (!visible() || active || typeof route !== "string" || ["", "default", "communications"].includes(route)) return;
    let context;
    try {
      context = createContext();
    } catch {
      notify("This browser could not open Web Audio.", false);
      return;
    }

    const run = { context, source: null, started: false };
    active = run;
    notify("Checking the output…", true);
    try {
      const sink = route === "silent" ? { type: "none" } : route;
      await context.setSinkId(sink);
      if (active !== run) return;
      const matchesRoute = () => route === "silent" ? context.sinkId?.type === "none" : context.sinkId === route;
      if (!matchesRoute()) throw Error("Output mismatch");
      await context.resume();
      if (active !== run) return;
      if (!matchesRoute()) throw Error("Output mismatch");
      if (!visible() || context.state !== "running") {
        stop("The bench stopped when the page or audio was interrupted.");
        return;
      }


      context.addEventListener("sinkchange", () => {
        if (active !== run || matchesRoute()) return;
        stop("Output changed. Check the bench before playing again.");
        invalidate();
      });
      context.addEventListener("statechange", () => {
        if (active !== run || context.state === "running") return;
        stop("Audio was interrupted. Check the bench before playing again.");
        invalidate();
      });

      const samples = makeTexture(id, context.sampleRate);
      const buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      const source = context.createBufferSource();
      run.source = source;
      source.buffer = buffer;
      source.onended = () => {
        if (active === run) stop("Preview finished.");
      };
      source.connect(context.destination);
      source.start();
      run.started = true;
      notify(route === "silent" ? "Running the signal without speaker output." : "Playing the preview. Stop whenever you like.", true);
    } catch {
      if (active !== run) return;
      stop("Couldn’t confirm the selected output. Nothing was played.");
      invalidate();
    }
  }

  return { play, stop };
}
