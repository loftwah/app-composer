import { useRef } from "react";
import type { EventTrayDiagram } from "../lib/event-tray-diagrams";

export function DecisionDiagram({ diagram, title, id, disabled }: {
  diagram: EventTrayDiagram;
  title: string;
  id: string;
  disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="decision-diagram">
      <a
        href={diagram.src}
        target="_blank"
        rel="noreferrer"
        className="decision-diagram-preview"
        aria-label={`Inspect ${title}`}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          const viewer = dialog.current;
          if (!viewer || typeof viewer.showModal !== "function" || event.metaKey ||
              event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          viewer.showModal();
        }}
      >
        <img src={diagram.src} alt={diagram.alt} width={diagram.width} height={diagram.height} />
        <span>Inspect diagram</span>
      </a>
      <dialog ref={dialog} className="decision-diagram-dialog" aria-labelledby={id}>
        <div className="decision-diagram-heading">
          <h3 id={id}>{title}</h3>
          <button type="button" onClick={() => dialog.current?.close()}>Close preview</button>
        </div>
        <img src={diagram.src} alt={diagram.alt} width={diagram.width} height={diagram.height} />
        <div className="decision-diagram-links">
          <a href={diagram.src} target="_blank" rel="noreferrer">Open full PNG</a>
          <a href={diagram.editable} download>Download editable diagram</a>
        </div>
      </dialog>
    </div>
  );
}
