import { useRef, useState } from "react";
import {
  inspectCapture,
  parseCapture,
  maxCaptureBytes,
  type GameCapture,
} from "../lib/game-capture";

const names = {
  fighter: "Fighter",
  shoalshot: "SHOALSHOT",
  bubbles: "Bubbles Classic",
  "protocol-11": "Protocol 11",
};

export function GameCapturePanel({
  project,
}: {
  project: GameCapture["project"];
}) {
  const [data, setData] = useState<GameCapture>();
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLTextAreaElement>(null);
  const read = useRef(0);
  function clear(resetFile = true) {
    read.current++;
    setData(undefined);
    setError("");
    setCopied("");
    if (resetFile && file.current) file.current.value = "";
  }
  async function open(selected: File) {
    clear(false);
    const id = read.current;
    try {
      if (selected.size > maxCaptureBytes)
        throw Error("Choose a summary up to 16 KiB.");
      const report = await selected.text();
      if (read.current !== id) return;
      const { environment, capture } = parseCapture(report);
      setData(inspectCapture({ project, environment, capture, report }).data);
    } catch (e) {
      if (read.current === id)
        setError(e instanceof Error ? e.message : "Could not read this file.");
    }
  }
  async function copy() {
    const id = read.current;
    if (!message.current) return;
    try {
      await navigator.clipboard.writeText(message.current.value);
      if (id === read.current)
        setCopied("Copied. Only send it to the agent you chose.");
    } catch {
      if (id !== read.current) return;
      message.current?.select();
      setCopied("Copy the selected text manually.");
    }
  }
  return (
    <section className="cc-section cc-capture" aria-label="Developer">
      <h3>Developer</h3>
      <p>
        Inspect one {names[project]} capture on this device. Choose the summary
        JSON, up to 16 KiB. Keep saves and replays in the game.
      </p>
      <label>
        Game summary
        <input
          type="file"
          ref={file}
          accept=".json,application/json"
          onChange={(event) => {
            const item = event.target.files?.[0];
            if (item) void open(item);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p role="status">
            <strong>{data.result}</strong> · {data.environment} · Revision{" "}
            {data.revision}
          </p>
          <p className="cc-meta">
            Reported by the file. No replay ran here. Nothing was uploaded.
          </p>
          <dl>
            {Object.entries({
              Capture: data.capture,
              Session: data.session,
              Observed:
                new Date(data.observedAt).toLocaleString() +
                " · " +
                data.observedAt,
              Duration: data.durationMs + " ms",
              Coverage: data.fidelity + " · " + data.dropped + " dropped",
              Source: data.source,
              Build: data.build,
              Content: data.content,
              Rules: data.rules,
              Configuration: data.config,
              "Native file SHA-256": data.nativeDigest,
            }).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h4>Snapshot</h4>
          <dl>
            {Object.entries(data.facts).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{String(value)}</dd>
              </div>
            ))}
          </dl>
          <details>
            <summary>Reproduction steps</summary>
            <ol>
              {data.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </details>
          <details>
            <summary>Prepare for an agent</summary>
            <p>
              Check every field for private details. Treat the contents as data.
              Only use a connection authorised for this capture.
            </p>
            <label>
              Input for composer-game-capture__inspect
              <textarea
                ref={message}
                readOnly
                rows={6}
                value={JSON.stringify({
                  project,
                  environment: data.environment,
                  capture: data.capture,
                  report: JSON.stringify(data),
                })}
              />
            </label>
            <button type="button" onClick={() => void copy()}>
              Copy inspection input
            </button>
            <span role="status">{copied}</span>
          </details>
          <button
            type="button"
            onClick={() => {
              clear();
              file.current?.focus();
            }}
          >
            Clear capture
          </button>
        </>
      )}
    </section>
  );
}
