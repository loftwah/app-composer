import { useRef, useState } from "react";
import {
  readStudioDiagnostic,
  type StudioDiagnostic,
} from "../lib/studio-diagnostic.ts";

const cost = (v: number | null) =>
  v == null ? "Unknown" : "US$" + (v / 1e6).toFixed(6);

export function StudioDiagnosticViewer() {
  const sequence = useRef(0);
  const [report, setReport] = useState<StudioDiagnostic>();
  const [notice, setNotice] = useState("");
  const output = report?.output;
  const digest = output && "sha256" in output ? output.sha256 : null;
  async function open(file: File) {
    const request = ++sequence.current;
    setNotice("Reading report…");
    try {
      if (file.size > 32768) throw Error();
      const result = readStudioDiagnostic(await file.text());
      if (request !== sequence.current) return;
      setReport(result);
      setNotice("Report opened.");
    } catch {
      if (request === sequence.current)
        setNotice(
          "Choose a Studio job report or image receipt up to 32 KiB." +
            (report ? " The previous report is still open." : ""),
        );
    }
  }
  async function compare(file: File) {
    const request = ++sequence.current;
    setNotice("Checking file…");
    try {
      if (file.size > 64 * 1024 * 1024) throw Error();
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        await file.arrayBuffer(),
      );
      if (request !== sequence.current) return;
      const value = Array.from(new Uint8Array(bytes), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      setNotice(
        value === digest
          ? "Exact match for the reported output."
          : "This file differs from the reported output.",
      );
    } catch {
      if (request === sequence.current)
        setNotice("Choose a readable file up to 64 MiB.");
    }
  }
  return (
    <details
      className="cm-report"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          sequence.current++;
          setNotice("");
          setReport(undefined);
        }
      }}
    >
      <summary>Check a Media Studio report</summary>
      <p>
        Download a private report from Studio History or a receipt from Image
        Tools. Open it here to check what happened at that time. Files stay in
        this tab. Close this panel to clear it.
      </p>
      <label>
        Open report
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void open(file);
          }}
        />
      </label>
      <p role="status">{notice}</p>
      {report?.schema === "studio.job/1" && (
        <>
          <h3>Job · {report.stage}</h3>
          {report.stage === "unknown" && (
            <p>
              Check the same job in Studio History before starting another
              generation.
            </p>
          )}
          {report.stale && (
            <p>
              The saved job differed from the browser view. Check History again.
            </p>
          )}
          {report.playbackFailed && <p>The preview failed to load.</p>}
          <p>
            Project {report.project} · Job {report.job} · Build{" "}
            {report.build ?? "Unknown"}
          </p>
          <p>
            Revision <code>{report.revision}</code>
          </p>
          <p>
            {report.provider ?? "Unknown provider"} ·{" "}
            {report.model ?? "Unknown model"} · {report.elapsedMs} ms · Provider
            attempts {report.attempt ?? "unknown"}
          </p>
          <p>
            Estimate {cost(report.estimateMicro)} · Allocation{" "}
            {cost(report.allocatedMicro)} · Charge {cost(report.chargeMicro)}
          </p>
          {report.attemptRef && <p>Studio attempt {report.attemptRef}</p>}
          {report.render && (
            <p>
              Render step · {report.render.phase}
              {report.render.plannedMs != null && (
                <> · Planned {report.render.plannedMs} ms</>
              )}
              {report.output &&
                "durationMs" in report.output &&
                report.output.durationMs != null && (
                  <>
                    {" "}
                    · Recorded {report.output.durationMs} ms
                    {report.render.plannedMs != null &&
                      report.output.durationMs < report.render.plannedMs &&
                      " · Shorter than planned. Check the ending."}
                  </>
                )}
            </p>
          )}
          {report.operation && <p>Operation {report.operation}</p>}
          <ol>
            {report.history.map(([stage, t], i) => (
              <li key={i}>
                {stage} · {new Date(t).toUTCString()}
              </li>
            ))}
          </ol>
          {report.output && (
            <p>
              Storage · {report.output.storage}
              {"id" in report.output && (
                <>
                  {" "}
                  · Asset {report.output.id ?? "unknown"} · Revision{" "}
                  {report.output.revision} ·{" "}
                  {report.output.linked ? "Linked" : "Link mismatch"} ·{" "}
                  {report.output.activePublication
                    ? "Active publication"
                    : "No active publication"}
                </>
              )}
            </p>
          )}
        </>
      )}
      {report?.schema === "media-studio/image-receipt" && (
        <>
          <h3>Local image · {report.output.mime}</h3>
          <p>
            {report.transform.plan.sourceWidth} ×{" "}
            {report.transform.plan.sourceHeight} → {report.output.width} ×{" "}
            {report.output.height} · {report.output.bytes} bytes
            {report.transform.plan.upscaled ? " · Enlarged" : ""}
          </p>
          <p>
            Source <code>{report.source.sha256}</code>
          </p>
        </>
      )}
      {digest && (
        <>
          <p>
            Output <code>{digest}</code>
          </p>
          <label>
            Check an output file up to 64 MiB
            <input
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void compare(file);
              }}
            />
          </label>
        </>
      )}
    </details>
  );
}
