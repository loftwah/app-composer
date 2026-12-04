import { useId, useRef, useState, type ReactNode } from "react";
import "./project-map.css";

export const mapStations = ["work", "review", "live", "handoff"] as const;
export type MapStation = (typeof mapStations)[number];

const labels: Record<MapStation, string> = {
  work: "Choose work",
  review: "Review changes",
  live: "Check production",
  handoff: "Hand off",
};

export type MapSignals = Record<MapStation, { label: string; state?: "confirmed" | "attention" }>;

export function ProjectMap({
  signals, station, onStation, children,
}: {
  signals: MapSignals;
  station: MapStation;
  onStation: (station: MapStation) => void;
  children: ReactNode;
}) {
  const id = useId();
  const controls = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <section className="project-map" aria-label="Project map">
      <div className="project-map-track">
        <div className="project-map-stations" role="tablist" aria-label="Map stations">
          {mapStations.map((entry, index) => (
            <button
              ref={(element) => { controls.current[index] = element; }}
              key={entry}
              type="button"
              role="tab"
              id={id + entry}
              aria-controls={id + "panel"}
              aria-selected={entry === station}
              tabIndex={entry === station ? 0 : -1}
              data-map-station={entry}
              data-signal={signals[entry].state}
              onClick={() => onStation(entry)}
              onKeyDown={(event) => {
                const keys: Record<string, number> = {
                  ArrowRight: (index + 1) % mapStations.length,
                  ArrowLeft: (index + mapStations.length - 1) % mapStations.length,
                  Home: 0,
                  End: mapStations.length - 1,
                };
                const next = keys[event.key];
                if (typeof next !== "number") return;
                event.preventDefault();
                onStation(mapStations[next]);
                controls.current[next]?.focus();
              }}
            >
              <span className="project-map-node" aria-hidden="true"><span /></span>
              <strong>{labels[entry]}</strong>
              <span className="project-map-signal">{signals[entry].label}</span>
            </button>
          ))}
        </div>
      </div>
      <div
        className="project-map-panel"
        role="tabpanel"
        id={id + "panel"}
        aria-labelledby={id + station}
        tabIndex={0}
      >
        <div className="project-map-inspection" key={station}>{children}</div>
      </div>
    </section>
  );
}

export function CopyProjectBrief({ brief, fileName }: { brief: string; fileName: string }) {
  const [status, setStatus] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="project-map-brief">
      <textarea ref={field} readOnly rows={7} aria-label="Agent brief" value={brief} />
      <div className="project-map-actions">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(brief);
              setStatus("Brief copied.");
            } catch {
              field.current?.focus();
              field.current?.select();
              setStatus("Brief selected. Copy it or download Markdown.");
            }
          }}
        >
          Copy agent brief
        </button>
        <a href={`data:text/markdown;charset=utf-8,${encodeURIComponent(brief.toWellFormed())}`} download={fileName}>
          Download Markdown
        </a>
        <span role="status">{status}</span>
      </div>
    </div>
  );
}
