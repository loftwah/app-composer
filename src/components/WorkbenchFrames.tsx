import { useEffect, useState } from "react";
import { sampleFrames } from "../lib/workbench-frames";

export default function WorkbenchFrames() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(
    "Start the check, move notes and try changing the layout. Return here for the result.",
  );
  useEffect(() => {
    if (!running) return;
    const sample = sampleFrames();
    let request = 0;
    const input = () => sample.input(performance.now());
    function stop() {
      cancelAnimationFrame(request);
      setRunning(false);
      setResult("Check interrupted. Keep the page visible for one minute.");
    }
    function tick() {
      const reading = sample.frame(performance.now());
      if (!reading) {
        request = requestAnimationFrame(tick);
        return;
      }
      setRunning(false);
      const { average, minimum, slow, longest, inputs, delay } = reading;
      setResult(
        [
          `60 seconds. Average ${average.toFixed(1)} fps, lowest ${minimum} fps. ${slow} seconds below 30 fps.`,
          `Longest frame gap ${Math.round(longest)} ms.`,
          delay === null
            ? "No input recorded."
            : `${inputs} input frames. Longest wait to the next frame callback ${Math.round(delay)} ms.`,
        ].join(" "),
      );
    }
    request = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pointerdown", input, true);
    window.addEventListener("keydown", input, true);
    return () => {
      cancelAnimationFrame(request);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pointerdown", input, true);
      window.removeEventListener("keydown", input, true);
    };
  }, [running]);
  return (
    <aside aria-label="Frame timing" className="bench-toolbar">
      <p role="status">
        {running
          ? "Measuring browser frames for one minute in this tab."
          : result}
      </p>
      <button type="button" disabled={running} onClick={() => setRunning(true)}>
        {running ? "Running…" : "Check frame rate"}
      </button>
    </aside>
  );
}
